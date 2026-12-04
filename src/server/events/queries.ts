import { and, asc, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import {
  groupMemberships,
  eventHosts,
  eventInvitations,
  eventJoinRequests,
  eventRsvps,
  events,
  eventWaitlist,
  user,
  type EventRow,
} from '@/server/db/schema';
import {
  countBlockedAttendees,
  getBlockedUserIds,
} from '@/server/relationships/enforcement';
import {
  canInviteOthers,
  canSeeEvent,
  canSelfCommit,
  isStranger,
  needsApproval,
  resolveEventGovernance,
  type ViewerFacts,
} from '@/server/events/permissions';
import { gatherViewerFacts, getCommittedCount } from '@/server/events/events';

/**
 * Read-model assembly for pages and API responses. Every query path applies
 * the permission matrix and the block-enforcement semantics — visibility is
 * computed, never assumed.
 */

async function displayNames(
  db: Database,
  userIds: string[],
): Promise<Map<string, string>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, [...new Set(userIds)]));
  return new Map(rows.map((row) => [row.id, row.name]));
}

export interface EventDetailView {
  event: EventRow;
  facts: ViewerFacts;
  permissions: {
    canSee: boolean;
    canSelfCommit: boolean;
    canInvite: boolean;
    isStranger: boolean;
    needsApproval: boolean;
    isGovernance: boolean;
  };
  counts: { total: number; hostCount: number; guestCount: number };
  viewerState: {
    response: 'yes' | 'no' | null;
    withdrawn: boolean;
    waitlisted: boolean;
    joinRequestPending: boolean;
    invited: boolean;
  };
  /** Count-only block warning — never identity (the contract). */
  blockedAttendeeCount: number;
  governance: {
    hostId: string | null;
    cohostIds: string[];
    hostDisplayName: string;
    cohostDisplayNames: Map<string, string>;
  };
}

export async function getEventDetail(
  db: Database,
  eventId: string,
  viewerId: string,
): Promise<EventDetailView | null> {
  const rows = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  const event = rows[0];
  if (!event) {
    return null;
  }
  const facts = await gatherViewerFacts(db, event, viewerId);
  if (!canSeeEvent(event, facts)) {
    return null;
  }
  const governance = await resolveEventGovernance(db, event);
  const counts = await getCommittedCount(db, event);

  const rsvpRows = await db
    .select()
    .from(eventRsvps)
    .where(
      and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, viewerId)),
    )
    .limit(1);
  const rsvp = rsvpRows[0];

  const waitRows = await db
    .select()
    .from(eventWaitlist)
    .where(
      and(
        eq(eventWaitlist.eventId, event.id),
        eq(eventWaitlist.userId, viewerId),
        eq(eventWaitlist.status, 'waiting'),
      ),
    )
    .limit(1);

  const joinRows = await db
    .select()
    .from(eventJoinRequests)
    .where(
      and(
        eq(eventJoinRequests.eventId, event.id),
        eq(eventJoinRequests.userId, viewerId),
        eq(eventJoinRequests.status, 'pending'),
      ),
    )
    .limit(1);

  // Committed attendee ids for the count-only warning. The blocking user
  // sees a number, never who — the documented contract.
  const yesRows = await db
    .select({ userId: eventRsvps.userId })
    .from(eventRsvps)
    .where(
      and(
        eq(eventRsvps.eventId, event.id),
        eq(eventRsvps.response, 'yes'),
        isNull(eventRsvps.withdrawnAt),
      ),
    );
  const attendeeIds = yesRows.map((row) => row.userId);
  const blockedIds = await getBlockedUserIds(db, viewerId);
  const blockedAttendeeCount = countBlockedAttendees(attendeeIds, blockedIds);

  const names = await displayNames(
    db,
    governance.allIds.filter((id): id is string => id !== null),
  );

  return {
    event,
    facts,
    permissions: {
      canSee: true,
      canSelfCommit: canSelfCommit(event, facts),
      canInvite: canInviteOthers(event, facts),
      isStranger: isStranger(event, facts),
      needsApproval: needsApproval(event, facts),
      isGovernance: facts.isHostOrCohost || facts.isGroupGovernance,
    },
    counts,
    viewerState: {
      response: rsvp?.response ?? null,
      withdrawn: rsvp?.withdrawnAt != null,
      waitlisted: waitRows.length > 0,
      joinRequestPending: joinRows.length > 0,
      invited: facts.isInvited,
    },
    blockedAttendeeCount,
    governance: {
      hostId: governance.hostId,
      cohostIds: governance.cohostIds,
      hostDisplayName: governance.hostId
        ? (names.get(governance.hostId) ?? '')
        : '',
      cohostDisplayNames: new Map(
        governance.cohostIds.map((id) => [id, names.get(id) ?? '']),
      ),
    },
  };
}

