import { and, eq, isNull } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  eventInvitations,
  eventRsvps,
  friendships,
  groupMemberships,
  type EventRow,
} from '@/server/db/schema';
import { isBlockedEitherDirection } from '@/server/relationships/enforcement';
import { EventError } from '@/server/events/errors';
import {
  assertEventGovernance,
  gatherViewerFacts,
  hasGovernanceBlock,
} from '@/server/events/events';
import { canInviteOthers } from '@/server/events/permissions';
import { writeNotifications } from '@/server/events/notifications';

/**
 * Event invitations (decisions 3, 7, 18). Who may be invited: friends of
 * the inviter or members of groups the inviter belongs to — never arbitrary
 * user search. Invitations across blocks fail generically, including the
 * constraint that an invitee in a block with any host/co-host cannot be
 * invited at all. Whole-group invitations silently skip conflicted
 * recipients (rule 6 — nothing is ever revealed).
 */

async function assertInvitable(
  db: Database,
  event: EventRow,
  inviterId: string,
  inviteeId: string,
): Promise<boolean> {
  // Contact pathway: inviter-invitee block, either direction.
  if (await isBlockedEitherDirection(db, inviterId, inviteeId)) {
    return false;
  }
  // Invitee in a block with any host/co-host can never be invited.
  if (await hasGovernanceBlock(db, event, inviteeId)) {
    return false;
  }
  return true;
}

async function isFriendOf(
  db: Database,
  userAId: string,
  userBId: string,
): Promise<boolean> {
  const [canonicalA, canonicalB] =
    userAId < userBId ? [userAId, userBId] : [userBId, userAId];
  const rows = await db
    .select({ userAId: friendships.userAId })
    .from(friendships)
    .where(
      and(
        eq(friendships.userAId, canonicalA),
        eq(friendships.userBId, canonicalB),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function sharesGroup(
  db: Database,
  userAId: string,
  userBId: string,
): Promise<boolean> {
  const aGroups = await db
    .select({ groupId: groupMemberships.groupId })
    .from(groupMemberships)
    .where(eq(groupMemberships.userId, userAId));
  if (aGroups.length === 0) {
    return false;
  }
  const bRows = await db
    .select({ groupId: groupMemberships.groupId })
    .from(groupMemberships)
    .where(eq(groupMemberships.userId, userBId));
  const bSet = new Set(bRows.map((row) => row.groupId));
  return aGroups.some((row) => bSet.has(row.groupId));
}

/**
 * Invite individual users. Each invitee must be a friend of the inviter or
 * share a group with them. Failures are indistinguishable — the caller
 * learns only how many invitations were actually created.
 */
export async function inviteUsers(
  db: Database,
  event: EventRow,
  inviterId: string,
  inviteeIds: string[],
): Promise<{ invited: number }> {
  if (event.status !== 'published') {
    throw new EventError('generic', 'That event is not available.');
  }
  if (Date.now() >= event.cutoffAt.getTime() && !event.acceptsLateJoiners) {
    throw new EventError(
      'invalid',
      'The commitment cutoff has passed and this event is not accepting late joiners.',
    );
  }

  // Invitation power is a function of the level and the inviter's facts —
  // governance always, insiders in plus variants, never mere browsers.
  const inviterFacts = await gatherViewerFacts(db, event, inviterId);
  if (!canInviteOthers(event, inviterFacts)) {
    throw new EventError('generic', 'That event is not available.');
  }

  return db.transaction(async (tx) => {
    let invited = 0;
    const notifyIds: string[] = [];
    for (const inviteeId of [...new Set(inviteeIds)]) {
      if (inviteeId === inviterId) {
        continue;
      }
      const connected =
        (await isFriendOf(tx as never as Database, inviterId, inviteeId)) ||
        (await sharesGroup(tx as never as Database, inviterId, inviteeId));
      if (!connected) {
        continue;
      }
      if (
        !(await assertInvitable(
          tx as never as Database,
          event,
          inviterId,
          inviteeId,
        ))
      ) {
        continue;
      }
      const existing = await tx
        .select({ id: eventInvitations.id })
        .from(eventInvitations)
        .where(
          and(
            eq(eventInvitations.eventId, event.id),
            eq(eventInvitations.inviteeId, inviteeId),
            isNull(eventInvitations.revokedAt),
          ),
        )
        .limit(1);
      if (existing.length > 0) {
        continue;
      }
      // Already committed or declined users do not need a fresh invitation.
      const rsvp = await tx
        .select()
        .from(eventRsvps)
        .where(
          and(
            eq(eventRsvps.eventId, event.id),
            eq(eventRsvps.userId, inviteeId),
          ),
        )
        .limit(1);
      if (rsvp[0]?.response === 'yes' && rsvp[0].withdrawnAt === null) {
        continue;
      }

      await tx.insert(eventInvitations).values({
        eventId: event.id,
        inviteeId,
        inviterId,
      });
      await writeAuditEvent(tx as never as Database, {
        userId: inviterId,
        eventType: 'event.invitation_sent',
        metadata: { eventId: event.id, inviteeId },
      });
      invited += 1;
      notifyIds.push(inviteeId);
    }

    await writeNotifications(tx as never as Database, notifyIds, {
      type: 'event.invited',
      payload: {
        eventId: event.id,
        title: event.title,
        startAt: event.startAt.toISOString(),
        timeZone: event.timeZone,
      },
    });

    return { invited };
  });
}

/**
 * Whole-group invitation: invite every member of a group the inviter
 * belongs to. Conflicted recipients are skipped silently — counts returned
 * are aggregate facts the inviter is entitled to (their own action).
 */
export async function inviteGroup(
  db: Database,
  event: EventRow,
  inviterId: string,
  groupId: string,
): Promise<{ invited: number }> {
  const groupInviterFacts = await gatherViewerFacts(db, event, inviterId);
  if (!canInviteOthers(event, groupInviterFacts)) {
    throw new EventError('generic', 'That event is not available.');
  }
  const membership = await db
    .select()
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.groupId, groupId),
        eq(groupMemberships.userId, inviterId),
      ),
    )
    .limit(1);
  if (!membership[0]) {
    throw new EventError(
      'forbidden',
      'You can only invite members of your own groups.',
    );
  }
  const members = await db
    .select({ userId: groupMemberships.userId })
    .from(groupMemberships)
    .where(eq(groupMemberships.groupId, groupId));
  return inviteUsers(
    db,
    event,
    inviterId,
    members.map((row) => row.userId),
  );
}

