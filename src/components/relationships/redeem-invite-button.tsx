'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

export function RedeemInviteButton({ code }: { code: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function redeem() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/invite-links/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const body = (await response.json()) as {
        groupId?: string;
        message?: string;
      };
      if (!response.ok || !body.groupId) {
        setError(
          body.message ??
            'That invite link did not work. It may have expired or been revoked.',
        );
        setPending(false);
        return;
      }
      router.push(`/groups/${body.groupId}`);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <FormMessage error={error} />
      <Button onClick={redeem} disabled={pending} className="min-h-11">
        {pending ? 'Joining…' : 'Join this group'}
      </Button>
    </div>
  );
}
