'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

type ResultRow = {
  id: string;
  name: string;
  description: string;
  visibility: string;
  memberCount: number;
  alreadyMember: boolean;
};

export function DiscoverGroups() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<ResultRow[]>([]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSearched(false);
    setPending(true);
    const query = String(new FormData(event.currentTarget).get('q') ?? '');
    try {
      const response = await fetch(
        `/api/groups/discover?q=${encodeURIComponent(query)}`,
      );
      const body = (await response.json()) as { results: ResultRow[] };
      setResults(body.results);
      setSearched(true);
      setPending(false);
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function join(groupId: string) {
    setJoiningId(groupId);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/groups/${groupId}/join`, {
        method: 'POST',
      });
      const body = (await response.json()) as {
        outcome?: string;
        message?: string;
      };
      if (!response.ok) {
        setError(body.message ?? 'That did not work. Please try again.');
        setJoiningId(null);
        return;
      }
      setNotice(
        body.outcome === 'joined'
          ? 'You have joined the group.'
          : 'Your join request has been sent. An owner or admin will review it.',
      );
      setJoiningId(null);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setJoiningId(null);
    }
  }

  return (
    <div className="space-y-4">
      <FormMessage error={error} success={notice} />
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <TextField
            label="Search groups"
            name="q"
            required
            hint="Search by name or description."
          />
        </div>
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? 'Searching…' : 'Search'}
        </Button>
      </form>
      {searched ? (
        results.length === 0 ? (
          <p className="text-sm text-slate-700">
            No groups matched. Invite-only groups never appear in search.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white shadow-sm">
            {results.map((result) => (
              <li key={result.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{result.name}</p>
                    <p className="text-sm text-slate-600">
                      {result.memberCount}{' '}
                      {result.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      {result.visibility === 'public'
                        ? 'Public — join instantly'
                        : 'Join by request'}
                    </p>
                  </div>
                  {result.alreadyMember ? (
                    <span className="text-sm text-slate-600">
                      You are a member
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => join(result.id)}
                      disabled={joiningId === result.id}
                      className="min-h-11"
                    >
                      {result.visibility === 'public'
                        ? 'Join group'
                        : 'Request to join'}
                    </Button>
                  )}
                </div>
                {result.description ? (
                  <p className="text-sm text-slate-700">{result.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
