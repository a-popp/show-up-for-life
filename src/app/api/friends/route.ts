import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { isSession, requireApiSession } from '@/server/relationships/http';
import {
  listFriends,
  listPendingRequests,
} from '@/server/relationships/friends';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const [friends, pending] = await Promise.all([
    listFriends(db, session.user.id),
    listPendingRequests(db, session.user.id),
  ]);
  return NextResponse.json({ friends, ...pending });
}
