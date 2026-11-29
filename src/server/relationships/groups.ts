import { randomInt } from 'node:crypto';
import { and, eq, gt, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  groupInvitations,
  groupInviteLinks,
  groupJoinRequests,
  groupMemberships,
  groups,
  user,
  type GroupRole,
} from '@/server/db/schema';
import {
  canViewerSeeMemberInGroup,
  filterJoinRequestsForGovernance,
  getActiveGroup,
  getBlockPairsInvolving,
  getMembership,
  isBlockedEitherDirection,
  isJoinPrevented,
  pairIsBlocked,
  roleAtLeast,
} from '@/server/relationships/enforcement';
import {
  GENERIC_UNAVAILABLE_MESSAGE,
  RelationshipError,
} from '@/server/relationships/errors';
import { areFriends } from '@/server/relationships/friends';
import {
  CODE_ALPHABET,
  INVITE_LINK_VALIDITY_HOURS,
} from '@/server/validation/relationships';
import type {
  CreateGroupInput,
  UpdateGroupInput,
} from '@/server/validation/relationships';

const GROUP_UNAVAILABLE = 'That group is not available.';

async function requireMembership(
  db: Database,
  groupId: string,
  userId: string,
) {
  const membership = await getMembership(db, groupId, userId);
  if (!membership) {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }
  return membership;
}

async function requireRole(
  db: Database,
  groupId: string,
  userId: string,
  roles: GroupRole[],
) {
  const membership = await requireMembership(db, groupId, userId);
  if (!roles.includes(membership.role)) {
    throw new RelationshipError(
      'forbidden',
      'You do not have permission to do that in this group.',
    );
  }
  return membership;
}

async function requireActiveGroup(db: Database, groupId: string) {
  const group = await getActiveGroup(db, groupId);
  if (!group) {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }
  return group;
}

async function displayNames(
  db: Database,
  userIds: string[],
): Promise<Map<string, string>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, userIds));
  return new Map(rows.map((row) => [row.id, row.name]));
}

/**
 * Clearing the successor designation whenever the designee stops being an
 * admin member — demotion, removal, or leaving. Ownership never silently
 * promises to a non-admin.
 */
async function clearSuccessorIfStale(
  db: Database,
  groupId: string,
  affectedUserId: string,
): Promise<void> {
  await db
    .update(groups)
    .set({ successorAdminId: null, updatedAt: new Date() })
    .where(
      and(eq(groups.id, groupId), eq(groups.successorAdminId, affectedUserId)),
    );
}

// ─── Lifecycle ───────────────────────────────────────────────────────────

export async function createGroup(
  db: Database,
  ownerId: string,
  input: CreateGroupInput,
) {
  return db.transaction(async (tx) => {
    const [group] = await tx
      .insert(groups)
      .values({
        name: input.name,
        description: input.description,
        visibility: input.visibility,
        ownerId,
      })
      .returning();

    if (!group) {
      throw new Error('Group insert failed');
    }

    await tx.insert(groupMemberships).values({
      groupId: group.id,
      userId: ownerId,
      role: 'owner',
    });

    await writeAuditEvent(tx as never, {
      userId: ownerId,
      eventType: 'group.created',
      metadata: { groupId: group.id, visibility: input.visibility },
    });
    return group;
  });
}

export async function updateGroup(
  db: Database,
  actorId: string,
  groupId: string,
  input: UpdateGroupInput,
) {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);

  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(groups.id, groupId));
    if (input.visibility) {
      await writeAuditEvent(tx as never, {
        userId: actorId,
        eventType: 'group.visibility_changed',
        metadata: { groupId, visibility: input.visibility },
      });
    } else {
      await writeAuditEvent(tx as never, {
        userId: actorId,
        eventType: 'group.updated',
        metadata: { groupId },
      });
    }
  });
}

export async function archiveGroup(
  db: Database,
  actorId: string,
  groupId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);

  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({
        status: 'archived',
        archivedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(groups.id, groupId));
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.archived',
      metadata: { groupId },
    });
  });
}

/**
 * Ownership transfer. The new owner must be a current member; the
 * outgoing owner becomes an admin so governance continuity is explicit.
 * Blocks never affect the transfer — the governance exception means
 * roles already trump invisibility.
 */
