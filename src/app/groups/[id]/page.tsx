import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { listFriends } from '@/server/relationships/friends';
import {
  getGroupDetailForMember,
  getSuccessorDesignation,
  listActiveInviteLinks,
  listJoinRequestQueue,
  listPendingInvitationsForGroup,
} from '@/server/relationships/groups';
import { RelationshipError } from '@/server/relationships/errors';
import { listGroupEvents } from '@/server/events/group-events';
import { GroupEditForm } from '@/components/relationships/group-edit-form';
import { InviteFriendsPanel } from '@/components/relationships/invite-friends-panel';
import { InviteLinksPanel } from '@/components/relationships/invite-links-panel';
import { JoinQueuePanel } from '@/components/relationships/join-queue-panel';
import { LeaveGroupButton } from '@/components/relationships/leave-group-button';
import { MemberList } from '@/components/relationships/member-list';
import { OwnershipPanel } from '@/components/relationships/ownership-panel';
import { PendingInvitationsPanel } from '@/components/relationships/pending-invitations-panel';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Group',
};

const visibilityLabels: Record<string, string> = {
  invite_only: 'Invite only',
  private_searchable: 'Searchable, join by request',
  public: 'Public, join instantly',
};

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }
  const { id } = await params;
  const { db } = getDatabase();

  let detail;
  try {
    detail = await getGroupDetailForMember(db, session.user.id, id);
  } catch (error) {
    if (error instanceof RelationshipError) {
      notFound();
    }
    throw error;
  }

  const { group, viewerRole, members, memberCount } = detail;
  const isActive = group.status === 'active';
  const isManager = viewerRole !== 'member';
  const groupEvents = isActive
    ? await listGroupEvents(db, group.id, session.user.id)
    : [];
  const isOwner = viewerRole === 'owner';

  const [joinQueue, pendingInvitations, successor, friends] =
    isActive && isManager
      ? await Promise.all([
          listJoinRequestQueue(db, id),
          listPendingInvitationsForGroup(db, id),
          getSuccessorDesignation(db, id),
          listFriends(db, session.user.id),
        ])
      : [[], [], null, []];
  const inviteLinks = isActive ? await listActiveInviteLinks(db, id) : [];

  const memberIds = new Set(members.map((member) => member.userId));
  const invitableFriends = friends.filter(
    (friend) => !memberIds.has(friend.userId),
  );

  const admins = members
    .filter((member) => member.role === 'admin')
    .map((member) => ({
      userId: member.userId,
      displayName: member.displayName,
    }));
  const otherMembers = members
    .filter((member) => member.userId !== session.user.id)
    .map((member) => ({
      userId: member.userId,
      displayName: member.displayName,
    }));

  return (
    <section aria-labelledby="group-heading" className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm">
          <Link href="/groups" className="underline underline-offset-4">
            Back to groups
          </Link>
        </p>
        <h1 id="group-heading" className="text-2xl font-bold">
          {group.name}
          {!isActive ? (
            <span className="ml-3 rounded-sm bg-slate-200 px-2 py-1 text-sm font-medium text-slate-700">
              Archived
            </span>
          ) : null}
        </h1>
        <p className="text-sm text-slate-600">
          {visibilityLabels[group.visibility] ?? group.visibility} ·{' '}
          {memberCount} {memberCount === 1 ? 'member' : 'members'}
        </p>
        {group.description ? (
          <p className="text-slate-700">{group.description}</p>
        ) : null}
      </div>

      {!isActive ? (
        <p className="rounded-md border border-slate-300 bg-slate-100 p-4 text-sm text-slate-700">
          This group has been archived. It is frozen — no new members or
          invitations — but it remains visible here so its history is not
          silently erased.
        </p>
      ) : null}

      {isActive && isManager ? (
        <JoinQueuePanel
          queue={joinQueue.map((row) => ({
            id: row.id,
            userId: row.userId,
            displayName: row.displayName,
            createdAt: row.createdAt.toISOString(),
          }))}
        />
      ) : null}

      {isActive ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Group events</h2>
            {isManager ? (
              <Link
                href="/events/new"
                className="text-sm underline underline-offset-4"
              >
                Host an event
              </Link>
            ) : null}
          </div>
          {groupEvents.length === 0 ? (
            <p className="text-sm text-slate-700">
              No upcoming events for this group.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {groupEvents.map((event) => (
                <li key={event.id} className="py-3">
                  <Link
                    href={`/events/${event.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {event.title}
                  </Link>
                  <p className="text-sm text-slate-600">
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: event.timeZone,
                    }).format(event.startAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <MemberList
        groupId={id}
        viewerId={session.user.id}
        viewerRole={viewerRole}
        members={members.map((member) => ({
          userId: member.userId,
          displayName: member.displayName,
          role: member.role,
          joinedAt: member.joinedAt.toISOString(),
        }))}
        memberCount={memberCount}
        groupActive={isActive}
      />

      {isActive && isManager ? (
        <>
          <PendingInvitationsPanel
            invitations={pendingInvitations.map((row) => ({
              id: row.id,
              inviteeDisplayName: row.inviteeDisplayName,
              inviterDisplayName: row.inviterDisplayName,
              createdAt: row.createdAt.toISOString(),
            }))}
          />
          <InviteFriendsPanel
            groupId={id}
            friends={invitableFriends.map((friend) => ({
              userId: friend.userId,
              displayName: friend.displayName,
            }))}
          />
        </>
      ) : null}

      {isActive ? (
        <InviteLinksPanel
          groupId={id}
          initialEnabled={group.inviteLinksEnabled}
          initialMinRole={group.inviteLinkMinRole}
          viewerRole={viewerRole}
          links={inviteLinks.map((link) => ({
            id: link.id,
            code: link.code,
            expiresAt: link.expiresAt.toISOString(),
          }))}
        />
      ) : null}

      {isActive && isOwner ? (
        <>
          <GroupEditForm
            groupId={id}
            initialName={group.name}
            initialDescription={group.description}
            initialVisibility={group.visibility}
          />
          <OwnershipPanel
            groupId={id}
            admins={admins}
            members={otherMembers}
            successor={successor}
          />
        </>
      ) : null}

      {isActive ? <LeaveGroupButton groupId={id} isOwner={isOwner} /> : null}
    </section>
  );
}
