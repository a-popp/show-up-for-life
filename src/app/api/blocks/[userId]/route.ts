import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  relationshipErrorResponse,
  requireApiSession,
} from '@/server/relationships/http';
import { unblockUser } from '@/server/relationships/blocks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { userId } = await params;
  const { db } = getDatabase();
  try {
    await unblockUser(db, session.user.id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