export async function transferOwnership(
  db: Database,
  actorId: string,
  groupId: string,
  newOwnerId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);
  if (newOwnerId === actorId) {
    throw new RelationshipError('invalid', 'You already own this group.');
  }
  const targetMembership = await getMembership(db, groupId, newOwnerId);
  if (!targetMembership) {
    throw new RelationshipError(
      'invalid',
      'The new owner must be a member of the group.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({
        ownerId: newOwnerId,
        successorAdminId: null,
        updatedAt: new Date(),
      })
      .where(eq(groups.id, groupId));
    await tx
      .update(groupMemberships)
      .set({ role: 'owner' })
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, newOwnerId),
        ),
      );
    await tx
      .update(groupMemberships)
      .set({ role: 'admin' })
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, actorId),
        ),
      );
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.ownership_transferred',
      metadata: { groupId },
    });
  });
}

export async function designateSuccessor(
  db: Database,
  actorId: string,
  groupId: string,
  successorAdminId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);
  const target = await getMembership(db, groupId, successorAdminId);
  if (!target || target.role !== 'admin') {
    throw new RelationshipError(
      'invalid',
      'The successor must be a current admin of the group.',
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({ successorAdminId, updatedAt: new Date() })
      .where(eq(groups.id, groupId));
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.successor_designated',
      metadata: { groupId },
    });
  });
}

export async function clearSuccessor(
  db: Database,
  actorId: string,
  groupId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);
  await db.transaction(async (tx) => {
    await tx
      .update(groups)
      .set({ successorAdminId: null, updatedAt: new Date() })
      .where(eq(groups.id, groupId));
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.successor_cleared',
      metadata: { groupId },
    });
  });
}

/**
 * Account-deletion hook: for each active group the user owns, transfer to
 * the designated successor if they are still an admin member; otherwise
 * archive the group — always, even when other admins exist.
 */
