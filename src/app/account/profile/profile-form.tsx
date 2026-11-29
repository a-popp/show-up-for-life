'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useSyncExternalStore, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

export function ProfileForm({
  initialDisplayName,
  initialTimeZone,
  timeZones,
}: {
  initialDisplayName: string;
  initialTimeZone: string | null;
  timeZones: string[];
}) {
  const router = useRouter();
  const selectId = useId();
  const [timeZone, setTimeZone] = useState(initialTimeZone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const detected = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
    () => null,
  );
  const suggested = detected && timeZones.includes(detected) ? detected : null;
  const effectiveTimeZone =
    timeZone || (suggested && !initialTimeZone ? suggested : '');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);

    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          displayName: String(form.get('displayName') ?? ''),
          timeZone: String(form.get('timeZone') ?? ''),
        }),
      });

      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'Your profile could not be saved.');
        setPending(false);
        return;
      }

      setSuccess('Your profile has been saved.');
      setPending(false);
      router.refresh();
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
        label="Display name"
        name="displayName"
        autoComplete="nickname"
        required
        maxLength={80}
        defaultValue={initialDisplayName}
        hint="Shown to other people. It does not have to be unique or your legal name."
      />
      <div className="space-y-1">
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-slate-900"
        >
          Time zone{' '}
          <span className="text-red-700" aria-hidden="true">
            *
          </span>
        </label>
        <p id={`${selectId}-hint`} className="text-sm text-slate-600">
          Used to show event times in your local time.
          {suggested
            ? ` Your browser reported ${suggested}; it is only a suggestion — choose whatever is correct for you.`
            : ' Choose the time zone you want to use.'}{' '}
          It is never stored or changed without you choosing it here.
        </p>
        <select
          id={selectId}
          name="timeZone"
          required
          value={effectiveTimeZone}
          onChange={(event) => setTimeZone(event.target.value)}
          aria-describedby={`${selectId}-hint`}
          className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <option value="" disabled>
            Choose a time zone
          </option>
          {timeZones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  );
}
