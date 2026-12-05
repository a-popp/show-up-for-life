'use client';

import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type PasskeyItem = {
  id: string;
  name?: string | null;
  deviceType?: string;
  createdAt?: string | Date | null;
};

export function PasskeyManager({
  initialPasskeys,
}: {
  initialPasskeys: PasskeyItem[];
}) {
  const [passkeys, setPasskeys] = useState<PasskeyItem[] | null>(
    initialPasskeys,
  );
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function refresh() {
    const result = await authClient.passkey.listUserPasskeys();
    if (result.error) {
      setError('Your passkeys could not be loaded.');
      setPasskeys([]);
      return;
    }
    setPasskeys((result.data ?? []) as PasskeyItem[]);
  }

  async function onAdd() {
    setError(null);
    setStatus(null);
    setPending(true);
    try {
      const result = await authClient.passkey.addPasskey();
      if (result.error) {
        setError(
          'The passkey could not be registered. Your device or browser may not support passkeys, or the ceremony was cancelled.',
        );
        setPending(false);
        return;
      }
      setStatus(
        'Passkey registered. You can now use it to sign in without a password.',
      );
      await refresh();
      setPending(false);
    } catch {
      setError('The passkey ceremony did not complete. Please try again.');
      setPending(false);
    }
  }

  async function onDelete(id: string) {
    setError(null);
    setStatus(null);
    setPending(true);
    try {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        setError('The passkey could not be removed. Please try again.');
        setPending(false);
        return;
      }
      setStatus('Passkey removed.');
      await refresh();
      setPending(false);
    } catch {
      setError('The passkey could not be removed. Please try again.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormMessage error={error} success={status} />
      <p className="text-sm text-slate-700">
        Passkeys let you sign in with your device unlock method — like a
        fingerprint, face, or PIN — instead of a password. They are resistant to
        phishing because they only work on this service.
      </p>
      {passkeys === null ? (
        <p className="text-sm text-slate-600">Loading…</p>
      ) : passkeys.length === 0 ? (
        <p className="text-sm text-slate-600">No passkeys registered yet.</p>
      ) : (
        <ul className="space-y-2">
          {passkeys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white p-3"
            >
              <span className="text-sm">
                {key.name || 'Passkey'}{' '}
                {key.deviceType ? `· ${key.deviceType}` : ''}
              </span>
              <Button
                variant="secondary"
                onClick={() => onDelete(key.id)}
                disabled={pending}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button onClick={onAdd} disabled={pending} className="min-h-11">
        {pending ? 'Working…' : 'Register a passkey'}
      </Button>
    </div>
  );
}
