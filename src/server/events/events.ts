import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  eventHosts,
  eventInvitations,
  eventRsvps,
  events,
  friendships,
  groupMemberships,
  type EventRow,
} from '@/server/db/schema';
import { enqueueJob } from '@/server/jobs/queue';
import { getBlockedUserIds } from '@/server/relationships/enforcement';
import {
  EventError,
  GENERIC_EVENT_UNAVAILABLE_MESSAGE,
} from '@/server/events/errors';
import {
  resolveEventGovernance,
  type ViewerFacts,
} from '@/server/events/permissions';
import {
  writeNotification,
  writeNotifications,
} from '@/server/events/notifications';
import { parseEventDateTime } from '@/server/events/time';
import { DEFAULT_CUTOFF_HOURS_BEFORE_START } from '@/server/validation/events';

/**
 * Event lifecycle: creation, editing, publishing, rescheduling, cancelling.
 * Time handling: hosts input wall-clock times interpreted in the event's
 * zone; instants are stored in UTC. Reschedule always resets responses —
 * nobody stays committed to a time they never chose.
 */

export interface CreateEventInput {
  title: string;
  description: string;
  category: EventRow['category'];
  venueType: EventRow['venueType'];
  venueDescription: string;
  startAt: string;
  endAt?: string | null;
  timeZone: string;
  cutoffAt?: string | null;
  capacity?: number | null;
  acceptsLateJoiners: boolean;
  visibilityLevel: EventRow['visibilityLevel'];
  strangerJoinPolicy?: EventRow['strangerJoinPolicy'] | null;
  sponsoringGroupId?: string | null;
  publishImmediately: boolean;
}

function computeCutoff(
  startAt: Date,
  cutoffInput?: string | null,
  timeZone?: string,
): Date {
  if (cutoffInput) {
    return parseEventDateTime(cutoffInput, timeZone ?? 'UTC');
  }
  return new Date(
    startAt.getTime() - DEFAULT_CUTOFF_HOURS_BEFORE_START * 60 * 60 * 1000,
  );
}

function validateTiming(startAt: Date, cutoffAt: Date, endAt: Date | null) {
  if (endAt && endAt.getTime() <= startAt.getTime()) {
    throw new EventError(
      'invalid',
      'The end time must be after the start time.',
    );
  }
  if (cutoffAt.getTime() >= startAt.getTime()) {
    throw new EventError(
      'invalid',
      'The commitment cutoff must be before the event start time.',
    );
  }
  if (startAt.getTime() <= Date.now()) {
    throw new EventError('invalid', 'The start time must be in the future.');
  }
}

function validateShape(input: {
  visibilityLevel: EventRow['visibilityLevel'];
  strangerJoinPolicy?: EventRow['strangerJoinPolicy'] | null;
  sponsoringGroupId?: string | null;
}) {
  const isPublicVariant =
    input.visibilityLevel === 'public' ||
    input.visibilityLevel === 'group_public';
  const isGroupLevel = input.visibilityLevel.startsWith('group');
  if (isPublicVariant && !input.strangerJoinPolicy) {
    throw new EventError(
      'invalid',
      'Please choose how people you do not know can join this public event.',
    );
  }
  if (!isPublicVariant && input.strangerJoinPolicy) {
    throw new EventError(
      'invalid',
      'Stranger join policy applies only to public events.',
    );
  }
  if (isGroupLevel && !input.sponsoringGroupId) {
    throw new EventError('invalid', 'Group events need a sponsoring group.');
  }
  if (!isGroupLevel && input.sponsoringGroupId) {
    throw new EventError(
      'invalid',
      'Only group visibility levels can be sponsored by a group.',
    );
  }
}

