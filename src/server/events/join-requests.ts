import { and, eq, isNull } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  eventInvitations,
  eventJoinRequests,
  type EventRow,
} from '@/server/db/schema';
import { EventError } from '@/server/events/errors';
import {
  assertEventGovernance,
  hasGovernanceBlock,
} from '@/server/events/events';
import { writeNotification } from '@/server/events/notifications';
import { respondToEvent } from '@/server/events/responses';

/**
 * Stranger join-requests for public events with the approval policy.
 * Submission fails indistinguishably across governance blocks (rule 4
 * analog); conflicted requests are excluded from host-facing queues at
 * query time in the UI layer.
 */

export async function submitJoinRequest(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  if (event.status !== 'published') {
    throw new EventError('generic', 'That event is not available.');
  }
  if (event.strangerJoinPolicy !== 'approval') {
    throw new EventError(
      'invalid',
      'This event does not accept join requests.',
    );
  }
  if (await hasGovernanceBlock(db, event, userId)) {
    throw new EventError('generic', 'That event is not available.');
  }
  const existing = await db
    .select()
    .from(eventJoinRequests)
    .where(
      and(
        eq(eventJoinRequests.eventId, event.id),
        eq(eventJoinRequests.userId, userId),
        eq(eventJoinRequests.status, 'pending'),
      ),
    )
    .limit(1);
  if (existing[0]) {
    return;
  }
  await db.insert(eventJoinRequests).values({ eventId: event.id, userId });
  await writeAuditEvent(db, {
    userId,
    eventType: 'event.join_request_submitted',
    metadata: { eventId: event.id },
  });
}

export async function cancelJoinRequest(
  db: Database,
  event: EventRow,
  userId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(eventJoinRequests)
    .where(
      and(
        eq(eventJoinRequests.eventId, event.id),
        eq(eventJoinRequests.userId, userId),
        eq(eventJoinRequests.status, 'pending'),
      ),
    )
    .limit(1);
  if (!rows[0]) {
    return;
  }
  await db
    .update(eventJoinRequests)
    .set({ status: 'cancelled', resolvedAt: new Date() })
    .where(eq(eventJoinRequests.id, rows[0].id));
  await writeAuditEvent(db, {
    userId,
    eventType: 'event.join_request_cancelled',
    metadata: { eventId: event.id },
  });
}

export async function listPendingJoinRequests(db: Database, event: EventRow) {
  return db
    .select()
    .from(eventJoinRequests)
    .where(
      and(
        eq(eventJoinRequests.eventId, event.id),
        eq(eventJoinRequests.status, 'pending'),
      ),
    );
}

/**
 * Host decision. Approval creates the committed yes through the normal
 * response path so capacity/waitlist semantics apply uniformly — when full,
 * approval places the user on the waitlist rather than overfilling.
 */
export async function resolveJoinRequest(
  db: Database,
  event: EventRow,
  actorId: string,
  requestId: string,
  resolution: 'approved' | 'denied',
): Promise<void> {
  await assertEventGovernance(db, event, actorId);
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(eventJoinRequests)
      .where(
        and(
          eq(eventJoinRequests.id, requestId),
          eq(eventJoinRequests.eventId, event.id),
          eq(eventJoinRequests.status, 'pending'),
        ),
      )
      .limit(1);
    const request = rows[0];
    if (!request) {
      throw new EventError(
        'not_found',
        'That join request could not be found.',
      );
    }

    await tx
      .update(eventJoinRequests)
      .set({ status: resolution, resolvedAt: new Date(), resolvedBy: actorId })
      .where(eq(eventJoinRequests.id, request.id));

    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType:
        resolution === 'approved'
          ? 'event.join_request_approved'
          : 'event.join_request_denied',
      metadata: { eventId: event.id, requesterId: request.userId },
    });

    if (resolution === 'approved') {
      // Approval grants commitment power through the ordinary mechanism:
      // an invitation from the resolving host. This keeps the permission
      // matrix uniform — there is no special "approved" fact.
      const existingInvitation = await tx
        .select({ id: eventInvitations.id })
        .from(eventInvitations)
        .where(
          and(
            eq(eventInvitations.eventId, event.id),
            eq(eventInvitations.inviteeId, request.userId),
            isNull(eventInvitations.revokedAt),
          ),
        )
        .limit(1);
      if (!existingInvitation[0]) {
        await tx.insert(eventInvitations).values({
          eventId: event.id,
          inviteeId: request.userId,
          inviterId: actorId,
        });
      }
      await respondToEvent(
        tx as never as Database,
        event,
        request.userId,
        'yes',
      );
      await writeNotification(tx as never as Database, {
        userId: request.userId,
        type: 'event.join_request_approved',
        payload: { eventId: event.id, title: event.title },
      });
    } else {
      await writeNotification(tx as never as Database, {
        userId: request.userId,
        type: 'event.join_request_denied',
        payload: { eventId: event.id, title: event.title },
      });
    }
  });
}
