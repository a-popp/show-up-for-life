import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import {
  inviteGroup,
  inviteUsers,
  listInvitations,
} from '@/server/events/invitations';
import {
  enforceEventRateLimit,
  eventErrorResponse,
} from '@/server/events/http';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { inviteUsersSchema } from '@/server/validation/events';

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
    const event = await requireEvent(db, id);
    const invitations = await listInvitations(db, event);
    return NextResponse.json({ invitations });
  } catch (error) {
    return eventErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(inviteUsersSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const limited = enforceEventRateLimit('event-invite', session.user.id);
  if (limited) {
    return limited;
  }
  const { id } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    let invited = 0;
    if (parsed.data.userIds && parsed.data.userIds.length > 0) {
      const result = await inviteUsers(
        db,
        event,
        session.user.id,
        parsed.data.userIds,
      );
      invited += result.invited;
    }
    for (const groupId of parsed.data.groupIds ?? []) {
      const result = await inviteGroup(db, event, session.user.id, groupId);
      invited += result.invited;
    }
    return NextResponse.json({ invited });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
