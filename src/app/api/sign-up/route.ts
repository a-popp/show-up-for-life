import { NextResponse } from 'next/server';
import { orchestrateSignUp } from '@/server/account/sign-up';
import { checkRateLimit } from '@/server/security/rate-limit';
import { getRequestIp } from '@/server/security/request-ip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ip = getRequestIp(request);
  const rateLimit = checkRateLimit(`sign-up:${ip}`, 5, 10 * 60 * 1000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        message: 'Too many attempts. Please wait a few minutes and try again.',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
      },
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

  const result = await orchestrateSignUp(input, request.headers);
  if (!result.ok) {
    return NextResponse.json(
      { message: result.message },
      { status: result.status },
    );
  }

  const response = NextResponse.json({ ok: true }, { status: 201 });
  const setCookies = result.responseHeaders.getSetCookie();
  for (const cookie of setCookies) {
    response.headers.append('set-cookie', cookie);
  }
  return response;
}
