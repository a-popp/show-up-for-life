import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  parseJsonBody,
  parseWith,
  relationshipErrorResponse,
  requireApiSession,
  validationError,
} from '@/server/relationships/http';
import {
  getContactSettings,
  setEmailDiscovery,
} from '@/server/relationships/discovery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({ allowEmailDiscovery: z.boolean() });

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const settings = await getContactSettings(db, session.user.id);
  return NextResponse.json({
    allowEmailDiscovery: settings.allowEmailDiscovery,
  });
}

export async function PATCH(request: Request) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(patchSchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { db } = getDatabase();
  try {
    await setEmailDiscovery(
      db,
      session.user.id,
      parsed.data.allowEmailDiscovery,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
