import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { user } from '@/server/db/schema/auth';

/**
 * Relationship and group data. Friendship rows are canonical: userAId is
 * always lexicographically smaller than userBId, which makes one-sided
 * follows structurally impossible and deduplicates the pair.
 */

export type FriendRequestStatus =
  'pending' | 'accepted' | 'declined' | 'cancelled';
export type GroupVisibility = 'invite_only' | 'private_searchable' | 'public';
export type GroupStatus = 'active' | 'archived';
export type GroupRole = 'owner' | 'admin' | 'member';
export type GroupInvitationStatus =
  'pending' | 'accepted' | 'declined' | 'cancelled';
export type GroupJoinRequestStatus =
  'pending' | 'approved' | 'denied' | 'cancelled';

export const friendCodes = pgTable(
  'friend_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('friend_codes_code_idx').on(table.code),
    index('friend_codes_userId_idx').on(table.userId),
  ],
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    senderId: text('sender_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipientId: text('recipient_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<FriendRequestStatus>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp('responded_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (table) => [
    index('friend_requests_senderId_idx').on(table.senderId),
    index('friend_requests_recipientId_idx').on(table.recipientId),
  ],
);

export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userAId: text('user_a_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userBId: text('user_b_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('friendships_pair_idx').on(table.userAId, table.userBId),
    index('friendships_userAId_idx').on(table.userAId),
    index('friendships_userBId_idx').on(table.userBId),
    check(
      'friendships_canonical_order',
      sql`${table.userAId} < ${table.userBId}`,
    ),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    blockerId: text('blocker_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_blocks_pair_idx').on(table.blockerId, table.blockedId),
    index('user_blocks_blockedId_idx').on(table.blockedId),
  ],
);

export const userContactSettings = pgTable('user_contact_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  allowEmailDiscovery: boolean('allow_email_discovery')
    .notNull()
    .default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
});

export const groups = pgTable(
  'groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    visibility: text('visibility')
      .$type<GroupVisibility>()
      .notNull()
      .default('invite_only'),
    // Nullable with set-null: when an owner deletes their account, active
    // groups are transferred or archived first (handleOwnerDeletion); an
    // archived group then correctly has no owner rather than being
    // cascade-deleted out from under its members.
    ownerId: text('owner_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    successorAdminId: text('successor_admin_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<GroupStatus>().notNull().default('active'),
    inviteLinksEnabled: boolean('invite_links_enabled')
      .notNull()
      .default(false),
    inviteLinkMinRole: text('invite_link_min_role')
      .$type<GroupRole>()
      .notNull()
      .default('admin'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    archivedAt: timestamp('archived_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    index('groups_ownerId_idx').on(table.ownerId),
    index('groups_visibility_idx').on(table.visibility),
  ],
);

export const groupMemberships = pgTable(
  'group_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').$type<GroupRole>().notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('group_memberships_group_user_idx').on(
      table.groupId,
      table.userId,
    ),
    index('group_memberships_userId_idx').on(table.userId),
  ],
);

export const groupInvitations = pgTable(
  'group_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    inviteeId: text('invitee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<GroupInvitationStatus>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp('responded_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (table) => [
    index('group_invitations_groupId_idx').on(table.groupId),
    index('group_invitations_inviteeId_idx').on(table.inviteeId),
  ],
);

export const groupJoinRequests = pgTable(
  'group_join_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<GroupJoinRequestStatus>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp('responded_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (table) => [
    index('group_join_requests_groupId_idx').on(table.groupId),
    index('group_join_requests_userId_idx').on(table.userId),
  ],
);

export const groupInviteLinks = pgTable(
  'group_invite_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    creatorId: text('creator_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('group_invite_links_code_idx').on(table.code),
    index('group_invite_links_groupId_idx').on(table.groupId),
  ],
);

export type FriendCodeRow = typeof friendCodes.$inferSelect;
export type FriendRequestRow = typeof friendRequests.$inferSelect;
export type FriendshipRow = typeof friendships.$inferSelect;
export type UserBlockRow = typeof userBlocks.$inferSelect;
export type UserContactSettingsRow = typeof userContactSettings.$inferSelect;
export type GroupRow = typeof groups.$inferSelect;
export type GroupMembershipRow = typeof groupMemberships.$inferSelect;
export type GroupInvitationRow = typeof groupInvitations.$inferSelect;
export type GroupJoinRequestRow = typeof groupJoinRequests.$inferSelect;
export type GroupInviteLinkRow = typeof groupInviteLinks.$inferSelect;
