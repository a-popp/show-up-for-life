import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import { withdrawFromEvent } from '@/server/events/responses';
import { eventErrorResponse } from '@/server/events/http';
import { isSession, requireApiSession } from '@/server/relationships/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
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
    await withdrawFromEvent(db, event, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
