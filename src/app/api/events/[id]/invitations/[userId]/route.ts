import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import { revokeInvitation } from '@/server/events/invitations';
import { eventErrorResponse } from '@/server/events/http';
import { isSession, requireApiSession } from '@/server/relationships/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id, userId } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    await revokeInvitation(db, event, session.user.id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
