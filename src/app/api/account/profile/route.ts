import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { writeAuditEvent } from '@/server/audit';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { user, userProfiles } from '@/server/db/schema';
import { profileUpdateSchema } from '@/server/validation/account';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: 'Not signed in.' }, { status: 401 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json(
      { message: 'The request could not be read.' },
      { status: 400 },
    );
  }

  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? 'Please check the profile form.';
    return NextResponse.json({ message }, { status: 400 });
  }

  const { db } = getDatabase();
  const userId = session.user.id;
  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ name: parsed.data.displayName })
      .where(eq(user.id, userId));
    await tx
      .insert(userProfiles)
      .values({ userId, timeZone: parsed.data.timeZone })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: { timeZone: parsed.data.timeZone, updatedAt: new Date() },
      });
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'profile.updated',
    });
  });

  return NextResponse.json({ ok: true });
}
