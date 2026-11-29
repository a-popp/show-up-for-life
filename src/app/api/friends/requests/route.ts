import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDatabase } from '@/server/db/client';
import {
  enforceRateLimit,
  isSession,
  parseJsonBody,
  parseWith,
  relationshipErrorResponse,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { sendFriendRequest } from '@/server/relationships/friends';
import { userIdParamSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ recipientId: userIdParamSchema });

export async function POST(request: Request) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(bodySchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const limited = enforceRateLimit('friend-request', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    const result = await sendFriendRequest(
      db,
      session.user.id,
      parsed.data.recipientId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
