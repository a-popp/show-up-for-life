'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { Button } from '@/components/ui/button';

interface InvitePanelProps {
  eventId: string;
  friends: { userId: string; displayName: string }[];
  groups: { groupId: string; name: string }[];
}

/** Invite friends or whole groups. Inviter attribution is visible to attendees. */
export function InvitePanel(props: InvitePanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set());

  function toggle(
    set_: Set<string>,
    id: string,
    apply: (next: Set<string>) => void,
  ) {
    const next = new Set(set_);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    apply(next);
  }

  async function send() {
    setError(null);
    setSuccess(null);
    setPending(true);
    try {
      const response = await fetch(`/api/events/${props.eventId}/invitations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          userIds: [...selectedUsers],
          groupIds: [...selectedGroups],
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        invited?: number;
      };
      if (!response.ok) {
        setError(data.message ?? 'The invitations could not be sent.');
        setPending(false);
        return;
      }
      setSuccess(
        data.invited && data.invited > 0
          ? `Invited ${data.invited} ${data.invited === 1 ? 'person' : 'people'}.`
          : 'No new invitations — everyone selected was already invited.',
      );
      setSelectedUsers(new Set());
      setSelectedGroups(new Set());
      setPending(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  const hasSelection = selectedUsers.size > 0 || selectedGroups.size > 0;

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Invite people</h2>
      <p className="text-sm text-slate-700">
        Invitations are how guests join. Attendees can always see who invited
        whom.
      </p>
      <FormMessage error={error} success={success} />
      {props.friends.length === 0 && props.groups.length === 0 ? (
        <p className="text-sm text-slate-600">
          You have no friends or groups to invite yet.
        </p>
      ) : null}
      {props.friends.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Friends</legend>
          <ul className="grid gap-1 sm:grid-cols-2">
            {props.friends.map((friend) => (
              <li key={friend.userId}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={selectedUsers.has(friend.userId)}
                    onChange={() =>
                      toggle(selectedUsers, friend.userId, setSelectedUsers)
                    }
                  />
                  {friend.displayName}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      {props.groups.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Your groups</legend>
          <ul className="grid gap-1 sm:grid-cols-2">
            {props.groups.map((group) => (
              <li key={group.groupId}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={selectedGroups.has(group.groupId)}
                    onChange={() =>
                      toggle(selectedGroups, group.groupId, setSelectedGroups)
                    }
                  />
                  {group.name}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      <Button
        type="button"
        disabled={pending || !hasSelection}
        className="min-h-11"
        onClick={send}
      >
        {pending ? 'Sending…' : 'Send invitations'}
      </Button>
    </div>
  );
}
