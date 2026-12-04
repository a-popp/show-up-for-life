import { and, asc, eq, gt } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import { events, type EventRow } from '@/server/db/schema';

/**
 * Upcoming published events sponsored by a group. Group events are visible
 * to every member — host attribution is governance metadata and is never
 * hidden by blocks inside the governed space (the contract).
 */
export async function listGroupEvents(
  db: Database,
  groupId: string,
  _viewerId: string,
): Promise<EventRow[]> {
  return db
    .select()
    .from(events)
    .where(
      and(
        eq(events.sponsoringGroupId, groupId),
        eq(events.status, 'published'),
        gt(events.startAt, new Date()),
      ),
    )
    .orderBy(asc(events.startAt))
    .limit(50);
}
