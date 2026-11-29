'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

export function LeaveGroupButton({
  groupId,
  isOwner,
}: {
  groupId: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isOwner) {
    return (
      <p className="text-sm text-slate-600">
        Owners cannot leave a group. Transfer ownership or archive it first —
        groups are never left without an owner.
      </p>
    );
  }

  async function leave() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/groups/${groupId}/leave`, {
        method: 'POST',
      });
      if (!response.ok) {
        const body = (await response.json()) as { message?: string };
        setError(body.message ?? 'You could not leave right now.');
        setPending(false);
        return;
      }
      router.push('/groups');
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <FormMessage error={error} />
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium">Leave this group?</p>
          <Button onClick={leave} disabled={pending} className="min-h-11">
            {pending ? 'Leaving…' : 'Yes, leave'}
          </Button>
          <Button
            variant="secondary"
            onClick={() => setConfirming(false)}
            className="min-h-11"
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          onClick={() => setConfirming(true)}
          className="min-h-11"
        >
          Leave this group
        </Button>
      )}
    </div>
  );
}
