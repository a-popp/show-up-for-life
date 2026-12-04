import { and, asc, eq } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import { eventRsvps, eventWaitlist, type EventRow } from '@/server/db/schema';
import {
  EventError,
  GENERIC_EVENT_UNAVAILABLE_MESSAGE,
} from '@/server/events/errors';
import {
  assertEventGovernance,
  gatherViewerFacts,
  getCommittedCount,
  hasGovernanceBlock,
} from '@/server/events/events';
import { canSeeEvent, canSelfCommit } from '@/server/events/permissions';
import { writeNotification } from '@/server/events/notifications';
import { findCommitmentOverlaps } from '@/server/events/conflicts';

/**
 * Response and waitlist semantics (decisions 9, 10, 20):
 *
 * - Capacity counts hosts + active committed yeses. Undecided holds nothing.
 * - The waitlist is the yes-queue: it exists only for yes-full events, and
 *   joining it is a firm commitment to attend if promoted.
 * - Every yes vacancy — withdrawal, switching away from yes, capacity
 *   increase — synchronously promotes the FIFO head in the same transaction.
 * - Withdrawal is always possible, post-cutoff included, nonjudgmentally.
 * - Post-cutoff new yeses and waitlist joins require acceptsLateJoiners;
 *   promotions of pre-existing waitlist commitments do not.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function isAfterCutoff(event: EventRow): boolean {
  return Date.now() >= event.cutoffAt.getTime();
}

/**
 * Promote waitlist heads while spots are open. Called inside the vacating
 * transaction so promotion is atomic with the vacancy. Promotions honor
 * pre-existing commitments and ignore the late-join toggle.
 */
export async function promoteWaitlistHeads(
  db: Database,
  event: EventRow,
): Promise<void> {
  if (event.capacity === null || event.status !== 'published') {
    return;
  }
  for (;;) {
    const counts = await getCommittedCount(db, event);
    if (counts.total >= event.capacity) {
      return;
    }
    const [head] = await db
      .select()
      .from(eventWaitlist)
      .where(
        and(
          eq(eventWaitlist.eventId, event.id),
          eq(eventWaitlist.status, 'waiting'),
        ),
      )
      .orderBy(asc(eventWaitlist.createdAt))
      .limit(1);
    if (!head) {
      return;
    }

    const now = new Date();
    await db
      .update(eventWaitlist)
      .set({ status: 'promoted', resolvedAt: now })
      .where(eq(eventWaitlist.id, head.id));

    // The promotion IS the commitment — the user consented when joining.
    await upsertResponse(db, event, head.userId, 'yes');

    await writeAuditEvent(db, {
      userId: head.userId,
      eventType: 'event.waitlist_promoted',
      metadata: { eventId: event.id },
    });

    // Neutral overlap note rides along when relevant — private, informational.
    const overlaps = await findCommitmentOverlaps(db, head.userId, event);
    await writeNotification(db, {
      userId: head.userId,
      type: 'event.waitlist_promoted',
      payload: {
        eventId: event.id,
        title: event.title,
        startAt: event.startAt.toISOString(),
        timeZone: event.timeZone,
        overlaps: overlaps.map((overlap) => ({
          eventId: overlap.id,
          title: overlap.title,
          startAt: overlap.startAt.toISOString(),
        })),
      },
    });
  }
}

async function upsertResponse(
  db: Database,
  event: EventRow,
  userId: string,
  response: 'yes' | 'no',
): Promise<void> {
  const now = new Date();
  const existing = await db
    .select()
    .from(eventRsvps)
    .where(and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)))
    .limit(1);
  if (existing[0]) {
    await db
      .update(eventRsvps)
      .set({
        response,
        updatedAt: now,
        withdrawnAt: null,
        withdrawalWasLate: null,
      })
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
      );
  } else {
    await db.insert(eventRsvps).values({
      eventId: event.id,
      userId,
      response,
      respondedAt: now,
      updatedAt: now,
    });
  }
}

export interface RespondResult {
  state: 'yes' | 'no' | 'undecided' | 'waitlisted';
  overlaps: Array<{ id: string; title: string; startAt: string }>;
}

/**
 * Respond to an event. `response` is the desired state: yes commits (or
 * joins the waitlist when full), no declines, undecided clears the row.
 * Callers must have already verified canSelfCommit permission.
 */
