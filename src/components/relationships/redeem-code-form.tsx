'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

export function RedeemCodeForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code') ?? '');
    try {
      const response = await fetch('/api/friends/code/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'That code did not work.');
        setPending(false);
        return;
      }
      form.reset();
      setSuccess('You are now friends.');
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Use a friend code</h2>
      <p className="text-sm text-slate-700">
        If someone shared their code with you, enter it here to become friends.
      </p>
      <FormMessage error={error} success={success} />
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <TextField
            label="Friend code"
            name="code"
            required
            minLength={8}
            maxLength={8}
            autoComplete="off"
            hint="8 letters and numbers, no spaces."
          />
        </div>
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? 'Checking…' : 'Use code'}
        </Button>
      </form>
    </div>
  );
}
