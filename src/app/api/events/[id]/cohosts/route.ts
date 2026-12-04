import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import { designateCohost, stepDownAsCohost } from '@/server/events/cohosts';
import { eventErrorResponse } from '@/server/events/http';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { designateCohostSchema } from '@/server/validation/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  const parsed = parseWith(designateCohostSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { id } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    await designateCohost(db, event, session.user.id, parsed.data.userId);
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
    await stepDownAsCohost(db, event, session.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