export async function respondToEvent(
  db: Database,
  event: EventRow,
  userId: string,
  response: 'yes' | 'no' | 'undecided',
): Promise<RespondResult> {
  if (event.status !== 'published') {
    throw new EventError('generic', 'That event is not open for responses.');
  }
  if (event.startAt.getTime() <= Date.now()) {
    throw new EventError('invalid', 'This event has already started.');
  }

  // Permission matrix enforcement (the core boundary): visibility is
  // required for any response, and yes additionally requires commitment
  // power plus freedom from governance blocks. Failures are generic and
  // non-distinguishing — the silent-enumeration contract.
  const facts = await gatherViewerFacts(db, event, userId);
  if (!canSeeEvent(event, facts)) {
    // An existing response row always entitles the user to change it —
    // revoking an invitation must not strand a committed attendee.
    const priorRows = await db
      .select({ userId: eventRsvps.userId })
      .from(eventRsvps)
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
      )
      .limit(1);
    if (!priorRows[0]) {
      throw new EventError('generic', GENERIC_EVENT_UNAVAILABLE_MESSAGE);
    }
  }
  if (response === 'yes') {
    if (!canSelfCommit(event, facts)) {
      throw new EventError('generic', GENERIC_EVENT_UNAVAILABLE_MESSAGE);
    }
    await assertNoGovernanceBlock(db, event, userId);
  }

  const overlaps =
    response === 'yes'
      ? (await findCommitmentOverlaps(db, userId, event)).map((overlap) => ({
          id: overlap.id,
          title: overlap.title,
          startAt: overlap.startAt.toISOString(),
        }))
      : [];

  const afterCutoff = isAfterCutoff(event);

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(eventRsvps)
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
      )
      .limit(1);
    const existing = existingRows[0];
    const wasCommittedYes =
      existing?.response === 'yes' && existing.withdrawnAt === null;

    if (response === 'undecided') {
      if (afterCutoff && wasCommittedYes) {
        throw new EventError(
          'invalid',
          'Responses are firm after the cutoff — you can withdraw, but not return to undecided.',
        );
      }
      if (afterCutoff) {
        throw new EventError('invalid', 'The commitment cutoff has passed.');
      }
      const exitingYes = wasCommittedYes;
      await tx
        .delete(eventRsvps)
        .where(
          and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
        );
      await writeAuditEvent(tx as never as Database, {
        userId,
        eventType: 'event.rsvp_undecided',
        metadata: { eventId: event.id },
      });
      if (exitingYes) {
        await recordWithdrawalFacts(tx as never as Database, event, userId);
        await promoteWaitlistHeads(tx as never as Database, event);
      }
      return { state: 'undecided', overlaps };
    }

    if (response === 'no') {
      await upsertResponse(tx as never as Database, event, userId, 'no');
      await writeAuditEvent(tx as never as Database, {
        userId,
        eventType: 'event.rsvp_no',
        metadata: { eventId: event.id },
      });
      if (wasCommittedYes) {
        await recordWithdrawalFacts(tx as never as Database, event, userId);
        await promoteWaitlistHeads(tx as never as Database, event);
      }
      return { state: 'no', overlaps };
    }

    // response === 'yes'
    if (afterCutoff && !event.acceptsLateJoiners && !wasCommittedYes) {
      throw new EventError(
        'invalid',
        'The commitment cutoff has passed and this event is not accepting late joiners.',
      );
    }

    const counts = await getCommittedCount(tx as never as Database, event);
    const full =
      event.capacity !== null &&
      counts.total >= event.capacity &&
      !wasCommittedYes;

    if (full) {
      // Saying yes on a full event IS joining the waitlist — a firm
      // commitment to attend if a spot opens.
      if (afterCutoff && !event.acceptsLateJoiners) {
        throw new EventError(
          'invalid',
          'The commitment cutoff has passed and this event is not accepting late joiners.',
        );
      }
      const existingWait = await tx
        .select()
        .from(eventWaitlist)
        .where(
          and(
            eq(eventWaitlist.eventId, event.id),
            eq(eventWaitlist.userId, userId),
            eq(eventWaitlist.status, 'waiting'),
          ),
        )
        .limit(1);
      if (existingWait[0]) {
        return { state: 'waitlisted', overlaps };
      }
      await tx.insert(eventWaitlist).values({
        eventId: event.id,
        userId,
        status: 'waiting',
      });
      await writeAuditEvent(tx as never as Database, {
        userId,
        eventType: 'event.waitlist_joined',
        metadata: { eventId: event.id },
      });
      return { state: 'waitlisted', overlaps };
    }

    await upsertResponse(tx as never as Database, event, userId, 'yes');
    await writeAuditEvent(tx as never as Database, {
      userId,
      eventType: 'event.rsvp_yes',
      metadata: { eventId: event.id },
    });
    return { state: 'yes', overlaps };
  });
}

