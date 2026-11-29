'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type MemberOption = { userId: string; displayName: string };
type Successor = { userId: string; displayName: string } | null;

export function OwnershipPanel({
  groupId,
  admins,
  members,
  successor,
}: {
  groupId: string;
  admins: MemberOption[];
  members: MemberOption[];
  successor: Successor;
}) {
  const router = useRouter();
  const baseId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmTransfer, setConfirmTransfer] = useState<string | null>(null);

  async function post(url: string, body?: unknown, okMessage?: string) {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? 'That did not work. Please try again.');
        setPending(false);
        return;
      }
      if (okMessage) {
        setSuccess(okMessage);
      }
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function clearSuccessor() {
    setPending(true);
    setError(null);
    try {
      await fetch(`/api/groups/${groupId}/successor`, { method: 'DELETE' });
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Ownership</h2>
      <FormMessage error={error} success={success} />

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-slate-900">
          What happens if you delete your account?
        </h3>
        <p className="text-sm text-slate-700">
          By default, this group will be archived. You can instead choose one of
          your admins to take over as owner. The choice is optional and can be
          changed at any time; if they stop being an admin, the choice is
          cleared and the group goes back to being archived by default.
        </p>
        {successor ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              <span className="font-medium">{successor.displayName}</span> will
              take over if you delete your account.
            </p>
            <Button
              variant="secondary"
              onClick={clearSuccessor}
              disabled={pending}
              className="min-h-11"
            >
              Clear choice
            </Button>
          </div>
        ) : admins.length === 0 ? (
          <p className="text-sm text-slate-600">
            There are no admins to choose yet. Make someone an admin first if
            you want a successor.
          </p>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const value = String(
                new FormData(event.currentTarget).get('successor') ?? '',
              );
              if (value) {
                void post(
                  `/api/groups/${groupId}/successor`,
                  { successorAdminId: value },
                  'Your successor choice has been saved.',
                );
              }
            }}
          >
            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-successor`}
                className="block text-sm font-medium text-slate-900"
              >
                Choose a successor
              </label>
              <select
                id={`${baseId}-successor`}
                name="successor"
                required
                className="block min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <option value="">Choose an admin</option>
                {admins.map((admin) => (
                  <option key={admin.userId} value={admin.userId}>
                    {admin.displayName}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={pending} className="min-h-11">
              Save successor
            </Button>
          </form>
        )}
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-medium text-slate-900">
          Transfer ownership
        </h3>
        <p className="text-sm text-slate-700">
          Hand the group to another member. You become an admin. Owners cannot
          leave without transferring or archiving first.
        </p>
        {members.length === 0 ? (
          <p className="text-sm text-slate-600">
            There are no other members to transfer to yet.
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-transfer`}
                className="block text-sm font-medium text-slate-900"
              >
                New owner
              </label>
              <select
                id={`${baseId}-transfer`}
                value={confirmTransfer ?? ''}
                onChange={(event) =>
                  setConfirmTransfer(event.target.value || null)
                }
                className="block min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <option value="">Choose a member</option>
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="secondary"
              disabled={pending || !confirmTransfer}
              onClick={() => {
                if (confirmTransfer) {
                  void post(
                    `/api/groups/${groupId}/transfer`,
                    { newOwnerId: confirmTransfer },
                    'Ownership has been transferred. You are now an admin.',
                  );
                  setConfirmTransfer(null);
                }
              }}
              className="min-h-11"
            >
              Transfer ownership
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-medium text-slate-900">
          Archive the group
        </h3>
        <p className="text-sm text-slate-700">
          Archiving freezes the group: no new members, no invitations, hidden
          from search. Members can still see that it existed and that it is
          archived.
        </p>
        {confirmArchive ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium">Are you sure?</p>
            <Button
              onClick={() => {
                void post(`/api/groups/${groupId}/archive`);
                setConfirmArchive(false);
              }}
              disabled={pending}
              className="min-h-11"
            >
              Yes, archive it
            </Button>
            <Button
              variant="secondary"
              onClick={() => setConfirmArchive(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={() => setConfirmArchive(true)}
            className="min-h-11"
          >
            Archive this group
          </Button>
        )}
      </div>
    </div>
  );
}
