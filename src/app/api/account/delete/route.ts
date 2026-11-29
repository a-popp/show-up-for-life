import { z } from 'zod';
import { NextResponse } from 'next/server';
import { getAuth } from '@/server/auth';
import { getSession } from '@/server/auth-session';
import { deleteUserAccount } from '@/server/privacy/delete';
import { checkRateLimit } from '@/server/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const pw = z.string().min(1, 'Please enter your current password.');

const deleteSchema = z.object({
  password: pw,
  confirmation: z.literal('DELETE', {
    error: 'Please type DELETE to confirm account deletion.',
  }),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: 'Not signed in.' }, { status: 401 });
  }

  const rateLimit = checkRateLimit(
    `account-delete:${session.user.id}`,
    5,
    10 * 60 * 1000,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        message: 'Too many attempts. Please wait a few minutes and try again.',
      },
      { status: 429 },
    );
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

  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? 'Please check the deletion form.';
    return NextResponse.json({ message }, { status: 400 });
  }

  const { password } = parsed.data;
  const auth = getAuth();
  try {
    await auth.api.verifyPassword({
      body: { password },
      headers: request.headers,
    });
  } catch {
    return NextResponse.json(
      { message: 'The password you entered does not match this account.' },
      { status: 403 },
    );
  }

  await deleteUserAccount(session.user.id);

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: 'better-auth.session_token',
    value: '',
    maxAge: 0,
    path: '/',
  });
  return response;
}
