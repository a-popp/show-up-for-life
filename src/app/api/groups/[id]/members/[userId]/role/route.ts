import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  parseJsonBody,
  parseWith,
  relationshipErrorResponse,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { changeRole } from '@/server/relationships/groups';
import { changeRoleSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id, userId } = await params;
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(changeRoleSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { db } = getDatabase();
  try {
    await changeRole(db, session.user.id, id, userId, parsed.data.role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