export async function handleOwnerDeletion(
  db: Database,
  userId: string,
): Promise<void> {
  const owned = await db
    .select()
    .from(groups)
    .where(and(eq(groups.ownerId, userId), eq(groups.status, 'active')));

  for (const group of owned) {
    let successorValid = false;
    if (group.successorAdminId) {
      const membership = await getMembership(
        db,
        group.id,
        group.successorAdminId,
      );
      successorValid = membership?.role === 'admin';
    }

    if (successorValid && group.successorAdminId) {
      await db
        .update(groups)
        .set({
          ownerId: group.successorAdminId,
          successorAdminId: null,
          updatedAt: new Date(),
        })
        .where(eq(groups.id, group.id));
      await db
        .update(groupMemberships)
        .set({ role: 'owner' })
        .where(
          and(
            eq(groupMemberships.groupId, group.id),
            eq(groupMemberships.userId, group.successorAdminId),
          ),
        );
      await writeAuditEvent(db, {
        userId: null,
        eventType: 'group.ownership_transferred',
        metadata: { groupId: group.id, reason: 'owner_account_deleted' },
      });
    } else {
      await db
        .update(groups)
        .set({
          status: 'archived',
          archivedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(groups.id, group.id));
      await writeAuditEvent(db, {
        userId: null,
        eventType: 'group.archived',
        metadata: { groupId: group.id, reason: 'owner_account_deleted' },
      });
    }
  }
}

// ─── Invitations ─────────────────────────────────────────────────────────

/**
 * In-app invitations are friends-only by default (decision). All block
 * directions are enforced: inviter–invitee blocks silently fail, and
 * invitees prevented by rule 4 (blocked by any owner/admin) fail the same
 * way. Errors are indistinguishable.
 */
export async function inviteMember(
  db: Database,
  actorId: string,
  groupId: string,
  inviteeId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner', 'admin']);

  if (inviteeId === actorId) {
    throw new RelationshipError('invalid', 'You are already in this group.');
  }
  if (await getMembership(db, groupId, inviteeId)) {
    throw new RelationshipError(
      'conflict',
      'That person is already a member of this group.',
    );
  }
  if (!(await areFriends(db, actorId, inviteeId))) {
    throw new RelationshipError(
      'invalid',
      'You can only invite people you are friends with.',
    );
  }
  if (await isBlockedEitherDirection(db, actorId, inviteeId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  if (await isJoinPrevented(db, inviteeId, groupId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }

  const pending = await db
    .select({ id: groupInvitations.id })
    .from(groupInvitations)
    .where(
      and(
        eq(groupInvitations.groupId, groupId),
        eq(groupInvitations.inviteeId, inviteeId),
        eq(groupInvitations.status, 'pending'),
      ),
    )
    .limit(1);
  if (pending.length > 0) {
    throw new RelationshipError(
      'conflict',
      'That person already has a pending invitation.',
    );
  }

  await db.transaction(async (tx) => {
    await tx.insert(groupInvitations).values({
      groupId,
      inviterId: actorId,
      inviteeId,
      status: 'pending',
    });
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.member_invited',
      metadata: { groupId },
    });
  });
}

export async function respondToInvitation(
  db: Database,
  userId: string,
  invitationId: string,
  accept: boolean,
): Promise<void> {
  const rows = await db
    .select()
    .from(groupInvitations)
    .where(
      and(
        eq(groupInvitations.id, invitationId),
        eq(groupInvitations.inviteeId, userId),
        eq(groupInvitations.status, 'pending'),
      ),
    )
    .limit(1);
  const invitation = rows[0];
  if (!invitation) {
    throw new RelationshipError(
      'not_found',
      'That invitation is no longer available.',
    );
  }

  const group = await getActiveGroup(db, invitation.groupId);
  if (!group) {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }

  if (accept) {
    // Re-check prevention at acceptance time — blocks may have changed
    // since the invitation was sent. Failure is indistinguishable.
    if (await isJoinPrevented(db, userId, invitation.groupId)) {
      throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
    }
    await db.transaction(async (tx) => {
      await tx
        .update(groupInvitations)
        .set({ status: 'accepted', respondedAt: new Date() })
        .where(eq(groupInvitations.id, invitation.id));
      await tx
        .insert(groupMemberships)
        .values({ groupId: invitation.groupId, userId, role: 'member' })
        .onConflictDoNothing();
      await writeAuditEvent(tx as never, {
        userId,
        eventType: 'group.invitation_accepted',
        metadata: { groupId: invitation.groupId },
      });
    });
  } else {
    await db.transaction(async (tx) => {
      await tx
        .update(groupInvitations)
        .set({ status: 'declined', respondedAt: new Date() })
        .where(eq(groupInvitations.id, invitation.id));
      await writeAuditEvent(tx as never, {
        userId,
        eventType: 'group.invitation_declined',
        metadata: { groupId: invitation.groupId },
      });
    });
  }
}

export async function cancelInvitation(
  db: Database,
  actorId: string,
  invitationId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(groupInvitations)
    .where(
      and(
        eq(groupInvitations.id, invitationId),
        eq(groupInvitations.status, 'pending'),
      ),
    )
    .limit(1);
  const invitation = rows[0];
  if (!invitation) {
    throw new RelationshipError(
      'not_found',
      'That invitation is no longer available.',
    );
  }
  // The inviter or any owner/admin may cancel.
  if (invitation.inviterId !== actorId) {
    await requireRole(db, invitation.groupId, actorId, ['owner', 'admin']);
  }
  await db.transaction(async (tx) => {
    await tx
      .update(groupInvitations)
      .set({ status: 'cancelled', respondedAt: new Date() })
      .where(eq(groupInvitations.id, invitation.id));
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.invitation_cancelled',
      metadata: { groupId: invitation.groupId },
    });
  });
}

// ─── Joining ─────────────────────────────────────────────────────────────

/**
 * Public groups join instantly; private-searchable groups create a join
 * request. Join prevention (rule 4) fails indistinguishably with group
 * unavailability — the same error as nonexistent or archived groups.
 */
export async function joinGroup(
  db: Database,
  userId: string,
  groupId: string,
): Promise<{ outcome: 'joined' | 'requested' }> {
  const group = await requireActiveGroup(db, groupId);
  if (group.visibility === 'invite_only') {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }
  if (await getMembership(db, groupId, userId)) {
    throw new RelationshipError(
      'conflict',
      'You are already a member of this group.',
    );
  }
  if (await isJoinPrevented(db, userId, groupId)) {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }

  if (group.visibility === 'public') {
    await db.transaction(async (tx) => {
      await tx
        .insert(groupMemberships)
        .values({ groupId, userId, role: 'member' })
        .onConflictDoNothing();
      await writeAuditEvent(tx as never, {
        userId,
        eventType: 'group.member_joined',
        metadata: { groupId, via: 'public_join' },
      });
    });
    return { outcome: 'joined' };
  }

  const pending = await db
    .select({ id: groupJoinRequests.id })
    .from(groupJoinRequests)
    .where(
      and(
        eq(groupJoinRequests.groupId, groupId),
        eq(groupJoinRequests.userId, userId),
        eq(groupJoinRequests.status, 'pending'),
      ),
    )
    .limit(1);
  if (pending.length > 0) {
    throw new RelationshipError(
      'conflict',
      'You already have a pending join request.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(groupJoinRequests)
      .values({ groupId, userId, status: 'pending' });
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'group.join_requested',
      metadata: { groupId },
    });
  });
  return { outcome: 'requested' };
}

