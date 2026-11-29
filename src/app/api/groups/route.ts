import { NextResponse } from 'next/server';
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
import { createGroup, listMyGroups } from '@/server/relationships/groups';
import { createGroupSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const groups = await listMyGroups(db, session.user.id);
  return NextResponse.json({ groups });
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
  const parsed = parseWith(createGroupSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const limited = enforceRateLimit('group-create', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    const group = await createGroup(db, session.user.id, parsed.data);
    return NextResponse.json({ group });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
