import { NextResponse } from 'next/server';
import { getDatabase } from '@/server/db/client';
import { isSession, requireApiSession } from '@/server/relationships/http';
import { searchUserByEmail } from '@/server/relationships/discovery';
import { discoveryEmailSchema } from '@/server/validation/relationships';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await requireApiSession();
  if (!isSession(session)) {
    return session;
  }
  const email = new URL(request.url).searchParams.get('email') ?? '';
  const parsed = discoveryEmailSchema.safeParse({ email });
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? 'Invalid email.' },
      { status: 400 },
    );
  }
  const { db } = getDatabase();
  const result = await searchUserByEmail(
    db,
    session.user.id,
    parsed.data.email,
  );
  return NextResponse.json({ result });
}