export interface DashboardData {
  hosting: EventRow[];
  attending: Array<{ event: EventRow; waitlisted: boolean }>;
  invitations: EventRow[];
}

/** Events dashboard: hosting / attending-or-waitlisted / invited. */
export async function getDashboard(
  db: Database,
  userId: string,
): Promise<DashboardData> {
  const now = new Date();

  // Hosting: individual host rows plus group-governance events.
  const hostRows = await db
    .select()
    .from(eventHosts)
    .where(eq(eventHosts.userId, userId));
  const hostEventIds = hostRows.map((row) => row.eventId);

  const govMemberships = await db
    .select()
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.userId, userId),
        inArray(groupMemberships.role, ['owner', 'admin']),
      ),
    );
  const govGroupIds = govMemberships.map((row) => row.groupId);

  const hostingConditions = [];
  if (hostEventIds.length > 0) {
    hostingConditions.push(inArray(events.id, hostEventIds));
  }
  if (govGroupIds.length > 0) {
    hostingConditions.push(inArray(events.sponsoringGroupId, govGroupIds));
  }
  const hosting =
    hostingConditions.length > 0
      ? await db
          .select()
          .from(events)
          .where(
            and(
              gt(events.startAt, now),
              inArray(events.status, ['published', 'draft']),
              or(...hostingConditions),
            ),
          )
          .orderBy(asc(events.startAt))
      : [];

  // Attending: active yeses and waiting waitlist positions.
  const yesRows = await db
    .select()
    .from(eventRsvps)
    .where(
      and(
        eq(eventRsvps.userId, userId),
        eq(eventRsvps.response, 'yes'),
        isNull(eventRsvps.withdrawnAt),
      ),
    );
  const waitRows = await db
    .select()
    .from(eventWaitlist)
    .where(
      and(
        eq(eventWaitlist.userId, userId),
        eq(eventWaitlist.status, 'waiting'),
      ),
    );
  const attendingIds = yesRows.map((row) => row.eventId);
  const waitlistIds = waitRows.map((row) => row.eventId);
  const allAttendingIds = [...new Set([...attendingIds, ...waitlistIds])];
  const attendingEvents =
    allAttendingIds.length > 0
      ? await db
          .select()
          .from(events)
          .where(
            and(
              inArray(events.id, allAttendingIds),
              gt(events.startAt, now),
              eq(events.status, 'published'),
            ),
          )
          .orderBy(asc(events.startAt))
      : [];
  const waitlistSet = new Set(waitlistIds);

  // Invitations awaiting response.
  const invitationRows = await db
    .select()
    .from(eventInvitations)
    .where(
      and(
        eq(eventInvitations.inviteeId, userId),
        isNull(eventInvitations.revokedAt),
      ),
    );
  const respondedIds = new Set(
    (
      await db.select().from(eventRsvps).where(eq(eventRsvps.userId, userId))
    ).map((row) => row.eventId),
  );
  const pendingInvitationIds = invitationRows
    .map((row) => row.eventId)
    .filter((id) => !respondedIds.has(id));
  const invitationEvents =
    pendingInvitationIds.length > 0
      ? await db
          .select()
          .from(events)
          .where(
            and(
              inArray(events.id, pendingInvitationIds),
              gt(events.startAt, now),
              eq(events.status, 'published'),
            ),
          )
          .orderBy(asc(events.startAt))
      : [];

  return {
    hosting,
    attending: attendingEvents.map((event) => ({
      event,
      waitlisted: waitlistSet.has(event.id),
    })),
    invitations: invitationEvents,
  };
}

/** Attendee list for the detail page, applying peer-invisibility rules. */
export async function listAttendees(
  db: Database,
  event: EventRow,
  viewerId: string,
  viewerIsGovernance: boolean,
): Promise<{ userId: string; displayName: string }[]> {
  const yesRows = await db
    .select({ userId: eventRsvps.userId })
    .from(eventRsvps)
    .where(
      and(
        eq(eventRsvps.eventId, event.id),
        eq(eventRsvps.response, 'yes'),
        isNull(eventRsvps.withdrawnAt),
      ),
    );
  let attendeeIds = yesRows.map((row) => row.userId);

  if (!viewerIsGovernance) {
    // Peer invisibility: plain attendees never see blocked peers.
    const blocked = await getBlockedUserIds(db, viewerId);
    attendeeIds = attendeeIds.filter((id) => !blocked.has(id));
  }

  const names = await displayNames(db, attendeeIds);
  return attendeeIds.map((id) => ({
    userId: id,
    displayName: names.get(id) ?? '',
  }));
}
