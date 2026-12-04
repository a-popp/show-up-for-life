import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import { designateSuccessor } from '@/server/events/cohosts';
import { eventErrorResponse } from '@/server/events/http';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { successorSchema } from '@/server/validation/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(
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
  const parsed = parseWith(successorSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { id } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    await designateSuccessor(db, event, session.user.id, parsed.data.cohostId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
