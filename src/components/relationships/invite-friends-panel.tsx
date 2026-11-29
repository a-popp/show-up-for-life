'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type FriendOption = { userId: string; displayName: string };

export function InviteFriendsPanel({
  groupId,
  friends,
}: {
  groupId: string;
  friends: FriendOption[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  async function invite(userId: string) {
    setPendingId(userId);
    setError(null);
    try {
      const response = await fetch(`/api/groups/${groupId}/invitations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ inviteeId: userId }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { message?: string };
        setError(body.message ?? 'The invitation could not be sent.');
        setPendingId(null);
        return;
      }
      setInvitedIds((current) => new Set(current).add(userId));
      setPendingId(null);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Invite friends</h2>
      <p className="text-sm text-slate-700">
        You can invite people you are friends with. They will see the invitation
        in the app — nothing is emailed.
      </p>
      <FormMessage error={error} />
      {friends.length === 0 ? (
        <p className="text-sm text-slate-700">
          None of your friends are available to invite right now.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {friends.map((friend) => (
            <li
              key={friend.userId}
              className="flex flex-wrap items-center justify-between gap-3 py-2"
            >
              <span className="font-medium">{friend.displayName}</span>
              {invitedIds.has(friend.userId) ? (
                <span className="text-sm text-slate-600">Invited</span>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => invite(friend.userId)}
                  disabled={pendingId === friend.userId}
                  className="min-h-11"
                >
                  Invite
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
