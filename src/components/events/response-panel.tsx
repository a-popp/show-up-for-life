'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

interface ResponsePanelProps {
  eventId: string;
  canSelfCommit: boolean;
  needsApproval: boolean;
  isStranger: boolean;
  current: 'yes' | 'no' | null;
  withdrawn: boolean;
  waitlisted: boolean;
  joinRequestPending: boolean;
  hasWaitlist: boolean;
  cutoffPassed: boolean;
  acceptsLateJoiners: boolean;
}

/**
 * The commitment controls. Copy is deliberately plain about what Yes means:
 * a firm commitment the host will plan around.
 */
export function ResponsePanel(props: ResponsePanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overlaps, setOverlaps] = useState<
    { id: string; title: string; startAt: string }[]
  >([]);

  async function post(path: string, body?: unknown) {
    setError(null);
    setPending(true);
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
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

  async function respond(response: 'yes' | 'no' | 'undecided') {
    setError(null);
    setPending(true);
    try {
      const res = await fetch(`/api/events/${props.eventId}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ response }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        overlaps?: { id: string; title: string; startAt: string }[];
      };
      if (!res.ok) {
        setError(data.message ?? 'That did not work. Please try again.');
        setPending(false);
        return;
      }
      setOverlaps(data.overlaps ?? []);
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  const closedForNew =
    props.cutoffPassed && !props.acceptsLateJoiners && props.current !== 'yes';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Your response</h2>
      <FormMessage error={error} success={null} />
      {overlaps.length > 0 ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-slate-800">
          <p>
            Heads-up — this overlaps with{' '}
            {overlaps.map((overlap, index) => (
              <span key={overlap.id}>
                {index > 0
                  ? index === overlaps.length - 1
                    ? ' and '
                    : ', '
                  : ''}
                {overlap.title}
              </span>
            ))}
            , which you are already committed to. Only you can see this note.
          </p>
        </div>
      ) : null}
      {props.withdrawn ? (
        <p className="text-sm text-slate-700">
          You withdrew from this event. You can commit again if plans change.
        </p>
      ) : null}
      {props.waitlisted ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-700">
            You are on the waitlist — a firm commitment to attend if a spot
            opens. If one does, you are in.
          </p>
          <Button
            type="button"
            disabled={pending}
            onClick={async () => {
              setError(null);
              setPending(true);
              try {
                const response = await fetch(
                  `/api/events/${props.eventId}/waitlist`,
                  { method: 'DELETE' },
                );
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
            }}
          >
            {pending ? 'Leaving…' : 'Leave the waitlist'}
          </Button>
        </div>
      ) : props.joinRequestPending ? (
        <p className="text-sm text-slate-700">
          Your request to join is waiting for the host.
        </p>
      ) : null}
      {props.current === 'yes' && !props.waitlisted ? (
        <p className="text-sm font-medium text-emerald-800">
          You are committed to attend.
        </p>
      ) : null}
      {closedForNew ? (
        <p className="text-sm text-slate-700">
          The commitment cutoff has passed and this event is not accepting late
          joiners.
        </p>
      ) : null}
      {!props.canSelfCommit &&
      !props.waitlisted &&
      !props.joinRequestPending ? (
        <p className="text-sm text-slate-700">
          {props.needsApproval
            ? 'You can ask the host to join this event.'
            : 'An invitation is required to commit to this event.'}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {props.canSelfCommit && !closedForNew && props.current !== 'yes' ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={() => respond('yes')}
          >
            {props.hasWaitlist ? 'Join the waitlist' : 'Yes — count me in'}
          </Button>
        ) : null}
        {props.needsApproval && !props.joinRequestPending && !closedForNew ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={async () => {
              setError(null);
              setPending(true);
              try {
                const response = await fetch(
                  `/api/events/${props.eventId}/join-requests`,
                  { method: 'POST' },
                );
                if (!response.ok) {
                  const data = (await response.json().catch(() => ({}))) as {
                    message?: string;
                  };
                  setError(data.message ?? 'That did not work.');
                  setPending(false);
                  return;
                }
                setPending(false);
                router.refresh();
              } catch {
                setError('Something went wrong. Please check your connection.');
                setPending(false);
              }
            }}
          >
            Ask to join
          </Button>
        ) : null}
        {(props.canSelfCommit || props.current === 'no') &&
        props.current !== 'no' &&
        props.current !== 'yes' ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={() => respond('no')}
          >
            No — I can&apos;t make it
          </Button>
        ) : null}
        {props.current === null && props.canSelfCommit && !closedForNew ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={() => respond('undecided')}
          >
            Not sure yet
          </Button>
        ) : null}
        {props.current === 'yes' ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={() =>
              post(`/api/events/${props.eventId}/withdraw`, undefined)
            }
          >
            Withdraw
          </Button>
        ) : null}
      </div>
      {props.hasWaitlist &&
      props.current === 'yes' ? null : props.hasWaitlist &&
        props.canSelfCommit ? (
        <p className="text-sm text-slate-600">
          This event is full of firm Yeses. Joining the waitlist is a real
          commitment — if a spot opens, you are in.
        </p>
      ) : null}
      {props.current === 'yes' && props.hasWaitlist ? (
        <p className="text-sm text-slate-600">
          People are waiting for a spot. If you step back from your Yes, your
          spot goes to them immediately — you may not get it back.
        </p>
      ) : null}
    </div>
  );
}