/** Enqueue the lifecycle jobs for one reset-version of an event. */
export async function scheduleEventJobs(
  db: Database,
  event: EventRow,
): Promise<void> {
  const version = event.responseResetVersion;
  const payload = { eventId: event.id, version };
  const dayMs = 24 * 60 * 60 * 1000;

  await enqueueJob(db, {
    type: 'event.cutoff',
    payload,
    runAt: event.cutoffAt,
    idempotencyKey: `cutoff:${event.id}:${version}`,
  });

  const cutoffReminderAt = new Date(event.cutoffAt.getTime() - dayMs);
  if (cutoffReminderAt.getTime() > Date.now()) {
    await enqueueJob(db, {
      type: 'event.reminder.cutoff',
      payload,
      runAt: cutoffReminderAt,
      idempotencyKey: `reminder-cutoff:${event.id}:${version}`,
    });
  }

  const startReminderAt = new Date(event.startAt.getTime() - dayMs);
  if (startReminderAt.getTime() > Date.now()) {
    await enqueueJob(db, {
      type: 'event.reminder.start',
      payload,
      runAt: startReminderAt,
      idempotencyKey: `reminder-start:${event.id}:${version}`,
    });
  }

  const completeAt = event.endAt ?? new Date(event.startAt.getTime() + dayMs);
  await enqueueJob(db, {
    type: 'event.complete',
    payload: { eventId: event.id },
    runAt: completeAt,
    idempotencyKey: `complete:${event.id}:${version}`,
  });
}

export async function createEvent(
  db: Database,
  creatorId: string,
  input: CreateEventInput,
): Promise<EventRow> {
  validateShape(input);
  const startAt = parseEventDateTime(input.startAt, input.timeZone);
  const endAt = input.endAt
    ? parseEventDateTime(input.endAt, input.timeZone)
    : null;
  const cutoffAt = computeCutoff(startAt, input.cutoffAt, input.timeZone);
  validateTiming(startAt, cutoffAt, endAt);

  return db.transaction(async (tx) => {
    if (input.sponsoringGroupId) {
      // Group events: creator must be owner/admin of the sponsoring group.
      const membership = await tx
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, input.sponsoringGroupId),
            eq(groupMemberships.userId, creatorId),
          ),
        )
        .limit(1);
      const role = membership[0]?.role;
      if (role !== 'owner' && role !== 'admin') {
        throw new EventError(
          'forbidden',
          'Only group owners and admins can create group events.',
        );
      }
    }

    const [event] = await tx
      .insert(events)
      .values({
        title: input.title,
        description: input.description,
        category: input.category,
        venueType: input.venueType,
        venueDescription: input.venueDescription,
        startAt,
        endAt,
        timeZone: input.timeZone,
        cutoffAt,
        capacity: input.capacity ?? null,
        acceptsLateJoiners: input.acceptsLateJoiners,
        visibilityLevel: input.visibilityLevel,
        strangerJoinPolicy: input.strangerJoinPolicy ?? null,
        sponsoringGroupId: input.sponsoringGroupId ?? null,
        status: input.publishImmediately ? 'published' : 'draft',
        createdBy: creatorId,
      })
      .returning();
    if (!event) {
      throw new EventError('invalid', 'The event could not be created.');
    }

    if (!input.sponsoringGroupId) {
      await tx.insert(eventHosts).values({
        eventId: event.id,
        userId: creatorId,
        role: 'host',
        designatedBy: creatorId,
      });
    }

    await writeAuditEvent(tx as never as Database, {
      userId: creatorId,
      eventType: 'event.created',
      metadata: { eventId: event.id, visibilityLevel: event.visibilityLevel },
    });

    if (event.status === 'published') {
      await writeAuditEvent(tx as never as Database, {
        userId: creatorId,
        eventType: 'event.published',
        metadata: { eventId: event.id },
      });
      await scheduleEventJobs(tx as never as Database, event);
    }

    return event;
  });
}

