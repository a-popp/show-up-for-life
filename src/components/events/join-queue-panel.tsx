'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

interface JoinQueuePanelProps {
  eventId: string;
  requests: { id: string; userId: string; displayName: string }[];
}

/** Host queue for stranger join requests. */
export function JoinQueuePanel(props: JoinQueuePanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolve(requestId: string, resolution: 'approved' | 'denied') {
    setError(null);
    setPending(true);
    try {
      const response = await fetch(
        `/api/events/${props.eventId}/join-requests/${requestId}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ resolution }),
        },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setError(data.message ?? 'That did not work. Please try again.');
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

  if (props.requests.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Requests to join</h2>
      <FormMessage error={error} success={null} />
      <ul className="space-y-3">
        {props.requests.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-3 text-sm"
          >
            <span>{request.displayName}</span>
            <span className="flex gap-2">
              <Button
                type="button"
                disabled={pending}
                onClick={() => resolve(request.id, 'approved')}
              >
                Approve
              </Button>
              <Button
                type="button"
                disabled={pending}
                onClick={() => resolve(request.id, 'denied')}
              >
                Decline
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