export async function reviewJoinRequest(
  db: Database,
  actorId: string,
  requestId: string,
  approve: boolean,
): Promise<void> {
  const rows = await db
    .select()
    .from(groupJoinRequests)
    .where(
      and(
        eq(groupJoinRequests.id, requestId),
        eq(groupJoinRequests.status, 'pending'),
      ),
    )
    .limit(1);
  const request = rows[0];
  if (!request) {
    throw new RelationshipError(
      'not_found',
      'That join request is no longer available.',
    );
  }
  await requireRole(db, request.groupId, actorId, ['owner', 'admin']);

  if (approve) {
    if (await isJoinPrevented(db, request.userId, request.groupId)) {
      // Indistinguishable: treat as a denial rather than revealing why.
      await db.transaction(async (tx) => {
        await tx
          .update(groupJoinRequests)
          .set({ status: 'denied', respondedAt: new Date() })
          .where(eq(groupJoinRequests.id, request.id));
        await writeAuditEvent(tx as never, {
          userId: actorId,
          eventType: 'group.join_request_denied',
          metadata: { groupId: request.groupId },
        });
      });
      return;
    }
    await db.transaction(async (tx) => {
      await tx
        .update(groupJoinRequests)
        .set({ status: 'approved', respondedAt: new Date() })
        .where(eq(groupJoinRequests.id, request.id));
      await tx
        .insert(groupMemberships)
        .values({
          groupId: request.groupId,
          userId: request.userId,
          role: 'member',
        })
        .onConflictDoNothing();
      await writeAuditEvent(tx as never, {
        userId: actorId,
        eventType: 'group.join_request_approved',
        metadata: { groupId: request.groupId },
      });
    });
  } else {
    await db.transaction(async (tx) => {
      await tx
        .update(groupJoinRequests)
        .set({ status: 'denied', respondedAt: new Date() })
        .where(eq(groupJoinRequests.id, request.id));
      await writeAuditEvent(tx as never, {
        userId: actorId,
        eventType: 'group.join_request_denied',
        metadata: { groupId: request.groupId },
      });
    });
  }
}

export async function cancelJoinRequest(
  db: Database,
  userId: string,
  groupId: string,
): Promise<void> {
  await db
    .update(groupJoinRequests)
    .set({ status: 'cancelled', respondedAt: new Date() })
    .where(
      and(
        eq(groupJoinRequests.groupId, groupId),
        eq(groupJoinRequests.userId, userId),
        eq(groupJoinRequests.status, 'pending'),
      ),
    );
}

// ─── Membership management ───────────────────────────────────────────────

/**
 * Owners may not leave — they must transfer or archive first, so groups
 * are never orphaned. Leaving auto-clears a stale successor designation.
 */
export async function leaveGroup(
  db: Database,
  userId: string,
  groupId: string,
): Promise<void> {
  const membership = await requireMembership(db, groupId, userId);
  if (membership.role === 'owner') {
    throw new RelationshipError(
      'conflict',
      'Owners cannot leave. Transfer ownership or archive the group first.',
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, userId),
        ),
      );
    await clearSuccessorIfStale(tx as never, groupId, userId);
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'group.member_left',
      metadata: { groupId },
    });
  });
}

/**
 * Rule 5: removal authority is unaffected by blocks. Owners can remove
 * admins and members; admins can remove non-admin members only. Removal
 * auto-clears a stale successor designation.
 */
