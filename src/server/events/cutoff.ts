import { and, eq, isNull } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  eventInvitations,
  eventRsvps,
  events,
  type EventRow,
} from '@/server/db/schema';
import { writeNotifications } from '@/server/events/notifications';

/**
 * Cutoff resolution (decision 20): at the commitment cutoff, every
 * invitation with no response converts to No — the host gets a firm count.
 * Waitlist entries do NOT expire at cutoff: they hold a pre-existing
 * commitment and persist until event start or withdrawal. Since undecideds
 * never held capacity, conversion opens no spots and promotes nobody.
 */
export async function resolveCutoff(
  db: Database,
  event: EventRow,
  version: number,
): Promise<{ converted: number }> {
  // Stale-version jobs no-op — a reschedule invalidated them.
  if (event.responseResetVersion !== version) {
    return { converted: 0 };
  }
  if (event.status !== 'published') {
    return { converted: 0 };
  }

  return db.transaction(async (tx) => {
    const invitees = await tx
      .select({ inviteeId: eventInvitations.inviteeId })
      .from(eventInvitations)
      .where(
        and(
          eq(eventInvitations.eventId, event.id),
          isNull(eventInvitations.revokedAt),
        ),
      );
    const responders = await tx
      .select({ userId: eventRsvps.userId })
      .from(eventRsvps)
      .where(eq(eventRsvps.eventId, event.id));
    const responded = new Set(responders.map((row) => row.userId));
    const undecided = invitees
      .map((row) => row.inviteeId)
      .filter((id) => !responded.has(id));

    const now = new Date();
    for (const userId of undecided) {
      await tx.insert(eventRsvps).values({
        eventId: event.id,
        userId,
        response: 'no',
        respondedAt: now,
        updatedAt: now,
      });
      await writeAuditEvent(tx as never as Database, {
        userId,
        eventType: 'event.rsvp_auto_declined',
        metadata: { eventId: event.id, version },
      });
    }
    return { converted: undecided.length };
  });
}

/** Reminder jobs: undecided invitees before the cutoff. */
export async function sendCutoffReminders(
  db: Database,
  event: EventRow,
  version: number,
): Promise<void> {
  if (event.responseResetVersion !== version || event.status !== 'published') {
    return;
  }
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
  const responded = new Set(responders.map((row) => row.userId));
  const undecided = invitees
    .map((row) => row.inviteeId)
    .filter((id) => !responded.has(id));
  await writeNotifications(db, undecided, {
    type: 'event.rsvp_reminder_cutoff',
    payload: {
      eventId: event.id,
      title: event.title,
      cutoffAt: event.cutoffAt.toISOString(),
      timeZone: event.timeZone,
    },
  });
}

/** Reminder jobs: committed attendees before the start. */
export async function sendStartReminders(
  db: Database,
  event: EventRow,
  version: number,
): Promise<void> {
  if (event.responseResetVersion !== version || event.status !== 'published') {
    return;
  }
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
  await writeNotifications(
    db,
    yesRows.map((row) => row.userId),
    {
      type: 'event.reminder_start',
      payload: {
        eventId: event.id,
        title: event.title,
        startAt: event.startAt.toISOString(),
        timeZone: event.timeZone,
        venueDescription: event.venueDescription,
      },
    },
  );
}

/** Completion marking after the event end (or start + 24h without one). */
export async function completeEvent(
  db: Database,
  event: EventRow,
): Promise<void> {
  if (event.status !== 'published') {
    return;
  }
  await db
    .update(events)
    .set({ status: 'completed', updatedAt: new Date() })
    .where(eq(events.id, event.id));
  await writeAuditEvent(db, {
    userId: null,
    eventType: 'event.completed',
    metadata: { eventId: event.id },
  });
}
