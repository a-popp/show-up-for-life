import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  browseFriendVisibleEvents,
  browsePublicEvents,
} from '@/server/events/discovery';
import { isSession, requireApiSession } from '@/server/relationships/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const [publicEvents, friendEvents] = await Promise.all([
    browsePublicEvents(db, session.user.id),
    browseFriendVisibleEvents(db, session.user.id),
  ]);
  return NextResponse.json({ publicEvents, friendEvents });
}
