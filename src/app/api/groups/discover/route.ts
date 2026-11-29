import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { isSession, requireApiSession } from '@/server/relationships/http';
import { searchGroups } from '@/server/relationships/groups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const query = new URL(request.url).searchParams.get('q') ?? '';
  const { db } = getDatabase();
  const results = await searchGroups(db, session.user.id, query);
  return NextResponse.json({ results });
}