export async function removeMember(
  db: Database,
  actorId: string,
  groupId: string,
  targetUserId: string,
): Promise<void> {
  await requireActiveGroup(db, groupId);
  const actorMembership = await requireRole(db, groupId, actorId, [
    'owner',
    'admin',
  ]);
  const target = await getMembership(db, groupId, targetUserId);
  if (!target) {
    throw new RelationshipError(
      'not_found',
      'That person is not a member of this group.',
    );
  }
  if (target.role === 'owner') {
    throw new RelationshipError('forbidden', 'The owner cannot be removed.');
  }
  if (actorMembership.role === 'admin' && target.role !== 'member') {
    throw new RelationshipError(
      'forbidden',
      'Admins can only remove members, not other admins.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, targetUserId),
        ),
      );
    await clearSuccessorIfStale(tx as never, groupId, targetUserId);
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.member_removed',
      metadata: { groupId },
    });
  });
}

export async function changeRole(
  db: Database,
  actorId: string,
  groupId: string,
  targetUserId: string,
  role: 'admin' | 'member',
): Promise<void> {
  await requireActiveGroup(db, groupId);
  await requireRole(db, groupId, actorId, ['owner']);
  const target = await getMembership(db, groupId, targetUserId);
  if (!target) {
    throw new RelationshipError(
      'not_found',
      'That person is not a member of this group.',
    );
  }
  if (target.role === 'owner') {
    throw new RelationshipError('invalid', 'Use ownership transfer instead.');
  }

  await db.transaction(async (tx) => {
    await tx
      .update(groupMemberships)
      .set({ role })
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, targetUserId),
        ),
      );
    if (role === 'member') {
      await clearSuccessorIfStale(tx as never, groupId, targetUserId);
    }
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.role_changed',
      metadata: { groupId, role },
    });
  });
}

// ─── Invite links ────────────────────────────────────────────────────────

function generateInviteLinkCode(): string {
  let code = '';
  for (let index = 0; index < 12; index += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export async function createInviteLink(
  db: Database,
  actorId: string,
  groupId: string,
) {
  const group = await requireActiveGroup(db, groupId);
  if (!group.inviteLinksEnabled) {
    throw new RelationshipError(
      'forbidden',
      'Invite links are not enabled for this group.',
    );
  }
  const membership = await requireMembership(db, groupId, actorId);
  if (!roleAtLeast(membership.role, group.inviteLinkMinRole)) {
    throw new RelationshipError(
      'forbidden',
      'Your role cannot create invite links for this group.',
    );
  }

  const expiresAt = new Date(
    Date.now() + INVITE_LINK_VALIDITY_HOURS * 60 * 60 * 1000,
  );
  return db.transaction(async (tx) => {
    const [link] = await tx
      .insert(groupInviteLinks)
      .values({
        groupId,
        creatorId: actorId,
        code: generateInviteLinkCode(),
        expiresAt,
      })
      .returning();
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.invite_link_created',
      metadata: { groupId },
    });
    return link;
  });
}

export async function revokeInviteLink(
  db: Database,
  actorId: string,
  linkId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(groupInviteLinks)
    .where(eq(groupInviteLinks.id, linkId))
    .limit(1);
  const link = rows[0];
  if (!link) {
    throw new RelationshipError(
      'not_found',
      'That invite link is no longer available.',
    );
  }
  if (link.creatorId !== actorId) {
    await requireRole(db, link.groupId, actorId, ['owner', 'admin']);
  }
  await db.transaction(async (tx) => {
    await tx
      .update(groupInviteLinks)
      .set({ revokedAt: new Date() })
      .where(eq(groupInviteLinks.id, linkId));
    await writeAuditEvent(tx as never, {
      userId: actorId,
      eventType: 'group.invite_link_revoked',
      metadata: { groupId: link.groupId },
    });
  });
}

/**
 * Redeeming a link joins the group. Join prevention fails
 * indistinguishably with an invalid or expired link.
 */
export async function redeemInviteLink(
  db: Database,
  userId: string,
  rawCode: string,
): Promise<{ groupId: string }> {
  const code = rawCode.trim().toUpperCase();
  const rows = await db
    .select()
    .from(groupInviteLinks)
    .where(eq(groupInviteLinks.code, code))
    .limit(1);
  const link = rows[0];

  const now = new Date();
  if (!link || link.revokedAt || link.expiresAt <= now) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  const group = await getActiveGroup(db, link.groupId);
  if (!group) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  if (await getMembership(db, link.groupId, userId)) {
    return { groupId: link.groupId };
  }
  if (await isJoinPrevented(db, userId, link.groupId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(groupMemberships)
      .values({ groupId: link.groupId, userId, role: 'member' })
      .onConflictDoNothing();
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'group.invite_link_redeemed',
      metadata: { groupId: link.groupId },
    });
  });
  return { groupId: link.groupId };
}

