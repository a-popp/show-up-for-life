'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { BlockButton } from '@/components/relationships/block-button';

type InvitationRow = {
  id: string;
  groupId: string;
  groupName: string;
  inviterId: string;
  inviterDisplayName: string;
};

export function GroupInvitationsSection({
  invitations,
}: {
  invitations: InvitationRow[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(id: string, accept: boolean) {
    setPendingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/invitations/${id}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accept }),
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

  if (invitations.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Group invitations</h2>
      <FormMessage error={error} />
      <ul className="divide-y divide-slate-200">
        {invitations.map((invitation) => (
          <li
            key={invitation.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <p className="text-sm">
              <span className="font-medium">
                {invitation.inviterDisplayName}
              </span>{' '}
              invited you to{' '}
              <span className="font-medium">{invitation.groupName}</span>
            </p>
            <span className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => respond(invitation.id, true)}
                disabled={pendingId === invitation.id}
                className="min-h-11"
              >
                Accept
              </Button>
              <Button
                variant="secondary"
                onClick={() => respond(invitation.id, false)}
                disabled={pendingId === invitation.id}
                className="min-h-11"
              >
                Decline
              </Button>
              <BlockButton
                userId={invitation.inviterId}
                displayName={invitation.inviterDisplayName}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
