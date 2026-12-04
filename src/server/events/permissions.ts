import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import {
  eventHosts,
  groupMemberships,
  type EventHostRole,
  type EventRow,
  type EventVisibilityLevel,
  type StrangerJoinPolicy,
} from '@/server/db/schema';

/**
 * Pure permission evaluation for events (docs/product/event-permissions.md).
 * Every access decision is a function of the event's visibility level plus
 * pre-fetched viewer facts — never stored flags. These functions are pure
 * so the truth-table matrix can be unit-tested without a database.
 */

export interface ViewerFacts {
  /** Host or co-host of the event (individual table or derived group roles). */
  isHostOrCohost: boolean;
  /** Member (any role) of the sponsoring group. */
  isGroupMember: boolean;
  /** Owner/admin of the sponsoring group. */
  isGroupGovernance: boolean;
  /** Mutual friend of any host/co-host. */
  isFriendOfHost: boolean;
  /** Holds an active (unrevoked) invitation. */
  isInvited: boolean;
  /** Has an active committed yes (not withdrawn). */
  isCommitted: boolean;
}

export const NO_FACTS: ViewerFacts = {
  isHostOrCohost: false,
  isGroupMember: false,
  isGroupGovernance: false,
  isFriendOfHost: false,
  isInvited: false,
  isCommitted: false,
};

interface PermissionEventShape {
  visibilityLevel: EventVisibilityLevel;
  strangerJoinPolicy: StrangerJoinPolicy | null;
  sponsoringGroupId: string | null;
}

export function isGroupSponsored(event: PermissionEventShape): boolean {
  return event.sponsoringGroupId !== null;
}

export function isPublicLevel(level: EventVisibilityLevel): boolean {
  return level === 'public' || level === 'group_public';
}

export function isPlusLevel(level: EventVisibilityLevel): boolean {
  return (
    level === 'invite_plus' ||
    level === 'friends_plus' ||
    level === 'public' ||
    level === 'group_plus' ||
    level === 'group_public'
  );
}

/** Whether the viewer may see the event at all. */
export function canSeeEvent(
  event: PermissionEventShape,
  facts: ViewerFacts,
): boolean {
  if (facts.isHostOrCohost || facts.isGroupGovernance) {
    return true;
  }
  if (isPublicLevel(event.visibilityLevel)) {
    return true;
  }
  if (facts.isInvited || facts.isCommitted) {
    return true;
  }
  if (isGroupSponsored(event)) {
    return facts.isGroupMember;
  }
  if (
    event.visibilityLevel === 'friends' ||
    event.visibilityLevel === 'friends_plus'
  ) {
    return facts.isFriendOfHost;
  }
  // invite / invite_plus
  return false;
}

/**
 * Whether the viewer is a stranger — someone who can only see the event
 * because it is public, with no relationship or invitation connection.
 */
export function isStranger(
  event: PermissionEventShape,
  facts: ViewerFacts,
): boolean {
  if (!isPublicLevel(event.visibilityLevel)) {
    return false;
  }
  if (facts.isHostOrCohost || facts.isGroupGovernance) {
    return false;
  }
  if (facts.isInvited || facts.isCommitted) {
    return false;
  }
  if (isGroupSponsored(event)) {
    return !facts.isGroupMember;
  }
  return !facts.isFriendOfHost;
}

/**
 * Whether the viewer may set their own response to yes, ignoring capacity,
 * cutoff, and late-join gates (those are enforced in the service layer).
 * Hosts never RSVP — they auto-attend.
 */
export function canSelfCommit(
  event: PermissionEventShape,
  facts: ViewerFacts,
): boolean {
  if (facts.isHostOrCohost || facts.isGroupGovernance) {
    return false;
  }
  if (!canSeeEvent(event, facts)) {
    return false;
  }
  if (facts.isInvited || facts.isCommitted) {
    return true;
  }
  if (isGroupSponsored(event)) {
    if (facts.isGroupMember) {
      return true;
    }
    // group_public strangers depend on the join policy.
    return (
      event.visibilityLevel === 'group_public' &&
      event.strangerJoinPolicy === 'direct_rsvp'
    );
  }
  if (
    event.visibilityLevel === 'friends' ||
    event.visibilityLevel === 'friends_plus' ||
    event.visibilityLevel === 'public'
  ) {
    if (facts.isFriendOfHost) {
      return true;
    }
  }
  if (event.visibilityLevel === 'public') {
    return event.strangerJoinPolicy === 'direct_rsvp';
  }
  return false;
}

/**
 * Whether the viewer may invite others. In plus variants and public events,
 * invitation power belongs to anyone inside the event — hosts, invitees,
 * the eligible relationship population, and committed attendees (including
 * strangers who joined: once you are in, you are in). A mere public browser
 * who has not joined cannot invite. In non-plus variants, governance only.
 */
export function canInviteOthers(
  event: PermissionEventShape,
  facts: ViewerFacts,
): boolean {
  if (facts.isHostOrCohost || facts.isGroupGovernance) {
    return true;
  }
  if (!isPlusLevel(event.visibilityLevel)) {
    return false;
  }
  if (!canSeeEvent(event, facts)) {
    return false;
  }
  if (facts.isInvited || facts.isCommitted) {
    return true;
  }
  if (isGroupSponsored(event)) {
    return facts.isGroupMember;
  }
  if (
    event.visibilityLevel === 'friends_plus' ||
    event.visibilityLevel === 'public'
  ) {
    return facts.isFriendOfHost;
  }
  return false;
}

/** Whether a stranger must request approval rather than join directly. */
export function needsApproval(
  event: PermissionEventShape,
  facts: ViewerFacts,
): boolean {
  return isStranger(event, facts) && event.strangerJoinPolicy === 'approval';
}

/** Resolved event governance: who is host, who is co-host. */
export interface EventGovernance {
  hostId: string | null;
  cohostIds: string[];
  allIds: string[];
}

/**
 * The single resolution point for event governance. Individual events read
 * their host rows; group-sponsored events derive live from group roles
 * (owner = host, admins = co-hosts) so role changes apply immediately.
 */
export async function resolveEventGovernance(
  db: Database,
  event: EventRow,
): Promise<EventGovernance> {
  if (event.sponsoringGroupId) {
    const rows = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, event.sponsoringGroupId),
          inArray(groupMemberships.role, ['owner', 'admin']),
        ),
      );
    const owner = rows.find((row) => row.role === 'owner');
    const cohostIds = rows
      .filter((row) => row.role === 'admin')
      .map((row) => row.userId);
    const allIds = rows.map((row) => row.userId);
    return { hostId: owner?.userId ?? null, cohostIds, allIds };
  }
  const rows = await db
    .select()
    .from(eventHosts)
    .where(eq(eventHosts.eventId, event.id));
  const host = rows.find(
    (row) => row.role === ('host' satisfies EventHostRole),
  );
  const cohostIds = rows
    .filter((row) => row.role === 'cohost')
    .map((row) => row.userId);
  return {
    hostId: host?.userId ?? null,
    cohostIds,
    allIds: rows.map((row) => row.userId),
  };
}
