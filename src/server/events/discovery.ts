import { and, eq, gt, inArray, or } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import {
  eventHosts,
  events,
  friendships,
  groupMemberships,
  type EventRow,
} from '@/server/db/schema';
import { getBlockedUserIds } from '@/server/relationships/enforcement';

/**
 * Event discovery (decision 6): public events are browsable by all
 * registered users — never anonymous internet exposure. Browse listings
 * silently exclude events whose governance the viewer is in a block with,
 * in either direction (rule 4 analog). Events remain visible when blocks
 * exist only between viewer and mere attendees.
 */

/** Resolve host/co-host ids for a batch of events in two queries. */
async function batchGovernance(
  db: Database,
  eventRows: EventRow[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const individualIds = eventRows
    .filter((row) => !row.sponsoringGroupId)
    .map((row) => row.id);
  const groupIds = [
    ...new Set(
      eventRows
        .map((row) => row.sponsoringGroupId)
        .filter((id): id is string => id !== null),
    ),
  ];

  if (individualIds.length > 0) {
    const rows = await db
      .select()
      .from(eventHosts)
      .where(inArray(eventHosts.eventId, individualIds));
    for (const row of rows) {
      const list = map.get(row.eventId) ?? [];
      list.push(row.userId);
      map.set(row.eventId, list);
    }
  }

  if (groupIds.length > 0) {
    const memberships = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          inArray(groupMemberships.groupId, groupIds),
          inArray(groupMemberships.role, ['owner', 'admin']),
        ),
      );
    const groupGovernance = new Map<string, string[]>();
    for (const row of memberships) {
      const list = groupGovernance.get(row.groupId) ?? [];
      list.push(row.userId);
      groupGovernance.set(row.groupId, list);
    }
    for (const event of eventRows) {
      if (event.sponsoringGroupId) {
        map.set(event.id, groupGovernance.get(event.sponsoringGroupId) ?? []);
      }
    }
  }
  return map;
}

function withoutGovernanceBlocks(
  eventRows: EventRow[],
  governance: Map<string, string[]>,
  blockedIds: Set<string>,
  viewerId: string,
): EventRow[] {
  return eventRows.filter((event) => {
    const ids = governance.get(event.id) ?? [];
    if (ids.includes(viewerId)) {
      return true;
    }
    return !ids.some((id) => blockedIds.has(id));
  });
}

/** Public events visible to this viewer, soonest first. */
export async function browsePublicEvents(
  db: Database,
  viewerId: string,
  limit = 50,
): Promise<EventRow[]> {
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.status, 'published'),
        gt(events.startAt, new Date()),
        or(
          eq(events.visibilityLevel, 'public'),
          eq(events.visibilityLevel, 'group_public'),
        ),
      ),
    )
    .orderBy(events.startAt)
    .limit(limit * 2);
  const governance = await batchGovernance(db, rows);
  const blocked = await getBlockedUserIds(db, viewerId);
  return withoutGovernanceBlocks(rows, governance, blocked, viewerId).slice(
    0,
    limit,
  );
}

/**
 * Events visible because the viewer is a friend of a host (friends /
 * friends_plus levels), soonest first.
 */
export async function browseFriendVisibleEvents(
  db: Database,
  viewerId: string,
  limit = 50,
): Promise<EventRow[]> {
  const friendRows = await db
    .select()
    .from(friendships)
    .where(
      or(eq(friendships.userAId, viewerId), eq(friendships.userBId, viewerId)),
    );
  const friendIds = friendRows.map((row) =>
    row.userAId === viewerId ? row.userBId : row.userAId,
  );
  if (friendIds.length === 0) {
    return [];
  }
  const hostRows = await db
    .select()
    .from(eventHosts)
    .where(inArray(eventHosts.userId, friendIds));
  const eventIds = [...new Set(hostRows.map((row) => row.eventId))];
  if (eventIds.length === 0) {
    return [];
  }
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.status, 'published'),
        gt(events.startAt, new Date()),
        inArray(events.id, eventIds),
        or(
          eq(events.visibilityLevel, 'friends'),
          eq(events.visibilityLevel, 'friends_plus'),
        ),
      ),
    )
    .orderBy(events.startAt)
    .limit(limit * 2);
  const governance = await batchGovernance(db, rows);
  const blocked = await getBlockedUserIds(db, viewerId);
  return withoutGovernanceBlocks(rows, governance, blocked, viewerId).slice(
    0,
    limit,
  );
}
