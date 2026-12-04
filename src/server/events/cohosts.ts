import { and, eq } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import { eventHosts, events, type EventRow } from '@/server/db/schema';
import { EventError } from '@/server/events/errors';
import { assertEventHost } from '@/server/events/events';
import { writeNotification } from '@/server/events/notifications';

/**
 * Co-host management for individual events (decisions 2, 17). Direct
 * designation — no acceptance flow, consistent with group admin promotion.
 * Successor designation mirrors group semantics exactly: optional, one
 * designee, auto-clears when the designee stops being a co-host.
 */

export async function designateCohost(
  db: Database,
  event: EventRow,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  await assertEventHost(db, event, actorId);
  if (event.sponsoringGroupId) {
    throw new EventError(
      'invalid',
      'Group event hosting follows group roles — make them a group admin instead.',
    );
  }
  const existing = await db
    .select()
    .from(eventHosts)
    .where(
      and(
        eq(eventHosts.eventId, event.id),
        eq(eventHosts.userId, targetUserId),
      ),
    )
    .limit(1);
  if (existing[0]) {
    return;
  }
  await db.insert(eventHosts).values({
    eventId: event.id,
    userId: targetUserId,
    role: 'cohost',
    designatedBy: actorId,
  });
  await writeAuditEvent(db, {
    userId: actorId,
    eventType: 'event.cohost_designated',
    metadata: { eventId: event.id, cohostId: targetUserId },
  });
  await writeNotification(db, {
    userId: targetUserId,
    type: 'event.cohost_designated',
    payload: { eventId: event.id, title: event.title },
  });
}

/** Host removes a co-host. Successor designations to them auto-clear. */
export async function removeCohost(
  db: Database,
  event: EventRow,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  await assertEventHost(db, event, actorId);
  const rows = await db
    .select()
    .from(eventHosts)
    .where(
      and(
        eq(eventHosts.eventId, event.id),
        eq(eventHosts.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!rows[0] || rows[0].role !== 'cohost') {
    throw new EventError('not_found', 'That person is not a co-host.');
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(eventHosts)
      .where(
        and(
          eq(eventHosts.eventId, event.id),
          eq(eventHosts.userId, targetUserId),
        ),
      );
    if (event.successorCohostId === targetUserId) {
      await tx
        .update(events)
        .set({ successorCohostId: null, updatedAt: new Date() })
        .where(eq(events.id, event.id));
      await writeAuditEvent(tx as never as Database, {
        userId: actorId,
        eventType: 'event.successor_cleared',
        metadata: { eventId: event.id, reason: 'cohost_removed' },
      });
    }
    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.cohost_removed',
      metadata: { eventId: event.id, cohostId: targetUserId },
    });
  });
}

/** Co-host steps down. Successor designations to them auto-clear. */
export async function stepDownAsCohost(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(eventHosts)
    .where(and(eq(eventHosts.eventId, event.id), eq(eventHosts.userId, userId)))
    .limit(1);
  if (!rows[0]) {
    throw new EventError('not_found', 'You are not a co-host of this event.');
  }
  if (rows[0].role === 'host') {
    throw new EventError(
      'invalid',
      'The host cannot step down — cancel the event or designate a successor first.',
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(eventHosts)
      .where(
        and(eq(eventHosts.eventId, event.id), eq(eventHosts.userId, userId)),
      );
    if (event.successorCohostId === userId) {
      await tx
        .update(events)
        .set({ successorCohostId: null, updatedAt: new Date() })
        .where(eq(events.id, event.id));
      await writeAuditEvent(tx as never as Database, {
        userId,
        eventType: 'event.successor_cleared',
        metadata: { eventId: event.id, reason: 'stepped_down' },
      });
    }
    await writeAuditEvent(tx as never as Database, {
      userId,
      eventType: 'event.cohost_stepped_down',
      metadata: { eventId: event.id },
    });
  });
}

/** Designate (or clear) the successor co-host — mirrors group succession. */
export async function designateSuccessor(
  db: Database,
  event: EventRow,
  actorId: string,
  cohostId: string | null,
): Promise<void> {
  await assertEventHost(db, event, actorId);
  if (event.sponsoringGroupId) {
    throw new EventError(
      'invalid',
      'Group events follow group ownership succession, not per-event designation.',
    );
  }
  if (cohostId !== null) {
    const rows = await db
      .select()
      .from(eventHosts)
      .where(
        and(eq(eventHosts.eventId, event.id), eq(eventHosts.userId, cohostId)),
      )
      .limit(1);
    if (!rows[0] || rows[0].role !== 'cohost') {
      throw new EventError(
        'invalid',
        'The successor must be a co-host of this event.',
      );
    }
  }
  await db
    .update(events)
    .set({ successorCohostId: cohostId, updatedAt: new Date() })
    .where(eq(events.id, event.id));
  await writeAuditEvent(db, {
    userId: actorId,
    eventType: cohostId
      ? 'event.successor_designated'
      : 'event.successor_cleared',
    metadata: { eventId: event.id, cohostId },
  });
}
