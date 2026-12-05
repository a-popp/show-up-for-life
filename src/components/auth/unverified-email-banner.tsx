'use client';

import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function UnverifiedEmailBanner({ email }: { email: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onResend() {
    setPending(true);
    setStatus(null);
    try {
      await authClient.sendVerificationEmail({
        email,
        callbackURL: '/account',
      });
      setStatus(
        'If the address can be verified, a new verification email is on its way. In development, open the dev mailbox to find it.',
      );
    } catch {
      setStatus(
        'The verification email could not be sent right now. Please try again later.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      role="status"
      className="border-b border-warning-ink/20 bg-warning-bg px-4 py-3 text-sm text-warning-ink"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-2">
        <p>
          Your email address is not verified yet. Verifying it helps protect
          your account.
        </p>
        <button
          type="button"
          onClick={onResend}
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-md px-2 font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
        >
          {pending ? 'Sending…' : 'Resend verification email'}
        </button>
        {status ? <p className="w-full">{status}</p> : null}
      </div>
    </div>
  );
}
