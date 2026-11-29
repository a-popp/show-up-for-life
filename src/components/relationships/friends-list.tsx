'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { BlockButton } from '@/components/relationships/block-button';

type FriendRow = {
  userId: string;
  displayName: string;
  since: string;
};

export function FriendsList({ friends }: { friends: FriendRow[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(userId: string) {
    setPendingId(userId);
    setError(null);
    try {
      const response = await fetch(`/api/friends/${userId}`, {
        method: 'DELETE',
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

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Your friends</h2>
      <FormMessage error={error} />
      {friends.length === 0 ? (
        <p className="text-sm text-slate-700">
          No friends yet. Share your friend code or use someone else&apos;s to
          get started.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {friends.map((friend) => (
            <li
              key={friend.userId}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="font-medium">{friend.displayName}</p>
                <p className="text-sm text-slate-600">
                  Friends since{' '}
                  {new Date(friend.since).toLocaleDateString(undefined, {
                    dateStyle: 'medium',
                  })}
                </p>
              </div>
              <span className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => remove(friend.userId)}
                  disabled={pendingId === friend.userId}
                  className="min-h-11"
                >
                  Remove friend
                </Button>
                <BlockButton
                  userId={friend.userId}
                  displayName={friend.displayName}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
