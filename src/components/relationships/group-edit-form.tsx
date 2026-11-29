'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

const visibilityOptions = [
  { value: 'invite_only', label: 'Invite only' },
  { value: 'private_searchable', label: 'Searchable, join by request' },
  { value: 'public', label: 'Public, join instantly' },
] as const;

export function GroupEditForm({
  groupId,
  initialName,
  initialDescription,
  initialVisibility,
}: {
  groupId: string;
  initialName: string;
  initialDescription: string;
  initialVisibility: string;
}) {
  const router = useRouter();
  const baseId = useId();
  const [visibility, setVisibility] = useState(initialVisibility);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: String(data.get('name') ?? ''),
          description: String(data.get('description') ?? ''),
          visibility,
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'The group could not be saved.');
        setPending(false);
        return;
      }
      setSuccess('The group has been saved.');
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold">Group settings</h2>
      <FormMessage error={error} success={success} />
      <div className="space-y-1">
        <label
          htmlFor={`${baseId}-name`}
          className="block text-sm font-medium text-slate-900"
        >
          Group name
        </label>
        <input
          id={`${baseId}-name`}
          name="name"
          required
          maxLength={80}
          defaultValue={initialName}
          className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
        />
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`${baseId}-description`}
          className="block text-sm font-medium text-slate-900"
        >
          Description
        </label>
        <textarea
          id={`${baseId}-description`}
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={initialDescription}
          className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
        />
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`${baseId}-visibility`}
          className="block text-sm font-medium text-slate-900"
        >
          Who can find and join this group?
        </label>
        <select
          id={`${baseId}-visibility`}
          value={visibility}
          onChange={(event) => setVisibility(event.target.value)}
          className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          {visibilityOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-sm text-slate-600">
          Non-members can never see who is in the group — only the member count,
          and only if the group is searchable or public.
        </p>
      </div>
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Saving…' : 'Save settings'}
      </Button>
    </form>
  );
}
