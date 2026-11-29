'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type InvitationRow = {
  id: string;
  inviteeDisplayName: string;
  inviterDisplayName: string;
  createdAt: string;
};

export function PendingInvitationsPanel({
  invitations,
}: {
  invitations: InvitationRow[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cancel(id: string) {
    setPendingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/invitations/${id}/cancel`, {
        method: 'POST',
      });
      if (!response.ok) {
        setError('The invitation could not be cancelled. Please try again.');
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

  if (invitations.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Pending invitations</h2>
      <FormMessage error={error} />
      <ul className="divide-y divide-slate-200">
        {invitations.map((invitation) => (
          <li
            key={invitation.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2"
          >
            <p className="text-sm">
              <span className="font-medium">
                {invitation.inviteeDisplayName}
              </span>{' '}
              invited by {invitation.inviterDisplayName}
            </p>
            <Button
              variant="secondary"
              onClick={() => cancel(invitation.id)}
              disabled={pendingId === invitation.id}
              className="min-h-11"
            >
              Cancel invitation
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
