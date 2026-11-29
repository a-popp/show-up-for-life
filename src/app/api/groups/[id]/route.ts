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
import {
  getGroupDetailForMember,
  getSuccessorDesignation,
  listActiveInviteLinks,
  listJoinRequestQueue,
  listPendingInvitationsForGroup,
  updateGroup,
} from '@/server/relationships/groups';
import { updateGroupSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  try {
    const detail = await getGroupDetailForMember(db, session.user.id, id);
    const isManager = detail.viewerRole !== 'member';
    const [pendingInvitations, joinQueue, inviteLinks, successor] = isManager
      ? await Promise.all([
          listPendingInvitationsForGroup(db, id),
          listJoinRequestQueue(db, id),
          listActiveInviteLinks(db, id),
          getSuccessorDesignation(db, id),
        ])
      : [[], [], [], null];
    return NextResponse.json({
      ...detail,
      pendingInvitations,
      joinQueue,
      inviteLinks,
      successor,
    });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}

export async function PATCH(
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
  const parsed = parseWith(updateGroupSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { db } = getDatabase();
  try {
    await updateGroup(db, session.user.id, id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
