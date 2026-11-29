'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type QueueRow = {
  id: string;
  userId: string;
  displayName: string;
  createdAt: string;
};

export function JoinQueuePanel({ queue }: { queue: QueueRow[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function review(id: string, approve: boolean) {
    setPendingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/join-requests/${id}/review`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ approve }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { message?: string };
        setError(body.message ?? 'That did not work. Please try again.');
        setPendingId(null);
        return;
      }
      setPendingId(null);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPendingId(null);
    }
  }

  if (queue.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Join requests</h2>
      <FormMessage error={error} />
      <ul className="divide-y divide-slate-200">
        {queue.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p className="font-medium">{row.displayName}</p>
              <p className="text-sm text-slate-600">
                Requested{' '}
                {new Date(row.createdAt).toLocaleDateString(undefined, {
                  dateStyle: 'medium',
                })}
              </p>
            </div>
            <span className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => review(row.id, true)}
                disabled={pendingId === row.id}
                className="min-h-11"
              >
                Approve
              </Button>
              <Button
                variant="secondary"
                onClick={() => review(row.id, false)}
                disabled={pendingId === row.id}
                className="min-h-11"
              >
                Deny
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
