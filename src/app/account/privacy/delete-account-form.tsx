'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

export function DeleteAccountForm() {
  const router = useRouter();
  const [step, setStep] = useState<'closed' | 'confirm'>('closed');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');
    const password = field('password');
    const confirmation = field('confirmation');

    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          password,
          confirmation,
        }),
      });

      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'The account could not be deleted.');
        setPending(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  if (step === 'closed') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-700">
          Deleting your account removes your sign-in, profile, consents, and
          security settings. This cannot be undone. You can download your data
          first using the export above — there is no pressure either way.
        </p>
        <Button
          variant="secondary"
          onClick={() => setStep('confirm')}
          className="min-h-11"
        >
          I want to delete my account
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-md border border-red-200 bg-red-50 p-4"
    >
      <FormMessage error={error} />
      <p className="text-sm text-slate-900">
        To confirm, enter your current password and type <strong>DELETE</strong>{' '}
        in the confirmation field.
      </p>
      <TextField
        label="Current password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <TextField
        label="Type DELETE to confirm"
        name="confirmation"
        autoComplete="off"
        required
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? 'Deleting…' : 'Delete my account permanently'}
        </Button>
        <Button
          variant="secondary"
          onClick={() => setStep('closed')}
          disabled={pending}
          className="min-h-11"
        >
          Keep my account
        </Button>
      </div>
    </form>
  );
}
