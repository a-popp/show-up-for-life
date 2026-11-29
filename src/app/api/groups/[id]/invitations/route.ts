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
import {
  inviteMember,
  listPendingInvitationsForGroup,
} from '@/server/relationships/groups';
import { userIdParamSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ inviteeId: userIdParamSchema });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id } = await params;
  const { db } = getDatabase();
  const invitations = await listPendingInvitationsForGroup(db, id);
  return NextResponse.json({ invitations });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id } = await params;
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(bodySchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const limited = enforceRateLimit('group-invite', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    await inviteMember(db, session.user.id, id, parsed.data.inviteeId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
