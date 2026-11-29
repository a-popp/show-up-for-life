'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

const visibilityOptions = [
  {
    value: 'invite_only',
    label: 'Invite only',
    description:
      'Hidden from everyone outside the group. People join only by invitation or an invite link.',
  },
  {
    value: 'private_searchable',
    label: 'Searchable, join by request',
    description:
      'People can find the group by searching, but joining requires approval by an owner or admin.',
  },
  {
    value: 'public',
    label: 'Public, join instantly',
    description:
      'People can find the group by searching and join right away. Only the member count is ever visible to non-members.',
  },
] as const;

export function CreateGroupForm() {
  const router = useRouter();
  const baseId = useId();
  const [visibility, setVisibility] = useState<string>('invite_only');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: String(data.get('name') ?? ''),
          description: String(data.get('description') ?? ''),
          visibility,
        }),
      });
      const body = (await response.json()) as {
        message?: string;
        group?: { id: string };
      };
      if (!response.ok || !body.group) {
        setError(body.message ?? 'The group could not be created.');
        setPending(false);
        return;
      }
      router.push(`/groups/${body.group.id}`);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold">Create a group</h2>
      <FormMessage error={error} />
      <TextField
        label="Group name"
        name="name"
        required
        maxLength={80}
        hint="Names do not have to be unique."
      />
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
          className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-900">
          Who can find and join this group?
        </legend>
        {visibilityOptions.map((option) => (
          <div key={option.value} className="flex items-start gap-3">
            <input
              id={`${baseId}-${option.value}`}
              type="radio"
              name="visibility"
              value={option.value}
              checked={visibility === option.value}
              onChange={() => setVisibility(option.value)}
              className="mt-1 h-5 w-5 border-slate-300"
            />
            <label htmlFor={`${baseId}-${option.value}`} className="text-sm">
              <span className="font-medium text-slate-900">{option.label}</span>
              <span className="mt-0.5 block text-slate-600">
                {option.description}
              </span>
            </label>
          </div>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Creating…' : 'Create group'}
      </Button>
    </form>
  );
}
