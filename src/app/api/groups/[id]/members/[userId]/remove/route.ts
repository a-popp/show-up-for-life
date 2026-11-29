import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  relationshipErrorResponse,
  requireApiSession,
} from '@/server/relationships/http';
import { removeMember } from '@/server/relationships/groups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { id, userId } = await params;
  const { db } = getDatabase();
  try {
    await removeMember(db, session.user.id, id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