/** Host/governance revokes a pending invitation. */
export async function revokeInvitation(
  db: Database,
  event: EventRow,
  actorId: string,
  inviteeId: string,
): Promise<void> {
  await assertEventGovernance(db, event, actorId);
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(eventInvitations)
      .where(
        and(
          eq(eventInvitations.eventId, event.id),
          eq(eventInvitations.inviteeId, inviteeId),
          isNull(eventInvitations.revokedAt),
        ),
      )
      .limit(1);
    if (!rows[0]) {
      throw new EventError('not_found', 'That invitation could not be found.');
    }
    await tx
      .update(eventInvitations)
      .set({ revokedAt: new Date() })
      .where(eq(eventInvitations.id, rows[0].id));
    await writeAuditEvent(tx as never as Database, {
      userId: actorId,
      eventType: 'event.invitation_revoked',
      metadata: { eventId: event.id, inviteeId },
    });
  });
}

export interface InvitationListRow {
  inviteeId: string;
  inviterId: string | null;
  createdAt: Date;
  response: 'yes' | 'no' | null;
  withdrawn: boolean;
}

/**
 * Invitation list for hosts — includes inviter attribution (accountability)
 * and current response state.
 */
export async function listInvitations(
  db: Database,
  event: EventRow,
): Promise<InvitationListRow[]> {
  const rows = await db
    .select()
    .from(eventInvitations)
    .where(
      and(
        eq(eventInvitations.eventId, event.id),
        isNull(eventInvitations.revokedAt),
      ),
    );
  const rsvps = await db
    .select()
    .from(eventRsvps)
    .where(eq(eventRsvps.eventId, event.id));
  const rsvpMap = new Map(rsvps.map((row) => [row.userId, row]));
  return rows.map((row) => {
    const rsvp = rsvpMap.get(row.inviteeId);
    return {
      inviteeId: row.inviteeId,
      inviterId: row.inviterId,
      createdAt: row.createdAt,
      response: rsvp?.response ?? null,
      withdrawn: rsvp?.withdrawnAt != null,
    };
  });
}
