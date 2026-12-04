'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

interface HostPanelProps {
  eventId: string;
  status: string;
  isGroupEvent: boolean;
  attendees: { userId: string; displayName: string }[];
  cohostIds: string[];
  hostId: string | null;
}

/** Host/governance controls: publish, cancel, reschedule, cohosts, removals. */
export function HostPanel(props: HostPanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  async function call(
    path: string,
    method: string,
    body?: unknown,
    successMessage?: string,
  ) {
    setError(null);
    setSuccess(null);
    setPending(true);
    try {
      const response = await fetch(path, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        setError(data.message ?? 'That did not work. Please try again.');
        setPending(false);
        return false;
      }
      if (successMessage) {
        setSuccess(successMessage);
      }
      setPending(false);
      router.refresh();
      return true;
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
      return false;
    }
  }

  async function onReschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload = {
      startAt: String(data.get('startAt') ?? ''),
      endAt: String(data.get('endAt') ?? '') || null,
      cutoffAt: String(data.get('cutoffAt') ?? '') || null,
    };
    const ok = await call(
      `/api/events/${props.eventId}/reschedule`,
      'POST',
      payload,
    );
    if (ok) {
      setShowReschedule(false);
    }
  }

  async function onCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ok = await call(`/api/events/${props.eventId}/cancel`, 'POST', {
      message: String(data.get('message') ?? ''),
    });
    if (ok) {
      setShowCancel(false);
    }
  }

  const invitees = props.attendees.filter(
    (attendee) =>
      attendee.userId !== props.hostId &&
      !props.cohostIds.includes(attendee.userId),
  );

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Host controls</h2>
      <FormMessage error={error} success={success} />
      <div className="flex flex-wrap gap-3">
        {props.status === 'draft' ? (
          <Button
            type="button"
            disabled={pending}
            className="min-h-11"
            onClick={() =>
              call(`/api/events/${props.eventId}/publish`, 'POST', undefined)
            }
          >
            Publish event
          </Button>
        ) : null}
        {props.status === 'published' ? (
          <>
            <Button
              type="button"
              disabled={pending}
              className="min-h-11"
              onClick={() => setShowReschedule((value) => !value)}
            >
              Reschedule
            </Button>
            <Button
              type="button"
              disabled={pending}
              className="min-h-11"
              onClick={() => setShowCancel((value) => !value)}
            >
              Cancel event
            </Button>
          </>
        ) : null}
      </div>
      {showReschedule ? (
        <form
          onSubmit={onReschedule}
          className="space-y-3 rounded-md border border-slate-200 p-4"
        >
          <p className="text-sm text-slate-700">
            Rescheduling resets every response — attendees will be asked to
            commit again for the new time. That honesty is the point: a Yes for
            one time is not a Yes for another.
          </p>
          <label
            className="block text-sm font-medium"
            htmlFor="reschedule-start"
          >
            New start
          </label>
          <input
            id="reschedule-start"
            type="datetime-local"
            name="startAt"
            required
            className="block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <label className="block text-sm font-medium" htmlFor="reschedule-end">
            New end (optional)
          </label>
          <input
            id="reschedule-end"
            type="datetime-local"
            name="endAt"
            className="block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <label
            className="block text-sm font-medium"
            htmlFor="reschedule-cutoff"
          >
            New cutoff (optional)
          </label>
          <input
            id="reschedule-cutoff"
            type="datetime-local"
            name="cutoffAt"
            className="block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? 'Rescheduling…' : 'Reschedule and reset responses'}
          </Button>
        </form>
      ) : null}
      {showCancel ? (
        <form
          onSubmit={onCancel}
          className="space-y-3 rounded-md border border-slate-200 p-4"
        >
          <p className="text-sm text-slate-700">
            Cancelling releases everyone from their commitments and notifies
            them. It cannot be undone.
          </p>
          <label className="block text-sm font-medium" htmlFor="cancel-message">
            Message to attendees (optional)
          </label>
          <textarea
            id="cancel-message"
            name="message"
            rows={3}
            maxLength={1000}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? 'Cancelling…' : 'Cancel this event'}
          </Button>
        </form>
      ) : null}
      {!props.isGroupEvent && props.status === 'published' ? (
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold">Co-hosts</h3>
          {invitees.length === 0 ? (
            <p className="text-sm text-slate-600">
              Only committed attendees can be co-hosts.
            </p>
          ) : (
            <ul className="space-y-2">
              {invitees.map((attendee) => (
                <li
                  key={attendee.userId}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span>{attendee.displayName}</span>
                  <Button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      call(
                        `/api/events/${props.eventId}/cohosts`,
                        'POST',
                        { userId: attendee.userId },
                        'Co-host added.',
                      )
                    }
                  >
                    Make co-host
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {props.cohostIds.length > 0 ? (
            <ul className="space-y-2">
              {props.cohostIds.map((cohostId) => {
                const attendee = props.attendees.find(
                  (row) => row.userId === cohostId,
                );
                return (
                  <li
                    key={cohostId}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <span>
                      {attendee?.displayName ?? 'Co-host'}{' '}
                      <span className="text-slate-600">(co-host)</span>
                    </span>
                    <Button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        call(
                          `/api/events/${props.eventId}/cohosts/${cohostId}`,
                          'DELETE',
                          undefined,
                          'Co-host removed.',
                        )
                      }
                    >
                      Remove
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="text-sm text-slate-600">
            If you delete your account, a co-host you choose can take over —
            pick a successor under co-hosts once you have some.
          </p>
        </div>
      ) : null}
    </div>
  );
}