// ─── Queries ─────────────────────────────────────────────────────────────

export async function listMyGroups(db: Database, userId: string) {
  const rows = await db
    .select({
      groupId: groupMemberships.groupId,
      role: groupMemberships.role,
      joinedAt: groupMemberships.joinedAt,
      name: groups.name,
      description: groups.description,
      visibility: groups.visibility,
      status: groups.status,
      ownerId: groups.ownerId,
    })
    .from(groupMemberships)
    .innerJoin(groups, eq(groups.id, groupMemberships.groupId))
    .where(eq(groupMemberships.userId, userId));

  if (rows.length === 0) {
    return [];
  }
  const counts = await db
    .select({
      groupId: groupMemberships.groupId,
      count: sql<number>`count(*)::int`,
    })
    .from(groupMemberships)
    .where(
      inArray(
        groupMemberships.groupId,
        rows.map((row) => row.groupId),
      ),
    )
    .groupBy(groupMemberships.groupId);
  const countMap = new Map(counts.map((row) => [row.groupId, row.count]));

  return rows.map((row) => ({
    ...row,
    memberCount: countMap.get(row.groupId) ?? 0,
  }));
}

export interface GroupMemberView {
  userId: string;
  displayName: string;
  role: GroupRole;
  joinedAt: Date;
}

/**
 * Group detail for a member viewer, applying the governance-exception
 * visibility rules: owners/admins see all members; members always see
 * governance role-holders; peer members in a block relationship are
 * invisible to each other. Counts are aggregate and block-independent.
 */
export async function getGroupDetailForMember(
  db: Database,
  viewerId: string,
  groupId: string,
) {
  const viewerMembership = await requireMembership(db, groupId, viewerId);
  const [group] = await db
    .select()
    .from(groups)
    .where(eq(groups.id, groupId))
    .limit(1);
  if (!group) {
    throw new RelationshipError('not_found', GROUP_UNAVAILABLE);
  }

  const members = await db
    .select()
    .from(groupMemberships)
    .where(eq(groupMemberships.groupId, groupId));

  const memberIds = members.map((row) => row.userId);
  const pairs = await getBlockPairsInvolving(db, [viewerId, ...memberIds]);
  const names = await displayNames(db, memberIds);

  const visibleMembers: GroupMemberView[] = members
    .filter((member) => {
      if (member.userId === viewerId) {
        return true;
      }
      const blocked = pairIsBlocked(pairs, viewerId, member.userId);
      return canViewerSeeMemberInGroup(
        viewerMembership.role,
        member.role,
        blocked,
      );
    })
    .map((member) => ({
      userId: member.userId,
      displayName: names.get(member.userId) ?? 'Unknown user',
      role: member.role,
      joinedAt: member.joinedAt,
    }));

  return {
    group,
    viewerRole: viewerMembership.role,
    members: visibleMembers,
    memberCount: members.length,
  };
}

/**
 * Non-member discovery view: name, description, member count only.
 * Invite-only groups never appear; archived groups never appear.
 */
export async function searchGroups(
  db: Database,
  viewerId: string,
  query: string,
) {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return [];
  }
  const pattern = `%${trimmed.replaceAll('%', '').replaceAll('_', '')}%`;
  const rows = await db
    .select({
      id: groups.id,
      name: groups.name,
      description: groups.description,
      visibility: groups.visibility,
    })
    .from(groups)
    .where(
      and(
        eq(groups.status, 'active'),
        ne(groups.visibility, 'invite_only'),
        or(ilike(groups.name, pattern), ilike(groups.description, pattern)),
      ),
    )
    .limit(25);

  if (rows.length === 0) {
    return [];
  }

  const counts = await db
    .select({
      groupId: groupMemberships.groupId,
      count: sql<number>`count(*)::int`,
    })
    .from(groupMemberships)
    .where(
      inArray(
        groupMemberships.groupId,
        rows.map((row) => row.id),
      ),
    )
    .groupBy(groupMemberships.groupId);
  const countMap = new Map(counts.map((row) => [row.groupId, row.count]));

  const memberships = await db
    .select({ groupId: groupMemberships.groupId })
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.userId, viewerId),
        inArray(
          groupMemberships.groupId,
          rows.map((row) => row.id),
        ),
      ),
    );
  const memberOf = new Set(memberships.map((row) => row.groupId));

  return rows.map((row) => ({
    ...row,
    memberCount: countMap.get(row.id) ?? 0,
    alreadyMember: memberOf.has(row.id),
  }));
}

