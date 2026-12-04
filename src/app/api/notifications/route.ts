import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  listNotifications,
  markNotificationsRead,
} from '@/server/events/notifications';
import { isSession, requireApiSession } from '@/server/relationships/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const items = await listNotifications(db, session.user.id);
  return NextResponse.json({ notifications: items });
}

export async function POST() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  await markNotificationsRead(db, session.user.id);
  return NextResponse.json({ ok: true });
}
