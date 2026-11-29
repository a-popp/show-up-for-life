'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

type SearchResult = { userId: string; displayName: string } | null;

export function DiscoverySection({ initialOptIn }: { initialOptIn: boolean }) {
  const router = useRouter();
  const [optIn, setOptIn] = useState(initialOptIn);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [result, setResult] = useState<SearchResult>(null);

  async function toggleOptIn(next: boolean) {
    setOptIn(next);
    setError(null);
    try {
      await fetch('/api/contact-settings', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ allowEmailDiscovery: next }),
      });
    } catch {
      setError('Your preference could not be saved. Please try again.');
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setSearched(false);
    setResult(null);
    setPending(true);
    const email = String(new FormData(event.currentTarget).get('email') ?? '');
    try {
      const response = await fetch(
        `/api/friends/discover?email=${encodeURIComponent(email)}`,
      );
      const body = (await response.json()) as {
        result: SearchResult;
        message?: string;
      };
      if (!response.ok) {
        setError(body.message ?? 'The search did not work. Please try again.');
        setPending(false);
        return;
      }
      setResult(body.result);
      setSearched(true);
      setPending(false);
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function sendRequest(userId: string) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/friends/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ recipientId: userId }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'The request could not be sent.');
        setPending(false);
        return;
      }
      setSuccess('Your friend request has been sent.');
      setResult(null);
      setSearched(false);
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Find someone by email</h2>
      <p className="text-sm text-slate-700">
        You can search for someone by their exact email address — but only if
        they have chosen to be findable this way. If nothing comes up, it may
        mean they have not opted in, not that they are absent.
      </p>
      <FormMessage error={error} success={success} />
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <TextField
            label="Email address"
            name="email"
            type="email"
            required
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? 'Searching…' : 'Search'}
        </Button>
      </form>
      {searched ? (
        result ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 p-3">
            <span className="font-medium">{result.displayName}</span>
            <Button
              onClick={() => sendRequest(result.userId)}
              disabled={pending}
              className="min-h-11"
            >
              Send friend request
            </Button>
          </div>
        ) : (
          <p className="text-sm text-slate-700">
            No one came up for that address. They may not have an account, or
            they may not have chosen to be findable by email.
          </p>
        )
      ) : null}
      <div className="space-y-2 border-t border-slate-200 pt-4">
        <div className="flex items-start gap-3">
          <input
            id="email-discovery-opt-in"
            type="checkbox"
            checked={optIn}
            onChange={(event) => toggleOptIn(event.target.checked)}
            className="mt-1 h-5 w-5 rounded border-slate-300"
          />
          <label htmlFor="email-discovery-opt-in" className="text-sm">
            <span className="font-medium text-slate-900">
              Let people who know my email address find me
            </span>
            <span className="mt-1 block text-slate-600">
              Off by default. When on, someone who types your exact email
              address can find you and send a friend request. You can turn this
              off at any time.
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
