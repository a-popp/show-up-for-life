'use client';

import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

type EnrollmentState =
  | { step: 'start' }
  | { step: 'scan'; totpURI: string; backupCodes: string[] }
  | { step: 'enabled' };

export function TotpEnrollment() {
  const [state, setState] = useState<EnrollmentState>({ step: 'start' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const pw = String(form.get('password') ?? '');

    try {
      const result = await authClient.twoFactor.enable({
        password: pw,
      });

      if (result.error) {
        setError(
          'Two-factor setup could not start. Check your password and try again.',
        );
        setPending(false);
        return;
      }

      const data = result.data as {
        totpURI?: string;
        backupCodes?: string[];
      } | null;
      if (!data?.totpURI) {
        setError('The setup response was incomplete. Please try again.');
        setPending(false);
        return;
      }

      setState({
        step: 'scan',
        totpURI: data.totpURI,
        backupCodes: data.backupCodes ?? [],
      });
      setPending(false);
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const code = String(form.get('totpCode') ?? '').replace(/\s/g, '');

    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError(
          'That code did not match. Check the time on your device and try again.',
        );
        setPending(false);
        return;
      }

      setState({ step: 'enabled' });
      setPending(false);
    } catch {
      setError(
        'Something went wrong. Please check your connection and try again.',
      );
      setPending(false);
    }
  }

  if (state.step === 'enabled') {
    return (
      <FormMessage success="Two-factor authentication is now on. You will need your authenticator code when you sign in." />
    );
  }

  if (state.step === 'scan') {
    return (
      <div className="space-y-5">
        <FormMessage error={error} />
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <h3 className="font-medium">
            1. Add this account to your authenticator app
          </h3>
          <p className="mt-1 text-sm text-slate-700">
            Copy this setup link into an authenticator app such as a password
            manager or TOTP app:
          </p>
          <code className="mt-2 block break-all rounded bg-white p-2 text-xs">
            {state.totpURI}
          </code>
        </div>
        {state.backupCodes.length > 0 ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-medium">2. Save your backup codes</h3>
            <p className="mt-1 text-sm text-slate-700">
              Store these somewhere safe. Each can be used once if you lose your
              authenticator.
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs">
              {state.backupCodes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <form onSubmit={onVerify} className="space-y-4">
          <h3 className="font-medium">3. Enter the 6-digit code to finish</h3>
          <TextField
            label="Authenticator code"
            name="totpCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? 'Checking…' : 'Turn on two-factor'}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <form onSubmit={onStart} className="space-y-5">
      <FormMessage error={error} />
      <p className="text-sm text-slate-700">
        Two-factor authentication adds a code from an authenticator app when you
        sign in. Enter your password to start setup.
      </p>
      <TextField
        label="Current password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Starting…' : 'Start two-factor setup'}
      </Button>
    </form>
  );
}
