import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  enforceEventRateLimit,
  eventErrorResponse,
} from '@/server/events/http';
import { createEvent } from '@/server/events/events';
import { getDashboard } from '@/server/events/queries';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { createEventSchema } from '@/server/validation/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const data = await getDashboard(db, session.user.id);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(createEventSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const limited = enforceEventRateLimit('event-create', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    const event = await createEvent(db, session.user.id, parsed.data);
    return NextResponse.json({ event });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
