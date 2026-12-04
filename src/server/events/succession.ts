import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  eventHosts,
  eventInvitations,
  eventRsvps,
  events,
} from '@/server/db/schema';
import { writeNotifications } from '@/server/events/notifications';

/**
 * Host account-deletion succession (decision 17) — mirrors group owner
 * succession exactly. For each individual event the user hosts: if a
 * designated successor is still a co-host, they inherit the host role;
 * otherwise the event is cancelled with a neutral notice that never
 * mentions the deletion. Group-sponsored events are unaffected (they
 * belong to the group; group succession applies).
 *
 * Runs inside the account-deletion transaction.
 */
export async function handleHostDeletion(
  db: Database,
  userId: string,
): Promise<void> {
  const hostRows = await db
    .select()
    .from(eventHosts)
    .where(and(eq(eventHosts.userId, userId), eq(eventHosts.role, 'host')));
  if (hostRows.length === 0) {
    return;
  }

  const eventIds = hostRows.map((row) => row.eventId);
  const eventRows = await db
    .select()
    .from(events)
    .where(inArray(events.id, eventIds));

  for (const event of eventRows) {
    if (event.status !== 'published' && event.status !== 'draft') {
      continue;
    }

    // A successor designation is valid only while the designee is a co-host.
    let successorIsValid = false;
    if (event.successorCohostId) {
      const successorRows = await db
        .select()
        .from(eventHosts)
        .where(
          and(
            eq(eventHosts.eventId, event.id),
            eq(eventHosts.userId, event.successorCohostId),
            eq(eventHosts.role, 'cohost'),
          ),
        )
        .limit(1);
      successorIsValid = successorRows.length > 0;
    }

    if (event.successorCohostId && successorIsValid) {
      const successorId = event.successorCohostId;
      // Departing host's row is replaced; successor promoted to host.
      await db
        .delete(eventHosts)
        .where(
          and(eq(eventHosts.eventId, event.id), eq(eventHosts.userId, userId)),
        );
      await db
        .update(eventHosts)
        .set({ role: 'host' })
        .where(
          and(
            eq(eventHosts.eventId, event.id),
            eq(eventHosts.userId, successorId),
          ),
        );
      await db
        .update(events)
        .set({ successorCohostId: null, updatedAt: new Date() })
        .where(eq(events.id, event.id));
      await writeAuditEvent(db, {
        userId: null,
        eventType: 'event.host_succeeded',
        metadata: { eventId: event.id, newHostId: successorId },
      });
      await writeNotifications(db, [successorId], {
        type: 'event.host_succeeded',
        payload: { eventId: event.id, title: event.title },
      });
    } else {
      // No valid successor — the event is cancelled. The notice is neutral
      // and never mentions the account deletion.
      await db
        .update(events)
        .set({
          status: 'cancelled',
          cancelledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(events.id, event.id));
      await writeAuditEvent(db, {
        userId: null,
        eventType: 'event.cancelled',
        metadata: { eventId: event.id, reason: 'host_unavailable' },
      });

      const invitees = await db
        .select({ inviteeId: eventInvitations.inviteeId })
        .from(eventInvitations)
        .where(
          and(
            eq(eventInvitations.eventId, event.id),
            isNull(eventInvitations.revokedAt),
          ),
        );
      const responders = await db
        .select({ userId: eventRsvps.userId })
        .from(eventRsvps)
        .where(eq(eventRsvps.eventId, event.id));
      const cohosts = await db
        .select({ userId: eventHosts.userId })
        .from(eventHosts)
        .where(
          and(eq(eventHosts.eventId, event.id), ne(eventHosts.userId, userId)),
        );
      const recipients = new Set([
        ...invitees.map((row) => row.inviteeId),
        ...responders.map((row) => row.userId),
        ...cohosts.map((row) => row.userId),
      ]);
      recipients.delete(userId);
      await writeNotifications(db, recipients, {
        type: 'event.cancelled',
        payload: { eventId: event.id, title: event.title, message: null },
      });
    }
  }
}
