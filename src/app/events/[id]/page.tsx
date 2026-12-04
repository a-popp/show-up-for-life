import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { listFriends } from '@/server/relationships/friends';
import { listMyGroups } from '@/server/relationships/groups';
import { getEventDetail, listAttendees } from '@/server/events/queries';
import { listInvitations } from '@/server/events/invitations';
import { user } from '@/server/db/schema';
import { inArray } from 'drizzle-orm';
import { listPendingJoinRequests } from '@/server/events/join-requests';
import { HostPanel } from '@/components/events/host-panel';
import { InvitePanel } from '@/components/events/invite-panel';
import { JoinQueuePanel } from '@/components/events/join-queue-panel';
import { ResponsePanel } from '@/components/events/response-panel';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Event',
};

const visibilityLabels: Record<string, string> = {
  invite: 'Invitation only',
  invite_plus: 'Invitation with guests',
  friends: 'Friends',
  friends_plus: 'Friends and their guests',
  public: 'Public',
  group: 'Group event',
  group_plus: 'Group event with guests',
  group_public: 'Public group event',
};

function formatWhen(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

export default async function EventDetailPage({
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
  const detail = await getEventDetail(db, id, session.user.id);
  if (!detail) {
    notFound();
  }
  const {
    event,
    permissions,
    counts,
    viewerState,
    blockedAttendeeCount,
    governance,
  } = detail;

  const attendees = await listAttendees(
    db,
    event,
    session.user.id,
    permissions.isGovernance,
  );

  const now = new Date();
  const cutoffPassed = event.cutoffAt != null && event.cutoffAt < now;

  // Governance-only data: invitations, join queue.
  const [invitations, joinRequests] = permissions.isGovernance
    ? await Promise.all([
        listInvitations(db, event),
        listPendingJoinRequests(db, event),
      ])
    : [[], []];

  // Invitable people: the viewer's friends and groups (invitation power
  // applies to hosts and, in + variants, to attendees).
  const [friends, myGroups] = permissions.canInvite
    ? await Promise.all([
        listFriends(db, session.user.id),
        listMyGroups(db, session.user.id),
      ])
    : [[], []];

  const invitationUserIds = [
    ...new Set([
      ...invitations.flatMap((invitation) =>
        invitation.inviterId
          ? [invitation.inviteeId, invitation.inviterId]
          : [invitation.inviteeId],
      ),
      ...joinRequests.map((request) => request.userId),
    ]),
  ];
  const invitationUsers =
    invitationUserIds.length > 0
      ? await db
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(inArray(user.id, invitationUserIds))
      : [];
  const invitationNames = new Map(
    invitationUsers.map((row) => [row.id, row.name]),
  );

  return (
    <section aria-labelledby="event-heading" className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-slate-600">
          {visibilityLabels[event.visibilityLevel] ?? event.visibilityLevel}
          {event.status !== 'published' ? ` · ${event.status}` : ''}
        </p>
        <h1 id="event-heading" className="text-2xl font-bold">
          {event.title}
        </h1>
        <p className="text-slate-700">
          {formatWhen(event.startAt, event.timeZone)}
          {event.endAt
            ? ` – ${new Intl.DateTimeFormat(undefined, {
                timeStyle: 'short',
                timeZone: event.timeZone,
              }).format(event.endAt)}`
            : ''}
        </p>
        <p className="text-sm text-slate-600">
          {event.venueType === 'online'
            ? 'Online'
            : event.venueType === 'private_home'
              ? 'A private home'
              : event.venueType === 'public_venue'
                ? 'A public venue'
                : 'In person'}
          {event.venueDescription ? ` · ${event.venueDescription}` : ''}
        </p>
        {event.cutoffAt ? (
          <p className="text-sm text-slate-600">
            Commitment cutoff: {formatWhen(event.cutoffAt, event.timeZone)}
            {cutoffPassed ? ' (passed)' : ''}
            {event.acceptsLateJoiners ? ' · late joiners welcome' : ''}
          </p>
        ) : null}
      </div>

      {event.description ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <p className="whitespace-pre-wrap text-sm text-slate-800">
            {event.description}
          </p>
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Who is coming</h2>
        <p className="mt-1 text-sm text-slate-700">
          {counts.total} committed
          {counts.hostCount > 0
            ? `, including ${counts.hostCount} ${counts.hostCount === 1 ? 'host' : 'hosts'}`
            : ''}
          {event.capacity != null ? ` · capacity ${event.capacity}` : ''}
        </p>
        {blockedAttendeeCount > 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            {blockedAttendeeCount}{' '}
            {blockedAttendeeCount === 1
              ? 'person is attending who you would'
              : 'people are attending who you would'}{' '}
            rather not be around. Only you can see this note.
          </p>
        ) : null}
        {attendees.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm">
            {attendees.map((attendee) => (
              <li key={attendee.userId}>
                {attendee.displayName}
                {attendee.userId === governance.hostId ? (
                  <span className="text-slate-600"> (host)</span>
                ) : governance.cohostIds.includes(attendee.userId) ? (
                  <span className="text-slate-600"> (co-host)</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {event.status === 'published' ? (
        <ResponsePanel
          eventId={event.id}
          canSelfCommit={permissions.canSelfCommit}
          needsApproval={permissions.needsApproval}
          isStranger={permissions.isStranger}
          current={viewerState.response}
          withdrawn={viewerState.withdrawn}
          waitlisted={viewerState.waitlisted}
          joinRequestPending={viewerState.joinRequestPending}
          hasWaitlist={event.capacity != null && counts.total >= event.capacity}
          cutoffPassed={cutoffPassed}
          acceptsLateJoiners={event.acceptsLateJoiners}
        />
      ) : null}

      {permissions.canInvite && event.status === 'published' ? (
        <InvitePanel
          eventId={event.id}
          friends={friends.map((friend) => ({
            userId: friend.userId,
            displayName: friend.displayName ?? '',
          }))}
          groups={myGroups
            .filter((group) => group.status === 'active')
            .map((group) => ({ groupId: group.groupId, name: group.name }))}
        />
      ) : null}

      {permissions.isGovernance ? (
        <>
          <JoinQueuePanel
            eventId={event.id}
            requests={joinRequests.map((request) => ({
              id: request.id,
              userId: request.userId,
              displayName: invitationNames.get(request.userId) ?? 'Someone',
            }))}
          />
          <HostPanel
            eventId={event.id}
            status={event.status}
            isGroupEvent={event.sponsoringGroupId != null}
            attendees={attendees}
            cohostIds={governance.cohostIds}
            hostId={governance.hostId}
          />
          {invitations.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold">Pending invitations</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {invitations.map((invitation) => (
                  <li key={invitation.inviteeId}>
                    {invitationNames.get(invitation.inviteeId) ?? 'Someone'} —
                    invited by{' '}
                    {invitation.inviterId
                      ? (invitationNames.get(invitation.inviterId) ?? 'someone')
                      : 'the host'}
                    {invitation.response === 'yes'
                      ? ' · Yes'
                      : invitation.response === 'no'
                        ? ' · No'
                        : ' · no response yet'}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