export async function getEvent(
  db: Database,
  eventId: string,
): Promise<EventRow | null> {
  const rows = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Authorization guards for the management plane. Governance = host or
 * co-host of an individual event, or owner/admin of the sponsoring group
 * (derived live). Some actions are host-only (co-host and successor
 * management). Failures use the generic non-distinguishing message — a
 * caller without authority learns nothing about the event.
 */
export async function assertEventGovernance(
  db: Database,
  event: EventRow,
  actorId: string,
): Promise<void> {
  const governance = await resolveEventGovernance(db, event);
  if (!governance.allIds.includes(actorId)) {
    throw new EventError('generic', GENERIC_EVENT_UNAVAILABLE_MESSAGE);
  }
}

export async function assertEventHost(
  db: Database,
  event: EventRow,
  actorId: string,
): Promise<void> {
  const governance = await resolveEventGovernance(db, event);
  if (governance.hostId !== actorId) {
    throw new EventError('generic', GENERIC_EVENT_UNAVAILABLE_MESSAGE);
  }
}

/**
 * Throwing variant of getEvent for request handlers. Uses the generic
 * non-distinguishing message so non-enumeration stays silent.
 */
export async function requireEvent(
  db: Database,
  eventId: string,
): Promise<EventRow> {
  const event = await getEvent(db, eventId);
  if (!event) {
    throw new EventError('not_found', GENERIC_EVENT_UNAVAILABLE_MESSAGE);
  }
  return event;
}

/** Committed count includes hosts — everyone physically attending. */
export async function getCommittedCount(
  db: Database,
  event: EventRow,
): Promise<{ total: number; hostCount: number; guestCount: number }> {
  const governance = await resolveEventGovernance(db, event);
  const rows = await db
    .select({ userId: eventRsvps.userId })
    .from(eventRsvps)
    .where(
      and(
        eq(eventRsvps.eventId, event.id),
        eq(eventRsvps.response, 'yes'),
        isNull(eventRsvps.withdrawnAt),
      ),
    );
  const guestCount = rows.length;
  const hostCount = governance.allIds.length;
  return { total: guestCount + hostCount, hostCount, guestCount };
}

export async function publishEvent(
  db: Database,
  event: EventRow,
  actorId: string,
): Promise<void> {
  await assertEventGovernance(db, event, actorId);
  if (event.status !== 'draft') {
    throw new EventError('invalid', 'Only draft events can be published.');
  }
  validateTiming(event.startAt, event.cutoffAt, event.endAt);
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(events)
      .set({ status: 'published', updatedAt: new Date() })
      .where(eq(events.id, event.id))
      .returning();
    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.published',
      metadata: { eventId: event.id },
    });
    if (updated) {
      await scheduleEventJobs(tx as never as Database, updated);
    }
  });
}

export interface EditEventInput {
  title?: string;
  description?: string;
  category?: EventRow['category'];
  venueType?: EventRow['venueType'];
  venueDescription?: string;
  capacity?: number | null;
  acceptsLateJoiners?: boolean;
  visibilityLevel?: EventRow['visibilityLevel'];
  strangerJoinPolicy?: EventRow['strangerJoinPolicy'] | null;
  cutoffAt?: string | null;
}

