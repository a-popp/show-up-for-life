import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import {
  cancelJoinRequest,
  listPendingJoinRequests,
  submitJoinRequest,
} from '@/server/events/join-requests';
import {
  enforceEventRateLimit,
  eventErrorResponse,
} from '@/server/events/http';
import { isSession, requireApiSession } from '@/server/relationships/http';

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
    const requests = await listPendingJoinRequests(db, event);
    return NextResponse.json({ requests });
  } catch (error) {
    return eventErrorResponse(error);
  }
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const limited = enforceEventRateLimit('event-join-request', session.user.id);
  if (limited) {
    return limited;
  }
  const { id } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    await submitJoinRequest(db, event, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}

export async function DELETE(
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
    await cancelJoinRequest(db, event, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
