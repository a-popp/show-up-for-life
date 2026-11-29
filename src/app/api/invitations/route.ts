import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { isSession, requireApiSession } from '@/server/relationships/http';
import { listInvitationsForUser } from '@/server/relationships/groups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const invitations = await listInvitationsForUser(db, session.user.id);
  return NextResponse.json({ invitations });
}
