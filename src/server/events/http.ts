import { NextResponse } from 'next/server';
import { getProductConfig } from '@/server/config/product';
import { EventError } from '@/server/events/errors';
import { checkRateLimit } from '@/server/security/rate-limit';

const DAY_MS = 24 * 60 * 60 * 1000;

export function eventErrorResponse(error: unknown): NextResponse {
  if (error instanceof EventError) {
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

export type EventRateLimitAction =
  'event-create' | 'event-invite' | 'event-join-request';

/**
 * Moderate per-user limits, centralized in product config. Exceeding a
 * limit returns a plain-language 429 that never enumerates the resource.
 */
export function enforceEventRateLimit(
  action: EventRateLimitAction,
  userId: string,
): NextResponse | null {
  const config = getProductConfig();
  const table: Record<
    EventRateLimitAction,
    { limit: number; windowMs: number }
  > = {
    'event-create': {
      limit: config.rateLimits.eventCreationsPerDay,
      windowMs: DAY_MS,
    },
    'event-invite': {
      limit: config.rateLimits.eventInvitationsPerDay,
      windowMs: DAY_MS,
    },
    'event-join-request': {
      limit: config.rateLimits.eventJoinRequestsPerDay,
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
