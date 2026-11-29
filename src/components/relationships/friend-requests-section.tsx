'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { BlockButton } from '@/components/relationships/block-button';

type RequestRow = {
  id: string;
  userId: string;
  displayName: string;
  createdAt: string;
};

export function FriendRequestsSection({
  incoming,
  outgoing,
}: {
  incoming: RequestRow[];
  outgoing: RequestRow[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(
    requestId: string,
    action: 'accept' | 'decline' | 'cancel',
  ) {
    setPendingId(requestId);
    setError(null);
    try {
      const response = await fetch(
        `/api/friends/requests/${requestId}/${action}`,
        {
          method: 'POST',
        },
      );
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

  if (incoming.length === 0 && outgoing.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Friend requests</h2>
      <FormMessage error={error} />
      {incoming.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-slate-900">
            Waiting for you
          </h3>
          <ul className="divide-y divide-slate-200">
            {incoming.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="font-medium">{request.displayName}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <Button
                    onClick={() => act(request.id, 'accept')}
                    disabled={pendingId === request.id}
                    className="min-h-11"
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => act(request.id, 'decline')}
                    disabled={pendingId === request.id}
                    className="min-h-11"
                  >
                    Decline
                  </Button>
                  <BlockButton
                    userId={request.userId}
                    displayName={request.displayName}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {outgoing.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-slate-900">Sent by you</h3>
          <ul className="divide-y divide-slate-200">
            {outgoing.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="font-medium">{request.displayName}</span>
                <Button
                  variant="secondary"
                  onClick={() => act(request.id, 'cancel')}
                  disabled={pendingId === request.id}
                  className="min-h-11"
                >
                  Cancel request
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
