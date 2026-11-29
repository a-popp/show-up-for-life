'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';
import { BlockButton } from '@/components/relationships/block-button';

type MemberRow = {
  userId: string;
  displayName: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
};

export function MemberList({
  groupId,
  viewerId,
  viewerRole,
  members,
  memberCount,
  groupActive,
}: {
  groupId: string;
  viewerId: string;
  viewerRole: 'owner' | 'admin' | 'member';
  members: MemberRow[];
  memberCount: number;
  groupActive: boolean;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function post(url: string, body?: unknown) {
    setError(null);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        setError(data.message ?? 'That did not work. Please try again.');
        setPendingId(null);
        return;
      }
      setPendingId(null);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPendingId(null);
    }
  }

  function canRemove(target: MemberRow): boolean {
    if (!groupActive || target.role === 'owner') {
      return false;
    }
    if (viewerRole === 'owner') {
      return target.userId !== viewerId;
    }
    if (viewerRole === 'admin') {
      return target.role === 'member';
    }
    return false;
  }

  function canChangeRole(target: MemberRow): boolean {
    return groupActive && viewerRole === 'owner' && target.role !== 'owner';
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Members ({memberCount})</h2>
      {members.length < memberCount ? (
        <p className="text-sm text-slate-600">
          Some members are not shown. People who have blocked each other do not
          appear to one another here, though owners and admins always see every
          member.
        </p>
      ) : null}
      <FormMessage error={error} />
      <ul className="divide-y divide-slate-200">
        {members.map((member) => (
          <li
            key={member.userId}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p className="font-medium">
                {member.displayName}
                {member.userId === viewerId ? ' (you)' : ''}
              </p>
              <p className="text-sm text-slate-600">
                {member.role === 'owner'
                  ? 'Owner'
                  : member.role === 'admin'
                    ? 'Admin'
                    : 'Member'}
              </p>
            </div>
            {member.userId !== viewerId ? (
              <span className="flex flex-wrap items-center gap-2">
                {canChangeRole(member) ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setPendingId(member.userId);
                      void post(
                        `/api/groups/${groupId}/members/${member.userId}/role`,
                        { role: member.role === 'admin' ? 'member' : 'admin' },
                      );
                    }}
                    disabled={pendingId === member.userId}
                    className="min-h-11"
                  >
                    {member.role === 'admin' ? 'Make member' : 'Make admin'}
                  </Button>
                ) : null}
                {canRemove(member) ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setPendingId(member.userId);
                      void post(
                        `/api/groups/${groupId}/members/${member.userId}/remove`,
                      );
                    }}
                    disabled={pendingId === member.userId}
                    className="min-h-11"
                  >
                    Remove
                  </Button>
                ) : null}
                <BlockButton
                  userId={member.userId}
                  displayName={member.displayName}
                />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
