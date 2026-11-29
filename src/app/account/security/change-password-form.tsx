'use client';

import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function ChangePasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);

    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const field = (name: string) => String(form.get(name) ?? '');
    const newPassword = field('newPassword');
    const confirmPassword = field('confirmPassword');

    if (newPassword !== confirmPassword) {
      setError('The new passwords you entered do not match.');
      setPending(false);
      return;
    }

    try {
      const result = await authClient.changePassword({
        currentPassword: field('currentPassword'),
        newPassword,
        revokeOtherSessions: true,
      });

      if (result.error) {
        setError(
          'Your password could not be changed. Check that your current password is correct and that the new one meets the requirements.',
        );
        setPending(false);
        return;
      }

      formEl.reset();
      setSuccess(
        'Your password has been changed. Other sessions have been signed out.',
      );
      setPending(false);
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <FormMessage error={error} success={success} />
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        hint="At least 12 characters. Changing your password signs out your other sessions."
      />
      <TextField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
      />
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Changing…' : 'Change password'}
      </Button>
    </form>
  );
}
