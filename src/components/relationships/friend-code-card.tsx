'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type ActiveCode = {
  code: string;
  expiresAt: string;
} | null;

export function FriendCodeCard({ activeCode }: { activeCode: ActiveCode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/friends/code', { method: 'POST' });
      if (!response.ok) {
        const body = (await response.json()) as { message?: string };
        setError(body.message ?? 'A code could not be created right now.');
        setPending(false);
        return;
      }
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function revoke() {
    setPending(true);
    setError(null);
    try {
      await fetch('/api/friends/code', { method: 'DELETE' });
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('The code could not be copied. You can select it manually.');
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Your friend code</h2>
      <p className="text-sm text-slate-700">
        Share this code in person or however you like. Anyone with the code can
        become your friend while it is valid — it works as many times as you
        need for 48 hours. You can replace or revoke it at any time.
      </p>
      <FormMessage error={error} />
      {activeCode ? (
        <div className="space-y-3">
          <p className="font-mono text-2xl font-bold tracking-widest">
            {activeCode.code}
          </p>
          <p className="text-sm text-slate-600">
            Valid until{' '}
            {new Date(activeCode.expiresAt).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            .
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              onClick={() => copy(activeCode.code)}
              className="min-h-11"
            >
              {copied ? 'Copied' : 'Copy code'}
            </Button>
            <Button
              variant="secondary"
              onClick={generate}
              disabled={pending}
              className="min-h-11"
            >
              Replace code
            </Button>
            <Button
              variant="secondary"
              onClick={revoke}
              disabled={pending}
              className="min-h-11"
            >
              Revoke code
            </Button>
          </div>
          <p className="text-sm text-slate-600">
            Replacing the code makes the old one stop working immediately.
          </p>
        </div>
      ) : (
        <Button onClick={generate} disabled={pending} className="min-h-11">
          {pending ? 'Creating…' : 'Create a friend code'}
        </Button>
      )}
    </div>
  );
}