/** Withdrawal bookkeeping on the departing yes. */
async function recordWithdrawalFacts(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  const wasLate = event.startAt.getTime() - Date.now() < DAY_MS;
  // The row may have been deleted (undecided path) or flipped to no; in the
  // no case we keep withdrawal facts on the row for measurement export.
  await db
    .update(eventRsvps)
    .set({ withdrawnAt: new Date(), withdrawalWasLate: wasLate })
    .where(
      and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
    );
  await writeAuditEvent(db, {
    userId,
    eventType: 'event.rsvp_withdrawn',
    metadata: { eventId: event.id, wasLate },
  });
}

/**
 * Explicit withdrawal — always available, post-cutoff included. Copy stays
 * nonjudgmental everywhere; nothing in the UI penalizes this.
 */
export async function withdrawFromEvent(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  if (event.status !== 'published') {
    throw new EventError('generic', 'That event is not available.');
  }
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(eventRsvps)
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
      )
      .limit(1);
    const rsvp = rows[0];
    const isCommitted = rsvp?.response === 'yes' && rsvp.withdrawnAt === null;
    if (!isCommitted) {
      throw new EventError(
        'invalid',
        'You are not currently committed to this event.',
      );
    }
    const wasLate = event.startAt.getTime() - Date.now() < DAY_MS;
    await tx
      .update(eventRsvps)
      .set({
        response: 'no',
        withdrawnAt: new Date(),
        withdrawalWasLate: wasLate,
        updatedAt: new Date(),
      })
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, userId)),
      );
    await writeAuditEvent(tx as never as Database, {
      userId,
      eventType: 'event.rsvp_withdrawn',
      metadata: { eventId: event.id, wasLate },
    });
    await promoteWaitlistHeads(tx as never as Database, event);
  });
}

/** Leave the waitlist — pre-cutoff this returns the user to undecided. */
export async function leaveWaitlist(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(eventWaitlist)
      .where(
        and(
          eq(eventWaitlist.eventId, event.id),
          eq(eventWaitlist.userId, userId),
          eq(eventWaitlist.status, 'waiting'),
        ),
      )
      .limit(1);
    if (!rows[0]) {
      throw new EventError(
        'invalid',
        'You are not on the waitlist for this event.',
      );
    }
    await tx
      .update(eventWaitlist)
      .set({ status: 'withdrawn', resolvedAt: new Date() })
      .where(eq(eventWaitlist.id, rows[0].id));
    await writeAuditEvent(tx as never as Database, {
      userId,
      eventType: 'event.waitlist_left',
      metadata: { eventId: event.id },
    });
  });
}

/** Host removes an attendee — authority never affected by blocks (rule 5). */
export async function removeAttendee(
  db: Database,
  event: EventRow,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  await assertEventGovernance(db, event, actorId);
  await db.transaction(async (tx) => {
    await tx
      .delete(eventRsvps)
      .where(
        and(
          eq(eventRsvps.eventId, event.id),
          eq(eventRsvps.userId, targetUserId),
        ),
      );
    await tx
      .update(eventWaitlist)
      .set({ status: 'withdrawn', resolvedAt: new Date() })
      .where(
        and(
          eq(eventWaitlist.eventId, event.id),
          eq(eventWaitlist.userId, targetUserId),
          eq(eventWaitlist.status, 'waiting'),
        ),
      );
    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.attendee_removed',
      metadata: { eventId: event.id, removedUserId: targetUserId },
    });
    await writeNotification(tx as never as Database, {
      userId: targetUserId,
      type: 'event.removed_from_event',
      payload: { eventId: event.id, title: event.title },
    });
    await promoteWaitlistHeads(tx as never as Database, event);
  });
}

/**
 * Guard: joining or responding must fail indistinguishably when a block
 * exists in either direction between the user and any host/co-host.
 */
export async function assertNoGovernanceBlock(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  if (await hasGovernanceBlock(db, event, userId)) {
    throw new EventError(
      'generic',
      'That event is not available. It may have been cancelled, rescheduled, or withdrawn.',
    );
  }
}
