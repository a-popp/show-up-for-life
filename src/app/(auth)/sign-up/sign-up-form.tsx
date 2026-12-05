'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CheckboxField } from '@/components/forms/checkbox-field';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

export function SignUpForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');
    const password = field('password');
    const confirmPassword = field('confirmPassword');

    if (password !== confirmPassword) {
      setError('The passwords you entered do not match.');
      setPending(false);
      return;
    }

    try {
      const response = await fetch('/api/sign-up', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: field('email'),
          password,
          displayName: field('displayName'),
          ageAttested: form.get('ageAttested') === 'true',
          privacyNoticeAcknowledged:
            form.get('privacyNoticeAcknowledged') === 'true',
        }),
      });

      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'The account could not be created.');
        setPending(false);
        return;
      }

      setSubmitted(true);
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-md border border-success-ink/30 bg-success-bg p-5 text-success-ink"
      >
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-sm">
          If this address can be used for a Show Up For Life account, a
          verification link is on its way. Open the link within one hour to
          verify your email and continue.
        </p>
        <p className="text-sm">
          Already verified?{' '}
          <Link href="/sign-in" className="underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <FormMessage error={error} />
      <TextField
        label="Display name"
        name="displayName"
        autoComplete="nickname"
        required
        maxLength={80}
        hint="The name other people will see. It does not have to be your legal name, and you can change it later."
      />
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
        autoComplete="new-password"
        required
        minLength={12}
        hint="At least 12 characters. A passphrase of several words works well."
      />
      <TextField
        label="Confirm password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
      />
      <CheckboxField name="ageAttested" required>
        I confirm that I am 18 years of age or older. Show Up For Life is an
        adults-only service.
      </CheckboxField>
      <CheckboxField name="privacyNoticeAcknowledged" required>
        I have read and understand the{' '}
        <Link
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4"
        >
          privacy notice
        </Link>{' '}
        (opens in a new tab): Show Up For Life collects only the data needed to
        coordinate gatherings, never sells personal data, and lets me export or
        delete my data at any time.
      </CheckboxField>
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending ? 'Creating your account…' : 'Create account'}
      </Button>
    </form>
  );
}
