import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { getSession, type SessionResult } from '@/server/auth-session';
import { getProductConfig } from '@/server/config/product';
import { RelationshipError } from '@/server/relationships/errors';
import { checkRateLimit } from '@/server/security/rate-limit';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function unauthorized() {
  return NextResponse.json({ message: 'Not signed in.' }, { status: 401 });
}

export async function requireApiSession(): Promise<
  NonNullable<SessionResult> | NextResponse
> {
  const session = await getSession();
  if (!session) {
    return unauthorized();
  }
  return session;
}

export function isSession(
  value: NonNullable<SessionResult> | NextResponse,
): value is NonNullable<SessionResult> {
  return !(value instanceof NextResponse);
}

export async function parseJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function validationError(message?: string) {
  return NextResponse.json(
    { message: message ?? 'Please check the form.' },
    { status: 400 },
  );
}

export function parseWith<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): { data: z.output<Schema> } | { error: NextResponse } {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { error: validationError(parsed.error.issues[0]?.message) };
  }
  return { data: parsed.data };
}

export function relationshipErrorResponse(error: unknown): NextResponse {
  if (error instanceof RelationshipError) {
    const status =
      error.kind === 'not_found'
        ? 404
        : error.kind === 'forbidden'
          ? 403
          : error.kind === 'conflict'
            ? 409
            : error.kind === 'rate_limited'
              ? 429
              : 400;
    return NextResponse.json({ message: error.message }, { status });
  }
  throw error;
}

export type RateLimitAction =
  | 'friend-request'
  | 'friend-code-generate'
  | 'friend-code-redeem'
  | 'group-create'
  | 'group-invite'
  | 'group-join';

/**
 * Moderate per-user limits (decision): values centralized in product
 * config, keyed per action and user. Exceeding a limit returns a
 * plain-language 429 that never enumerates the underlying resource.
 */
export function enforceRateLimit(
  action: RateLimitAction,
  userId: string,
): NextResponse | null {
  const config = getProductConfig();
  const table: Record<RateLimitAction, { limit: number; windowMs: number }> = {
    'friend-request': {
      limit: config.rateLimits.friendRequestsPerDay,
      windowMs: DAY_MS,
    },
    'friend-code-generate': {
      limit: config.rateLimits.friendCodeGenerationsPerDay,
      windowMs: DAY_MS,
    },
    'friend-code-redeem': {
      limit: config.rateLimits.friendCodeRedemptionsPerHour,
      windowMs: HOUR_MS,
    },
    'group-create': {
      limit: config.rateLimits.groupCreationsPerDay,
      windowMs: DAY_MS,
    },
    'group-invite': {
      limit: config.rateLimits.groupInvitationsPerDay,
      windowMs: DAY_MS,
    },
    'group-join': {
      limit: config.rateLimits.joinRequestsPerDay,
      windowMs: DAY_MS,
    },
  };
  const { limit, windowMs } = table[action];
  const result = checkRateLimit(`${action}:${userId}`, limit, windowMs);
  if (!result.allowed) {
    return NextResponse.json(
      {
        message:
          'You have done that a lot recently. Please wait a little while and try again.',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(result.retryAfterSeconds) },
      },
    );
  }
  return null;
}
