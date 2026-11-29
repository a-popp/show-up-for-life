import { and, eq, inArray, or } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import {
  groupMemberships,
  groups,
  userBlocks,
  type GroupRole,
} from '@/server/db/schema';

/**
 * Central block-enforcement helpers implementing the governance-exception
 * semantics (docs/product/block-enforcement.md):
 *
 * 1. Contact pathways — no exceptions, ever.
 * 2. Peer invisibility — members never see members they are in a block
 *    relationship with (either direction), unless rule 3 applies.
 * 3. Governance visibility exception — inside a group, owners/admins are
 *    always visible to all members as role-holders, and owners/admins
 *    always see all members. Moderation attribution is never hidden.
 * 4. Join prevention — joining fails indistinguishably when a block exists
 *    in either direction between the joiner and the group's owner/admins.
 * 5. Removal authority is unaffected by blocks.
 * 6. Nothing is ever revealed — no UI, error, absence, or count discloses
 *    that a block exists.
 *
 * Event-attendance contract for Phase 03+: when a blocking user and a user
 * they are in a block relationship with are both confirmed attending the
 * same event, the blocking user sees a non-identifying warning (count
 * only, never identity). `countBlockedAttendees` is the enforcement
 * primitive consuming modules must use.
 */

export async function isBlockedEitherDirection(
  db: Database,
  userAId: string,
  userBId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: userBlocks.id })
    .from(userBlocks)
    .where(
      or(
        and(
          eq(userBlocks.blockerId, userAId),
          eq(userBlocks.blockedId, userBId),
        ),
        and(
          eq(userBlocks.blockerId, userBId),
          eq(userBlocks.blockedId, userAId),
        ),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * All user ids in a block relationship with `userId`, either direction.
 */
export async function getBlockedUserIds(
  db: Database,
  userId: string,
): Promise<Set<string>> {
  const rows = await db
    .select()
    .from(userBlocks)
    .where(
      or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)),
    );
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.blockerId === userId ? row.blockedId : row.blockerId);
  }
  return ids;
}

/**
 * Block pairs touching any of the given users — used for bulk filtering
 * (member lists, join queues) without N+1 queries.
 */
export async function getBlockPairsInvolving(
  db: Database,
  userIds: string[],
): Promise<Array<{ blockerId: string; blockedId: string }>> {
  if (userIds.length === 0) {
    return [];
  }
  return db
    .select({
      blockerId: userBlocks.blockerId,
      blockedId: userBlocks.blockedId,
    })
    .from(userBlocks)
    .where(
      or(
        inArray(userBlocks.blockerId, userIds),
        inArray(userBlocks.blockedId, userIds),
      ),
    );
}

export function pairIsBlocked(
  pairs: Array<{ blockerId: string; blockedId: string }>,
  userAId: string,
  userBId: string,
): boolean {
  return pairs.some(
    (pair) =>
      (pair.blockerId === userAId && pair.blockedId === userBId) ||
      (pair.blockerId === userBId && pair.blockedId === userAId),
  );
}

function isGovernanceRole(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

/**
 * Rules 2/3 as a pure function: whether `viewer` sees `target` inside a
 * shared group. Governance visibility is symmetric for role-holders:
 * governance viewers see everyone; everyone sees governance role-holders.
 */
export function canViewerSeeMemberInGroup(
  viewerRole: GroupRole,
  targetRole: GroupRole,
  blockedEitherDirection: boolean,
): boolean {
  if (!blockedEitherDirection) {
    return true;
  }
  if (isGovernanceRole(viewerRole) || isGovernanceRole(targetRole)) {
    return true;
  }
  return false;
}

export async function getMembership(
  db: Database,
  groupId: string,
  userId: string,
) {
  const rows = await db
    .select()
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.groupId, groupId),
        eq(groupMemberships.userId, userId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/**
 * User ids of the group's owner and admins — the governance boundary for
 * join prevention (rule 4).
 */
export async function getGroupGovernanceUserIds(
  db: Database,
  groupId: string,
): Promise<string[]> {
  const rows = await db
    .select({ userId: groupMemberships.userId })
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.groupId, groupId),
        inArray(groupMemberships.role, ['owner', 'admin']),
      ),
    );
  return rows.map((row) => row.userId);
}

/**
 * Rule 4: joining is prevented when a block exists in either direction
 * between the joiner and any owner/admin of the group.
 */
export async function isJoinPrevented(
  db: Database,
  userId: string,
  groupId: string,
): Promise<boolean> {
  const governanceIds = await getGroupGovernanceUserIds(db, groupId);
  if (governanceIds.length === 0) {
    return false;
  }
  const rows = await db
    .select({ id: userBlocks.id })
    .from(userBlocks)
    .where(
      or(
        and(
          eq(userBlocks.blockerId, userId),
          inArray(userBlocks.blockedId, governanceIds),
        ),
        and(
          inArray(userBlocks.blockerId, governanceIds),
          eq(userBlocks.blockedId, userId),
        ),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Whether a join request is visible in the approval queue to a given
 * owner/admin reviewer: hidden when a block exists in either direction
 * between the requester and any owner/admin of the group (rule 4).
 */
export async function filterJoinRequestsForGovernance(
  db: Database,
  groupId: string,
  requesterIds: string[],
): Promise<Set<string>> {
  const visible = new Set(requesterIds);
  if (requesterIds.length === 0) {
    return visible;
  }
  const governanceIds = await getGroupGovernanceUserIds(db, groupId);
  if (governanceIds.length === 0) {
    return visible;
  }
  const pairs = await getBlockPairsInvolving(db, [
    ...governanceIds,
    ...requesterIds,
  ]);
  for (const requesterId of requesterIds) {
    for (const governanceId of governanceIds) {
      if (pairIsBlocked(pairs, requesterId, governanceId)) {
        visible.delete(requesterId);
        break;
      }
    }
  }
  return visible;
}

/**
 * Event-attendance warning primitive (contract for Phase 03+): the count
 * of attendees a user is in a block relationship with. Consumers must
 * surface the count only — never which attendees.
 */
export function countBlockedAttendees(
  attendeeUserIds: readonly string[],
  blockedEitherDirectionIds: ReadonlySet<string>,
): number {
  return attendeeUserIds.filter((id) => blockedEitherDirectionIds.has(id))
    .length;
}

/** Role hierarchy for invite-link creation permission. */
export function roleAtLeast(role: GroupRole, minimum: GroupRole): boolean {
  const rank: Record<GroupRole, number> = { owner: 3, admin: 2, member: 1 };
  return rank[role] >= rank[minimum];
}

export async function getActiveGroup(db: Database, groupId: string) {
  const rows = await db
    .select()
    .from(groups)
    .where(and(eq(groups.id, groupId), eq(groups.status, 'active')))
    .limit(1);
  return rows[0] ?? null;
}
