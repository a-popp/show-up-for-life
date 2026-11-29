import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  parseJsonBody,
  parseWith,
  relationshipErrorResponse,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { blockUser, listBlockedUsers } from '@/server/relationships/blocks';
import { userIdParamSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ userId: userIdParamSchema });

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const blocked = await listBlockedUsers(db, session.user.id);
  return NextResponse.json({ blocked });
}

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
  const { db } = getDatabase();
  try {
    await blockUser(db, session.user.id, parsed.data.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