export async function editEvent(
  db: Database,
  event: EventRow,
  actorId: string,
  input: EditEventInput,
): Promise<EventRow> {
  await assertEventGovernance(db, event, actorId);
  if (event.status !== 'draft' && event.status !== 'published') {
    throw new EventError('invalid', 'This event can no longer be edited.');
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;
  if (input.category !== undefined) updates.category = input.category;
  if (input.venueType !== undefined) updates.venueType = input.venueType;
  if (input.venueDescription !== undefined) {
    updates.venueDescription = input.venueDescription;
  }
  if (input.acceptsLateJoiners !== undefined) {
    updates.acceptsLateJoiners = input.acceptsLateJoiners;
  }

  if (input.capacity !== undefined) {
    if (input.capacity !== null) {
      const counts = await getCommittedCount(db, event);
      if (input.capacity < counts.total) {
        throw new EventError(
          'invalid',
          `Capacity cannot be lower than the ${counts.total} people already committed.`,
        );
      }
    }
    updates.capacity = input.capacity;
  }

  const nextLevel = input.visibilityLevel ?? event.visibilityLevel;
  const nextPolicy =
    input.strangerJoinPolicy !== undefined
      ? input.strangerJoinPolicy
      : event.strangerJoinPolicy;
  validateShape({
    visibilityLevel: nextLevel,
    strangerJoinPolicy: nextPolicy,
    sponsoringGroupId: event.sponsoringGroupId,
  });
  updates.visibilityLevel = nextLevel;
  updates.strangerJoinPolicy = nextPolicy;

  if (input.cutoffAt) {
    const cutoffAt = parseEventDateTime(input.cutoffAt, event.timeZone);
    if (cutoffAt.getTime() >= event.startAt.getTime()) {
      throw new EventError(
        'invalid',
        'The commitment cutoff must be before the event start time.',
      );
    }
    updates.cutoffAt = cutoffAt;
  }

  const [updated] = await db
    .update(events)
    .set(updates)
    .where(eq(events.id, event.id))
    .returning();
  if (!updated) {
    throw new EventError('not_found', 'That event could not be found.');
  }

  await writeAuditEvent(db, {
    userId: actorId,
    eventType: 'event.edited',
    metadata: { eventId: event.id },
  });

  // Capacity increases may open spots for the waitlist.
  if (
    input.capacity !== undefined &&
    (event.capacity === null ||
      input.capacity === null ||
      input.capacity > (event.capacity ?? 0))
  ) {
    const { promoteWaitlistHeads } = await import('@/server/events/responses');
    await promoteWaitlistHeads(db, updated);
  }

  return updated;
}

export interface RescheduleInput {
  startAt: string;
  endAt?: string | null;
  timeZone?: string;
  cutoffAt?: string | null;
  message?: string;
}

/**
 * Reschedule = new start/end time. Always resets every response to
 * undecided: a time change is a new commitment question. Bumping
 * responseResetVersion naturally invalidates all stale lifecycle jobs.
 */
export async function rescheduleEvent(
  db: Database,
  event: EventRow,
  actorId: string,
  input: RescheduleInput,
): Promise<EventRow> {
  await assertEventGovernance(db, event, actorId);
  if (event.status !== 'published' && event.status !== 'draft') {
    throw new EventError('invalid', 'This event can no longer be rescheduled.');
  }
  const timeZone = input.timeZone ?? event.timeZone;
  const startAt = parseEventDateTime(input.startAt, timeZone);
  const endAt = input.endAt ? parseEventDateTime(input.endAt, timeZone) : null;
  const cutoffAt = computeCutoff(startAt, input.cutoffAt, timeZone);
  validateTiming(startAt, cutoffAt, endAt);

  return db.transaction(async (tx) => {
    const newVersion = event.responseResetVersion + 1;
    const [updated] = await tx
      .update(events)
      .set({
        startAt,
        endAt,
        timeZone,
        cutoffAt,
        responseResetVersion: newVersion,
        updatedAt: new Date(),
      })
      .where(eq(events.id, event.id))
      .returning();
    if (!updated) {
      throw new EventError('not_found', 'That event could not be found.');
    }

    // Capture everyone with a stake BEFORE resetting — including
    // self-committed attendees who hold no invitation.
    const priorResponders = await tx
      .select({ userId: eventRsvps.userId })
      .from(eventRsvps)
      .where(eq(eventRsvps.eventId, event.id));

    // Reset all responses: committed yeses and declines alike return to
    // undecided. Withdrawal bookkeeping clears — fresh question, fresh slate.
    await tx.delete(eventRsvps).where(eq(eventRsvps.eventId, event.id));

    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.rescheduled',
      metadata: { eventId: event.id, version: newVersion },
    });

    const invitees = await tx
      .select({ inviteeId: eventInvitations.inviteeId })
      .from(eventInvitations)
      .where(
        and(
          eq(eventInvitations.eventId, event.id),
          isNull(eventInvitations.revokedAt),
        ),
      );
    const governance = await resolveEventGovernance(
      tx as never as Database,
      event,
    );
    const recipients = new Set([
      ...invitees.map((row) => row.inviteeId),
      ...priorResponders.map((row) => row.userId),
    ]);
    for (const id of governance.allIds) {
      recipients.delete(id);
    }
    recipients.delete(actorId);
    await writeNotifications(tx as never as Database, recipients, {
      type: 'event.rescheduled',
      payload: {
        eventId: event.id,
        title: event.title,
        startAt: startAt.toISOString(),
        timeZone,
        message: input.message ?? null,
      },
    });

    await scheduleEventJobs(tx as never as Database, updated);
    return updated;
  });
}

