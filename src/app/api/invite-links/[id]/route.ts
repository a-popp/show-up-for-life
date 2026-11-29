import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  isSession,
  relationshipErrorResponse,
  requireApiSession,
} from '@/server/relationships/http';
import { revokeInviteLink } from '@/server/relationships/groups';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    await revokeInviteLink(db, session.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}
