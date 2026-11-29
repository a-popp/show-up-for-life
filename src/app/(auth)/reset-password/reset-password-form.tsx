'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function ResetPasswordForm({
  resetToken,
}: {
  resetToken: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!resetToken) {
    return (
      <div className="space-y-4">
        <FormMessage error="This reset link is missing its token. Please request a new reset link." />
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center text-slate-900 underline underline-offset-4"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');
    const newPassword = field('newPassword');
    const confirmPassword = field('confirmPassword');

    if (newPassword !== confirmPassword) {
      setError('The passwords you entered do not match.');
      setPending(false);
      return;
    }

    try {
      const result = await authClient.resetPassword({
        newPassword,
        ['token']: resetToken ?? '',
      });

      if (result.error) {
        setError(
          'This reset link could not be used. It may have expired — please request a new one.',
        );
        setPending(false);
        return;
      }

      router.push('/sign-in');
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <FormMessage error={error} />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        hint="At least 12 characters. After resetting, your other sessions are signed out."
      />
      <TextField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
      />
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending ? 'Resetting…' : 'Set new password'}
      </Button>
    </form>
  );
}
