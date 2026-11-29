'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function UnblockButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unblock() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/blocks/${userId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        setError('That did not work. Please try again.');
        setPending(false);
        return;
      }
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      {error ? (
        <span role="alert" className="text-sm text-red-800">
          {error}
        </span>
      ) : null}
      <Button
        variant="secondary"
        onClick={unblock}
        disabled={pending}
        className="min-h-11"
      >
        {pending ? 'Unblocking…' : 'Unblock'}
      </Button>
    </span>
  );
}
