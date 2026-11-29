import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import {
  enforceRateLimit,
  isSession,
  relationshipErrorResponse,
  requireApiSession,
} from '@/server/relationships/http';
import {
  generateFriendCode,
  getActiveFriendCode,
  revokeFriendCode,
} from '@/server/relationships/friends';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  const code = await getActiveFriendCode(db, session.user.id);
  return NextResponse.json({ code });
}

export async function POST() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const limited = enforceRateLimit('friend-code-generate', session.user.id);
  if (limited) {
    return limited;
  }
  const { db } = getDatabase();
  try {
    const code = await generateFriendCode(db, session.user.id);
    return NextResponse.json({ code });
  } catch (error) {
    return relationshipErrorResponse(error);
  }
}

export async function DELETE() {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const { db } = getDatabase();
  await revokeFriendCode(db, session.user.id);
  return NextResponse.json({ ok: true });
}
