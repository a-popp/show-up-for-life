import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { editEvent, requireEvent } from '@/server/events/events';
import { eventErrorResponse } from '@/server/events/http';
import { getEventDetail } from '@/server/events/queries';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { editEventSchema } from '@/server/validation/events';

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
  const detail = await getEventDetail(db, id, session.user.id);
  if (!detail) {
    return NextResponse.json(
      { message: 'That event is not available.' },
      { status: 404 },
    );
  }
  return NextResponse.json(detail);
}

export async function PATCH(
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
  const parsed = parseWith(editEventSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { id } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    const updated = await editEvent(db, event, session.user.id, parsed.data);
    return NextResponse.json({ event: updated });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