export async function listInvitationsForUser(db: Database, userId: string) {
  const rows = await db
    .select({
      id: groupInvitations.id,
      groupId: groupInvitations.groupId,
      inviterId: groupInvitations.inviterId,
      createdAt: groupInvitations.createdAt,
      groupName: groups.name,
    })
    .from(groupInvitations)
    .innerJoin(groups, eq(groups.id, groupInvitations.groupId))
    .where(
      and(
        eq(groupInvitations.inviteeId, userId),
        eq(groupInvitations.status, 'pending'),
        eq(groups.status, 'active'),
      ),
    );
  const names = await displayNames(
    db,
    rows.map((row) => row.inviterId),
  );
  return rows.map((row) => ({
    ...row,
    inviterDisplayName: names.get(row.inviterId) ?? 'Unknown user',
  }));
}

export async function listPendingInvitationsForGroup(
  db: Database,
  groupId: string,
) {
  const rows = await db
    .select()
    .from(groupInvitations)
    .where(
      and(
        eq(groupInvitations.groupId, groupId),
        eq(groupInvitations.status, 'pending'),
      ),
    );
  const names = await displayNames(
    db,
    rows.flatMap((row) => [row.inviterId, row.inviteeId]),
  );
  return rows.map((row) => ({
    ...row,
    inviterDisplayName: names.get(row.inviterId) ?? 'Unknown user',
    inviteeDisplayName: names.get(row.inviteeId) ?? 'Unknown user',
  }));
}

/**
 * Approval queue: requests from users in a block relationship with any
 * owner/admin are hidden (rule 4), so reviewers never see them.
 */
export async function listJoinRequestQueue(db: Database, groupId: string) {
  const rows = await db
    .select()
    .from(groupJoinRequests)
    .where(
      and(
        eq(groupJoinRequests.groupId, groupId),
        eq(groupJoinRequests.status, 'pending'),
      ),
    );
  if (rows.length === 0) {
    return [];
  }
  const visibleRequesterIds = await filterJoinRequestsForGovernance(
    db,
    groupId,
    rows.map((row) => row.userId),
  );
  const visible = rows.filter((row) => visibleRequesterIds.has(row.userId));
  const names = await displayNames(
    db,
    visible.map((row) => row.userId),
  );
  return visible.map((row) => ({
    ...row,
    displayName: names.get(row.userId) ?? 'Unknown user',
  }));
}

export async function listActiveInviteLinks(db: Database, groupId: string) {
  return db
    .select()
    .from(groupInviteLinks)
    .where(
      and(
        eq(groupInviteLinks.groupId, groupId),
        isNull(groupInviteLinks.revokedAt),
        gt(groupInviteLinks.expiresAt, new Date()),
      ),
    );
}

/** Invite-link landing view: safe non-member preview, count only. */
export async function getInviteLinkPreview(db: Database, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const rows = await db
    .select()
    .from(groupInviteLinks)
    .where(eq(groupInviteLinks.code, code))
    .limit(1);
  const link = rows[0];
  const now = new Date();
  if (!link || link.revokedAt || link.expiresAt <= now) {
    return null;
  }
  const group = await getActiveGroup(db, link.groupId);
  if (!group) {
    return null;
  }
  const counts = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(groupMemberships)
    .where(eq(groupMemberships.groupId, group.id));
  return {
    groupId: group.id,
    name: group.name,
    description: group.description,
    memberCount: counts[0]?.count ?? 0,
  };
}

export async function getSuccessorDesignation(db: Database, groupId: string) {
  const [group] = await db
    .select({ successorAdminId: groups.successorAdminId })
    .from(groups)
    .where(eq(groups.id, groupId))
    .limit(1);
  if (!group?.successorAdminId) {
    return null;
  }
  const names = await displayNames(db, [group.successorAdminId]);
  return {
    userId: group.successorAdminId,
    displayName: names.get(group.successorAdminId) ?? 'Unknown user',
  };
}
