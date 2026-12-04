import { and, eq, isNull, or } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import {
  eventRsvps,
  events,
  eventWaitlist,
  type EventRow,
} from '@/server/db/schema';
import { ASSUMED_DURATION_HOURS } from '@/server/validation/events';

/**
 * Commitment-conflict detection (decision 21). Overlap information is
 * strictly private to the user it belongs to — it must never be exposed
 * through any host-visible surface, API response for other users, or count.
 * Overlapping commitments are always allowed; these helpers exist only to
 * inform the forgetful double-booker at commitment time.
 *
 * Overlap math: strict interval overlap. Events without an end time are
 * treated as start + ASSUMED_DURATION_HOURS — an internal heuristic, never
 * displayed as fact.
 */

function effectiveEnd(event: { startAt: Date; endAt: Date | null }): Date {
  if (event.endAt) {
    return event.endAt;
  }
  return new Date(
    event.startAt.getTime() + ASSUMED_DURATION_HOURS * 60 * 60 * 1000,
  );
}

export function intervalsOverlap(
  a: { startAt: Date; endAt: Date | null },
  b: { startAt: Date; endAt: Date | null },
): boolean {
  const aStart = a.startAt.getTime();
  const aEnd = effectiveEnd(a).getTime();
  const bStart = b.startAt.getTime();
  const bEnd = effectiveEnd(b).getTime();
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Events the user is committed to (active yes) or actively waitlisted on
 * that overlap the given event. Used at yes-time, waitlist-join, and for
 * the neutral overlap note in promotion notifications.
 */
export async function findCommitmentOverlaps(
  db: Database,
  userId: string,
  candidate: EventRow,
): Promise<EventRow[]> {
  // Committed yeses on other published events.
  const yesRows = await db
    .select({ eventId: eventRsvps.eventId })
    .from(eventRsvps)
    .where(
      and(
        eq(eventRsvps.userId, userId),
        eq(eventRsvps.response, 'yes'),
        isNull(eventRsvps.withdrawnAt),
      ),
    );
  // Active waitlist positions on other events.
  const waitRows = await db
    .select({ eventId: eventWaitlist.eventId })
    .from(eventWaitlist)
    .where(
      and(
        eq(eventWaitlist.userId, userId),
        eq(eventWaitlist.status, 'waiting'),
      ),
    );

  const eventIds = [
    ...new Set([...yesRows, ...waitRows].map((row) => row.eventId)),
  ].filter((id) => id !== candidate.id);
  if (eventIds.length === 0) {
    return [];
  }

  // Exact overlap check in memory — the candidate-id list is already the
  // tight constraint, and the end-time heuristic is not expressible in SQL.
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.status, 'published'),
        or(...eventIds.map((id) => eq(events.id, id))),
      ),
    );

  return rows.filter((row) => intervalsOverlap(row, candidate));
}
