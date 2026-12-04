'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function MarkReadButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function markAll() {
    setPending(true);
    try {
      const response = await fetch('/api/notifications', { method: 'POST' });
      if (response.ok) {
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Button type="button" disabled={pending} onClick={markAll}>
      {pending ? 'Marking…' : 'Mark all as read'}
    </Button>
  );
}
