'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type Step = { name: 'credentials' } | { name: 'totp' };

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'credentials' });
  const [error, setError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Conditional passkey UI: where the browser supports it, registered
    // passkeys appear in the email field's autofill. Non-support,
    // cancellation, and failure are all silent — the manual button is the
    // always-available path and autofill must never block password entry.
    if (
      typeof window.PublicKeyCredential?.isConditionalMediationAvailable !==
      'function'
    ) {
      return;
    }
    let cancelled = false;
    window.PublicKeyCredential.isConditionalMediationAvailable()
      .then(async (available) => {
        if (!available || cancelled) {
          return;
        }
        try {
          const result = await authClient.signIn.passkey({ autoFill: true });
          if (result?.data && !cancelled) {
            router.push('/account');
            router.refresh();
          }
        } catch {
          // silent — see above
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onPasskeySignIn() {
    setError(null);
    setVerificationNotice(null);
    setPending(true);

    try {
      const result = await authClient.signIn.passkey();
      if (result.error) {
        const code =
          'code' in result.error ? String(result.error.code) : undefined;
        if (code === 'EMAIL_NOT_VERIFIED') {
          // No verification email is sent on the passkey path — point the
          // person at the password path, which resends automatically.
          setVerificationNotice(
            'This account’s email address still needs verification. Sign in with your password and a new verification link will be sent to you.',
          );
        } else if (
          code === 'AUTH_CANCELLED' ||
          (code ?? '').startsWith('ERROR_')
        ) {
          // The person cancelled the prompt or no passkey matched. This is
          // a normal outcome, not a failure — stay quiet rather than
          // alarm them (Task 7: no manufactured urgency).
        } else {
          setError(
            'The passkey sign-in did not complete. You can try again, or sign in with your password instead.',
          );
        }
        setPending(false);
        return;
      }

      router.push('/account');
      router.refresh();
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  async function onSubmitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setVerificationNotice(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');

    try {
      const result = await authClient.signIn.email({
        email: field('email'),
        password: field('password'),
        // Embedded in the verification email when sign-in is blocked for
        // an unverified account, so completing verification lands the
        // user on their account page.
        callbackURL: '/account',
      });

      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          // Only reachable after the correct password, so it is safe to be
          // specific. sendOnSignIn has already queued a fresh link.
          setVerificationNotice(
            'This account’s email address still needs verification. A new verification link is on its way — open it within one hour, then sign in.',
          );
        } else {
          setError(
            'The email address or password did not match an account. Please check and try again.',
          );
        }
        setPending(false);
        return;
      }

      const data = result.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        setStep({ name: 'totp' });
        setPending(false);
        return;
      }

      router.push('/account');
      router.refresh();
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  async function onSubmitTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const code = String(form.get('totpCode') ?? '').replace(/\s/g, '');

    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError(
          'That code did not match. Check your authenticator app and try again.',
        );
        setPending(false);
        return;
      }

      router.push('/account');
      router.refresh();
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  if (step.name === 'totp') {
    return (
      // Keys force React to remount the whole form subtree on a step
      // change. Without them, positional reconciliation reuses the password
      // input's DOM node for the code input — type flips password -> text
      // and the just-typed password appears in plaintext.
      <form key="totp" onSubmit={onSubmitTotp} className="space-y-5">
        <FormMessage error={error} />
        <p className="text-slate-700">
          This account has two-factor authentication. Enter the 6-digit code
          from your authenticator app to finish signing in.
        </p>
        <TextField
          label="Authenticator code"
          name="totpCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          hint="The 6-digit code refreshes every 30 seconds."
        />
        <Button type="submit" disabled={pending} className="min-h-11 w-full">
          {pending ? 'Checking…' : 'Verify and sign in'}
        </Button>
      </form>
    );
  }

  return (
    <form
      key="credentials"
      onSubmit={onSubmitCredentials}
      className="space-y-5"
    >
      <FormMessage error={error} success={verificationNotice} />
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="username webauthn"
        required
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-sm text-slate-600">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <Button
        type="button"
        variant="secondary"
        onClick={onPasskeySignIn}
        disabled={pending}
        className="min-h-11 w-full"
      >
        Sign in with a passkey
      </Button>
      <p className="text-sm text-slate-600">
        Passkeys use your device unlock method — like a fingerprint, face, or
        PIN — instead of a password.
      </p>
    </form>
  );
}
