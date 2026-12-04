import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { requireEvent } from '@/server/events/events';
import { resolveJoinRequest } from '@/server/events/join-requests';
import { eventErrorResponse } from '@/server/events/http';
import {
  isSession,
  parseJsonBody,
  parseWith,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import { joinRequestResolutionSchema } from '@/server/validation/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; requestId: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(joinRequestResolutionSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { id, requestId } = await params;
  const { db } = getDatabase();
  try {
    const event = await requireEvent(db, id);
    await resolveJoinRequest(
      db,
      event,
      session.user.id,
      requestId,
      parsed.data.resolution,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return eventErrorResponse(error);
  }
}
