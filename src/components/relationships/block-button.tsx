'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type GovernanceConflict = {
  groupId: string;
  groupName: string;
  blockerRole: string;
  targetRole: string;
};

/**
 * Block action with the governance-conflict warning (decision: governance
 * conflicts only). The warning uses only information the blocker already
 * has — their own shared groups and roles — so it reveals nothing.
 */
export function BlockButton({
  userId,
  displayName,
}: {
  userId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [conflicts, setConflicts] = useState<GovernanceConflict[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && confirmRef.current) {
      confirmRef.current.focus();
    }
  }, [open]);

  async function openDialog() {
    setError(null);
    setPending(true);
    try {
      const response = await fetch('/api/blocks/preview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (response.ok) {
        const body = (await response.json()) as {
          conflicts: GovernanceConflict[];
        };
        setConflicts(body.conflicts);
      }
      setOpen(true);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function confirmBlock() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/blocks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? 'That person could not be blocked.');
        setPending(false);
        return;
      }
      setOpen(false);
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <Button
        variant="secondary"
        onClick={openDialog}
        disabled={pending}
        className="min-h-11"
      >
        Block
      </Button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="block-dialog-title"
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-xl"
          >
            <h2 id="block-dialog-title" className="text-lg font-semibold">
              Block {displayName}?
            </h2>
            <p className="text-sm text-slate-700">
              Blocking is private — they are never told. You will stop appearing
              to each other in most places, and neither of you can send friend
              requests, use friend codes, or invite the other to groups. Any
              friendship between you ends.
            </p>
            {conflicts.length > 0 ? (
              <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-medium">
                  You share group responsibilities with {displayName}:
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  {conflicts.map((conflict) => (
                    <li key={conflict.groupId}>
                      {conflict.groupName} — you are {conflict.blockerRole},
                      they are {conflict.targetRole}
                    </li>
                  ))}
                </ul>
                <p>
                  They will remain in these groups. Inside a group, owners and
                  admins can always see members and what moderators do — that
                  does not change. You may want to adjust roles first: removing
                  them or changing their role after blocking may suggest to them
                  that you blocked them.
                </p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button
                ref={confirmRef}
                onClick={confirmBlock}
                disabled={pending}
                className="min-h-11"
              >
                {pending ? 'Blocking…' : 'Block them'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setOpen(false)}
                disabled={pending}
                className="min-h-11"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
