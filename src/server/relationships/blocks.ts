import { and, eq, inArray, or } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  friendRequests,
  friendships,
  groupInvitations,
  groupMemberships,
  groups,
  user,
  userBlocks,
} from '@/server/db/schema';
import { canonicalPair } from '@/server/relationships/friends';
import { RelationshipError } from '@/server/relationships/errors';
import type { GroupRole } from '@/server/db/schema';

function isGovernanceRole(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

export interface GovernanceConflict {
  groupId: string;
  groupName: string;
  blockerRole: GroupRole;
  targetRole: GroupRole;
}

/**
 * Groups where blocking `targetId` creates a governance entanglement for
 * `blockerId`: either the blocker governs a group the target belongs to,
 * or the target governs a group the blocker belongs to. Plain
 * member–member overlap is deliberately excluded (decision: governance
 * conflicts only). Only active groups are relevant.
 *
 * This powers the block-time warning. It only uses information the
 * blocker already legitimately has access to (their own memberships and
 * role-holder visibility), so it reveals nothing new — rule 6 preserved.
 */
export async function getGovernanceConflicts(
  db: Database,
  blockerId: string,
  targetId: string,
): Promise<GovernanceConflict[]> {
  const memberships = await db
    .select({
      groupId: groupMemberships.groupId,
      userId: groupMemberships.userId,
      role: groupMemberships.role,
    })
    .from(groupMemberships)
    .innerJoin(groups, eq(groups.id, groupMemberships.groupId))
    .where(
      and(
        inArray(groupMemberships.userId, [blockerId, targetId]),
        eq(groups.status, 'active'),
      ),
    );

  const blockerGroups = new Map(
    memberships
      .filter((row) => row.userId === blockerId)
      .map((row) => [row.groupId, row.role]),
  );
  const targetGroups = new Map(
    memberships
      .filter((row) => row.userId === targetId)
      .map((row) => [row.groupId, row.role]),
  );

  const sharedGroupIds = [...blockerGroups.keys()].filter((groupId) =>
    targetGroups.has(groupId),
  );
  if (sharedGroupIds.length === 0) {
    return [];
  }

  const groupRows = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(inArray(groups.id, sharedGroupIds));
  const names = new Map(groupRows.map((row) => [row.id, row.name]));

  const conflicts: GovernanceConflict[] = [];
  for (const groupId of sharedGroupIds) {
    const blockerRole = blockerGroups.get(groupId);
    const targetRole = targetGroups.get(groupId);
    if (!blockerRole || !targetRole) {
      continue;
    }
    if (isGovernanceRole(blockerRole) || isGovernanceRole(targetRole)) {
      conflicts.push({
        groupId,
        groupName: names.get(groupId) ?? 'Unknown group',
        blockerRole,
        targetRole,
      });
    }
  }
  return conflicts;
}

/**
 * Blocking is silent and invisible to the blocked user. Transactionally:
 * removes any friendship, cancels pending friend requests in both
 * directions, cancels pending group invitations between the pair, and
 * records the block. Existing shared-group memberships are unaffected —
 * the governance exception governs visibility there.
 */
export async function blockUser(
  db: Database,
  blockerId: string,
  blockedId: string,
): Promise<{ conflicts: GovernanceConflict[] }> {
  if (blockerId === blockedId) {
    throw new RelationshipError('invalid', 'You cannot block yourself.');
  }
  const targetRows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, blockedId))
    .limit(1);
  if (targetRows.length === 0) {
    throw new RelationshipError('not_found', 'That person is not available.');
  }

  const existing = await db
    .select({ id: userBlocks.id })
    .from(userBlocks)
    .where(
      and(
        eq(userBlocks.blockerId, blockerId),
        eq(userBlocks.blockedId, blockedId),
      ),
    )
    .limit(1);
  if (existing.length > 0) {
    return { conflicts: [] };
  }

  const conflicts = await getGovernanceConflicts(db, blockerId, blockedId);
  const pair = canonicalPair(blockerId, blockedId);

  await db.transaction(async (tx) => {
    await tx.insert(userBlocks).values({ blockerId, blockedId });

    await tx
      .delete(friendships)
      .where(
        and(
          eq(friendships.userAId, pair.userAId),
          eq(friendships.userBId, pair.userBId),
        ),
      );

    await tx
      .update(friendRequests)
      .set({ status: 'cancelled', respondedAt: new Date() })
      .where(
        and(
          eq(friendRequests.status, 'pending'),
          or(
            and(
              eq(friendRequests.senderId, blockerId),
              eq(friendRequests.recipientId, blockedId),
            ),
            and(
              eq(friendRequests.senderId, blockedId),
              eq(friendRequests.recipientId, blockerId),
            ),
          ),
        ),
      );

    await tx
      .update(groupInvitations)
      .set({ status: 'cancelled', respondedAt: new Date() })
      .where(
        and(
          eq(groupInvitations.status, 'pending'),
          or(
            and(
              eq(groupInvitations.inviterId, blockerId),
              eq(groupInvitations.inviteeId, blockedId),
            ),
            and(
              eq(groupInvitations.inviterId, blockedId),
              eq(groupInvitations.inviteeId, blockerId),
            ),
          ),
        ),
      );

    await writeAuditEvent(tx as never, {
      userId: blockerId,
      eventType: 'block.created',
    });
  });

  return { conflicts };
}

/**
 * Unblocking removes the block row only. Friendships and requests are not
 * restored — reconnection requires a fresh consent signal from both sides.
 */
export async function unblockUser(
  db: Database,
  blockerId: string,
  blockedId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerId, blockerId),
          eq(userBlocks.blockedId, blockedId),
        ),
      );
    await writeAuditEvent(tx as never, {
      userId: blockerId,
      eventType: 'block.removed',
    });
  });
}

export async function listBlockedUsers(db: Database, blockerId: string) {
  const rows = await db
    .select()
    .from(userBlocks)
    .where(eq(userBlocks.blockerId, blockerId));
  if (rows.length === 0) {
    return [];
  }
  const users = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      inArray(
        user.id,
        rows.map((row) => row.blockedId),
      ),
    );
  const names = new Map(users.map((row) => [row.id, row.name]));
  return rows.map((row) => ({
    userId: row.blockedId,
    displayName: names.get(row.blockedId) ?? 'Unknown user',
    blockedAt: row.createdAt,
  }));
}
