'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

type LinkRow = {
  id: string;
  code: string;
  expiresAt: string;
};

export function InviteLinksPanel({
  groupId,
  initialEnabled,
  initialMinRole,
  viewerRole,
  links,
}: {
  groupId: string;
  initialEnabled: boolean;
  initialMinRole: string;
  viewerRole: 'owner' | 'admin' | 'member';
  links: LinkRow[];
}) {
  const router = useRouter();
  const baseId = useId();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [minRole, setMinRole] = useState(initialMinRole);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const rank: Record<string, number> = { owner: 3, admin: 2, member: 1 };
  const canCreate = enabled && (rank[viewerRole] ?? 0) >= (rank[minRole] ?? 0);

  async function saveSettings(nextEnabled: boolean, nextMinRole: string) {
    setEnabled(nextEnabled);
    setMinRole(nextMinRole);
    setError(null);
    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          inviteLinksEnabled: nextEnabled,
          inviteLinkMinRole: nextMinRole,
        }),
      });
      if (!response.ok) {
        setError('The invite-link settings could not be saved.');
        return;
      }
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
    }
  }

  async function createLink() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/groups/${groupId}/invite-links`, {
        method: 'POST',
      });
      if (!response.ok) {
        const body = (await response.json()) as { message?: string };
        setError(body.message ?? 'A link could not be created.');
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

  async function revokeLink(id: string) {
    setPending(true);
    setError(null);
    try {
      await fetch(`/api/invite-links/${id}`, { method: 'DELETE' });
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  async function copyLink(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/join/${code}`,
      );
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('The link could not be copied.');
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Invite links</h2>
      <p className="text-sm text-slate-700">
        Invite links let people join without an individual invitation. Each link
        works for 72 hours and can be revoked at any time. They are off unless
        the owner turns them on.
      </p>
      <FormMessage error={error} />
      {viewerRole === 'owner' ? (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <input
              id={`${baseId}-enabled`}
              type="checkbox"
              checked={enabled}
              onChange={(event) => saveSettings(event.target.checked, minRole)}
              className="mt-1 h-5 w-5 rounded border-slate-300"
            />
            <label
              htmlFor={`${baseId}-enabled`}
              className="text-sm font-medium"
            >
              Allow invite links for this group
            </label>
          </div>
          {enabled ? (
            <div className="space-y-1">
              <label
                htmlFor={`${baseId}-minrole`}
                className="block text-sm font-medium text-slate-900"
              >
                Who can create invite links?
              </label>
              <select
                id={`${baseId}-minrole`}
                value={minRole}
                onChange={(event) => saveSettings(enabled, event.target.value)}
                className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <option value="owner">Owners only</option>
                <option value="admin">Owners and admins</option>
                <option value="member">Everyone in the group</option>
              </select>
            </div>
          ) : null}
        </div>
      ) : null}
      {enabled && canCreate ? (
        <Button
          variant="secondary"
          onClick={createLink}
          disabled={pending}
          className="min-h-11"
        >
          {pending ? 'Creating…' : 'Create an invite link'}
        </Button>
      ) : null}
      {links.length > 0 ? (
        <ul className="divide-y divide-slate-200">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2"
            >
              <div>
                <p className="font-mono text-sm">/join/{link.code}</p>
                <p className="text-sm text-slate-600">
                  Expires{' '}
                  {new Date(link.expiresAt).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
              <span className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => copyLink(link.id, link.code)}
                  className="min-h-11"
                >
                  {copiedId === link.id ? 'Copied' : 'Copy link'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => revokeLink(link.id)}
                  disabled={pending}
                  className="min-h-11"
                >
                  Revoke
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
