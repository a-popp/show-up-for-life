'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type Step = { name: 'credentials' } | { name: 'totp' };

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'credentials' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');

    try {
      const result = await authClient.signIn.email({
        email: field('email'),
        password: field('password'),
      });

      if (result.error) {
        setError(
          'The email address or password did not match an account. Please check and try again.',
        );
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
      <FormMessage error={error} />
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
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
    </form>
  );
}