/** Cancellation is easy and nonjudgmental; the message is always optional. */
export async function cancelEvent(
  db: Database,
  event: EventRow,
  actorId: string,
  message?: string,
): Promise<void> {
  await assertEventGovernance(db, event, actorId);
  if (event.status !== 'published' && event.status !== 'draft') {
    throw new EventError('invalid', 'This event is already cancelled.');
  }
  await db.transaction(async (tx) => {
    await tx
      .update(events)
      .set({
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelMessage: message ?? null,
        updatedAt: new Date(),
      })
      .where(eq(events.id, event.id));

    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.cancelled',
      metadata: { eventId: event.id },
    });

    const invitees = await tx
      .select({ inviteeId: eventInvitations.inviteeId })
      .from(eventInvitations)
      .where(eq(eventInvitations.eventId, event.id));
    const responders = await tx
      .select({ userId: eventRsvps.userId })
      .from(eventRsvps)
      .where(eq(eventRsvps.eventId, event.id));
    const governance = await resolveEventGovernance(
      tx as never as Database,
      event,
    );
    const recipients = new Set([
      ...invitees.map((row) => row.inviteeId),
      ...responders.map((row) => row.userId),
    ]);
    for (const id of governance.allIds) {
      recipients.delete(id);
    }
    recipients.delete(actorId);
    await writeNotifications(tx as never as Database, recipients, {
      type: 'event.cancelled',
      payload: {
        eventId: event.id,
        title: event.title,
        message: message ?? null,
      },
    });
  });
}

/** Notify one user about an event fact (shared helper for small modules). */
export async function notifyUser(
  db: Database,
  userId: string,
  type: Parameters<typeof writeNotification>[1]['type'],
  payload: Record<string, unknown>,
): Promise<void> {
  await writeNotification(db, { userId, type, payload });
}

/**
 * Gather the permission facts for one viewer on one event. Facts are the
 * only inputs the pure permission functions need.
 */
export async function gatherViewerFacts(
  db: Database,
  event: EventRow,
  viewerId: string,
): Promise<ViewerFacts> {
  const governance = await resolveEventGovernance(db, event);
  const isHostOrCohost = governance.allIds.includes(viewerId);

  let isGroupMember = false;
  let isGroupGovernance = false;
  if (event.sponsoringGroupId) {
    const rows = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, event.sponsoringGroupId),
          eq(groupMemberships.userId, viewerId),
        ),
      )
      .limit(1);
    const role = rows[0]?.role;
    isGroupMember = Boolean(role);
    isGroupGovernance = role === 'owner' || role === 'admin';
  }

  let isFriendOfHost = false;
  if (!isHostOrCohost && governance.allIds.length > 0) {
    const friendRows = await db
      .select()
      .from(friendships)
      .where(
        or(
          and(
            eq(friendships.userAId, viewerId),
            inArray(friendships.userBId, governance.allIds),
          ),
          and(
            eq(friendships.userBId, viewerId),
            inArray(friendships.userAId, governance.allIds),
          ),
        ),
      )
      .limit(1);
    isFriendOfHost = friendRows.length > 0;
  }

  const invitationRows = await db
    .select({ id: eventInvitations.id })
    .from(eventInvitations)
    .where(
      and(
        eq(eventInvitations.eventId, event.id),
        eq(eventInvitations.inviteeId, viewerId),
        isNull(eventInvitations.revokedAt),
      ),
    )
    .limit(1);

  const rsvpRows = await db
    .select()
    .from(eventRsvps)
    .where(
      and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, viewerId)),
    )
    .limit(1);
  const rsvp = rsvpRows[0];
  const isCommitted = rsvp?.response === 'yes' && rsvp.withdrawnAt === null;

  return {
    isHostOrCohost,
    isGroupMember,
    isGroupGovernance,
    isFriendOfHost,
    isInvited: invitationRows.length > 0,
    isCommitted,
  };
}

/**
 * Whether the viewer is in a block relationship with any host/co-host,
 * either direction. Used for join prevention and browse filtering.
 */
export async function hasGovernanceBlock(
  db: Database,
  event: EventRow,
  viewerId: string,
): Promise<boolean> {
  const governance = await resolveEventGovernance(db, event);
  if (governance.allIds.includes(viewerId)) {
    return false;
  }
  const blocked = await getBlockedUserIds(db, viewerId);
  return governance.allIds.some((id) => blocked.has(id));
}
