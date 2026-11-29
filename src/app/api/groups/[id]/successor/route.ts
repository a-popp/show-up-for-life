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
  clearSuccessor,
  designateSuccessor,
} from '@/server/relationships/groups';
import { userIdParamSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ successorAdminId: userIdParamSchema });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id } = await params;
  const body = await parseJsonBody(request);
  if (body === null) {
    return validationError('The request could not be read.');
  }
  const parsed = parseWith(bodySchema, body);
  if ('error' in parsed) {
    return parsed.error;
  }
  const { db } = getDatabase();
  try {
    await designateSuccessor(
      db,
      session.user.id,
      id,
      parsed.data.successorAdminId,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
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
    await clearSuccessor(db, session.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
