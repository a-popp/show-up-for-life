import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  enforceRateLimit,
  isSession,
  relationshipErrorResponse,
  requireApiSession,
} from '@/server/relationships/http';
import { cancelJoinRequest, joinGroup } from '@/server/relationships/groups';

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
  const limited = enforceRateLimit('group-join', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    const result = await joinGroup(db, session.user.id, id);
    return NextResponse.json(result);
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
  await cancelJoinRequest(db, session.user.id, id);
  return NextResponse.json({ ok: true });
}
