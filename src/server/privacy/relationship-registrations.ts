import { eq, or } from 'drizzle-orm';
import {
  friendCodes,
  friendRequests,
  friendships,
  groupInvitations,
  groupInviteLinks,
  groupJoinRequests,
  groupMemberships,
  groups,
  userBlocks,
  userContactSettings,
} from '@/server/db/schema';
import { registerDataOwner } from '@/server/privacy/registry';
import { handleOwnerDeletion } from '@/server/relationships/groups';

/**
 * Relationship and group data owners. Most rows cascade with the user
 * row; the exception is owned groups, which are transferred to a valid
 * designated successor or archived — never orphaned and never silently
 * deleted out from under their members.
 */

registerDataOwner({
  name: 'friendships',
  exportData: async (db, userId) =>
    db
      .select()
      .from(friendships)
      .where(
        or(eq(friendships.userAId, userId), eq(friendships.userBId, userId)),
      ),
});

registerDataOwner({
  name: 'friend_requests',
  exportData: async (db, userId) =>
    db
      .select()
      .from(friendRequests)
      .where(
        or(
          eq(friendRequests.senderId, userId),
          eq(friendRequests.recipientId, userId),
        ),
      ),
});

registerDataOwner({
  name: 'friend_codes',
  exportData: async (db, userId) => {
    // Codes themselves are secrets-in-transit; metadata only.
    const rows = await db
      .select({
        id: friendCodes.id,
        createdAt: friendCodes.createdAt,
        expiresAt: friendCodes.expiresAt,
        revokedAt: friendCodes.revokedAt,
      })
      .from(friendCodes)
      .where(eq(friendCodes.userId, userId));
    return rows;
  },
});

registerDataOwner({
  name: 'blocks',
  exportData: async (db, userId) =>
    db.select().from(userBlocks).where(eq(userBlocks.blockerId, userId)),
});

registerDataOwner({
  name: 'contact_settings',
  exportData: async (db, userId) =>
    db
      .select()
      .from(userContactSettings)
      .where(eq(userContactSettings.userId, userId)),
});

registerDataOwner({
  name: 'groups',
  exportData: async (db, userId) => {
    const owned = await db
      .select()
      .from(groups)
      .where(eq(groups.ownerId, userId));
    const memberships = await db
      .select()
      .from(groupMemberships)
      .where(eq(groupMemberships.userId, userId));
    const invitations = await db
      .select()
      .from(groupInvitations)
      .where(
        or(
          eq(groupInvitations.inviterId, userId),
          eq(groupInvitations.inviteeId, userId),
        ),
      );
    const joinRequests = await db
      .select()
      .from(groupJoinRequests)
      .where(eq(groupJoinRequests.userId, userId));
    const inviteLinks = await db
      .select({
        id: groupInviteLinks.id,
        groupId: groupInviteLinks.groupId,
        createdAt: groupInviteLinks.createdAt,
        expiresAt: groupInviteLinks.expiresAt,
        revokedAt: groupInviteLinks.revokedAt,
      })
      .from(groupInviteLinks)
      .where(eq(groupInviteLinks.creatorId, userId));
    return { owned, memberships, invitations, joinRequests, inviteLinks };
  },
  eraseData: async (db, userId) => {
    await handleOwnerDeletion(db, userId);
  },
});
