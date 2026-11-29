'use client';

import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type SessionItem = {
  id: string;
  userAgent?: string | null;
  createdAt?: string | Date;
  expiresAt?: string | Date;
};

export function SessionManager({
  initialSessions,
  currentSessionId,
}: {
  initialSessions: SessionItem[];
  currentSessionId?: string;
}) {
  const [sessions, setSessions] = useState<SessionItem[] | null>(
    initialSessions,
  );
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function refresh() {
    const result = await authClient.listSessions();
    if (result.error) {
      setError('Your sessions could not be loaded.');
      setSessions([]);
      return;
    }
    setSessions((result.data ?? []) as SessionItem[]);
  }

  async function onRevokeOthers() {
    setError(null);
    setStatus(null);
    setPending(true);
    try {
      const result = await authClient.revokeOtherSessions();
      if (result.error) {
        setError(
          'The other sessions could not be signed out. Please try again.',
        );
        setPending(false);
        return;
      }
      setStatus('All other sessions have been signed out.');
      await refresh();
      setPending(false);
    } catch {
      setError('The other sessions could not be signed out. Please try again.');
      setPending(false);
    }
  }

  function describeUserAgent(ua: string | null | undefined): string {
    if (!ua) {
      return 'Unknown device or browser';
    }
    return ua.length > 80 ? `${ua.slice(0, 80)}…` : ua;
  }

  return (
    <div className="space-y-4">
      <FormMessage error={error} success={status} />
      {sessions === null ? (
        <p className="text-sm text-slate-600">Loading…</p>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-slate-600">No active sessions found.</p>
      ) : (
        <ul className="space-y-2">
          {sessions.map((item) => (
            <li
              key={item.id}
              className="rounded-md border border-slate-200 bg-white p-3 text-sm"
            >
              <p>{describeUserAgent(item.userAgent)}</p>
              <p className="text-slate-600">
                {item.expiresAt
                  ? `Expires ${new Date(item.expiresAt).toLocaleDateString()}`
                  : ''}
                {currentSessionId && item.id === currentSessionId
                  ? ' · This session'
                  : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        onClick={onRevokeOthers}
        disabled={pending}
        className="min-h-11"
      >
        {pending ? 'Signing out…' : 'Sign out all other sessions'}
      </Button>
    </div>
  );
}
