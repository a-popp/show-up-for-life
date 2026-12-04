import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { user } from '@/server/db/schema/auth';
import { groups } from '@/server/db/schema/relationships';

/**
 * Event and notification data. Permission decisions are never stored as
 * flags: visibility level is a single enum column and every access decision
 * is computed from relationship facts in src/server/events/permissions.ts.
 */

export type EventType = 'one_off';
export type EventVisibilityLevel =
  | 'invite'
  | 'invite_plus'
  | 'friends'
  | 'friends_plus'
  | 'public'
  | 'group'
  | 'group_plus'
  | 'group_public';
export type StrangerJoinPolicy = 'direct_rsvp' | 'approval' | 'closed';
export type EventCategory =
  | 'food_drink'
  | 'outdoors'
  | 'games'
  | 'sports'
  | 'arts'
  | 'music'
  | 'learning'
  | 'volunteering'
  | 'wellness'
  | 'socializing'
  | 'other';
export type VenueType = 'public_venue' | 'private_home' | 'online' | 'other';
export type EventStatus = 'draft' | 'published' | 'cancelled' | 'completed';
export type EventHostRole = 'host' | 'cohost';
export type RsvpResponse = 'yes' | 'no';
export type WaitlistStatus = 'waiting' | 'promoted' | 'withdrawn' | 'expired';
export type EventJoinRequestStatus =
  'pending' | 'approved' | 'denied' | 'cancelled';

export const EVENT_VISIBILITY_LEVELS: readonly EventVisibilityLevel[] = [
  'invite',
  'invite_plus',
  'friends',
  'friends_plus',
  'public',
  'group',
  'group_plus',
  'group_public',
];

export const EVENT_CATEGORIES: readonly EventCategory[] = [
  'food_drink',
  'outdoors',
  'games',
  'sports',
  'arts',
  'music',
  'learning',
  'volunteering',
  'wellness',
  'socializing',
  'other',
];

export const VENUE_TYPES: readonly VenueType[] = [
  'public_venue',
  'private_home',
  'online',
  'other',
];

export const INDIVIDUAL_VISIBILITY_LEVELS: readonly EventVisibilityLevel[] = [
  'invite',
  'invite_plus',
  'friends',
  'friends_plus',
  'public',
];

export const GROUP_VISIBILITY_LEVELS: readonly EventVisibilityLevel[] = [
  'group',
  'group_plus',
  'group_public',
];

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    type: text('type').$type<EventType>().notNull().default('one_off'),
    visibilityLevel: text('visibility_level')
      .$type<EventVisibilityLevel>()
      .notNull(),
    strangerJoinPolicy: text(
      'stranger_join_policy',
    ).$type<StrangerJoinPolicy>(),
    sponsoringGroupId: uuid('sponsoring_group_id').references(() => groups.id),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').$type<EventCategory>().notNull(),
    venueType: text('venue_type').$type<VenueType>().notNull(),
    venueDescription: text('venue_description').notNull().default(''),
    startAt: timestamp('start_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true, mode: 'date' }),
    timeZone: text('time_zone').notNull(),
    cutoffAt: timestamp('cutoff_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    capacity: integer('capacity'),
    acceptsLateJoiners: boolean('accepts_late_joiners')
      .notNull()
      .default(false),
    status: text('status').$type<EventStatus>().notNull().default('draft'),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    successorCohostId: text('successor_cohost_id').references(() => user.id),
    responseResetVersion: integer('response_reset_version')
      .notNull()
      .default(0),
    cancelMessage: text('cancel_message'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    cancelledAt: timestamp('cancelled_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (table) => [
    index('events_start_at_idx').on(table.startAt),
    index('events_status_idx').on(table.status),
    index('events_sponsoring_group_idx').on(table.sponsoringGroupId),
    check(
      'events_cutoff_before_start',
      sql`${table.cutoffAt} < ${table.startAt}`,
    ),
    check(
      'events_capacity_positive',
      sql`${table.capacity} IS NULL OR ${table.capacity} >= 1`,
    ),
    check(
      'events_stranger_policy_coherence',
      sql`((${table.visibilityLevel} IN ('public', 'group_public') AND ${table.strangerJoinPolicy} IS NOT NULL) OR (${table.visibilityLevel} NOT IN ('public', 'group_public') AND ${table.strangerJoinPolicy} IS NULL))`,
    ),
    check(
      'events_group_level_requires_group',
      sql`((${table.visibilityLevel} IN ('group', 'group_plus', 'group_public') AND ${table.sponsoringGroupId} IS NOT NULL) OR (${table.visibilityLevel} NOT IN ('group', 'group_plus', 'group_public') AND ${table.sponsoringGroupId} IS NULL))`,
    ),
  ],
);

/**
 * Host rows exist only for individual (non-group) events. Group-sponsored
 * events derive hosts live from group roles; exactly one host row per
 * individual event, enforced by the partial unique index.
 */
export const eventHosts = pgTable(
  'event_hosts',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').$type<EventHostRole>().notNull(),
    designatedBy: text('designated_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('event_hosts_event_user_idx').on(table.eventId, table.userId),
    uniqueIndex('event_hosts_one_host_idx')
      .on(table.eventId)
      .where(sql`${table.role} = 'host'`),
    index('event_hosts_user_idx').on(table.userId),
  ],
);

/**
 * Invitations are the access grant and carry inviter attribution for
 * accountability. Invitee deletion removes their invitations; inviter
 * deletion only anonymizes attribution — the invitee keeps access.
 */
export const eventInvitations = pgTable(
  'event_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    inviteeId: text('invitee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    inviterId: text('inviter_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('event_invitations_active_idx')
      .on(table.eventId, table.inviteeId)
      .where(sql`${table.revokedAt} IS NULL`),
    index('event_invitations_invitee_idx').on(table.inviteeId),
    index('event_invitations_event_idx').on(table.eventId),
  ],
);

/**
 * RSVP rows track current state only; transition history lives in audit
 * events. Undecided is the absence of a row. Any exit from a committed yes
 * records withdrawnAt/withdrawalWasLate; re-committing clears them.
 */
export const eventRsvps = pgTable(
  'event_rsvps',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    response: text('response').$type<RsvpResponse>().notNull(),
    respondedAt: timestamp('responded_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    withdrawnAt: timestamp('withdrawn_at', {
      withTimezone: true,
      mode: 'date',
    }),
    withdrawalWasLate: boolean('withdrawal_was_late'),
  },
  (table) => [
    uniqueIndex('event_rsvps_event_user_idx').on(table.eventId, table.userId),
    index('event_rsvps_user_idx').on(table.userId),
  ],
);

/**
 * The waitlist is the yes-queue: joining it is a firm commitment to attend
 * if promoted. FIFO ordering by createdAt; promotion is synchronous with
 * the vacancy that triggers it.
 */
export const eventWaitlist = pgTable(
  'event_waitlist',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').$type<WaitlistStatus>().notNull().default('waiting'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', {
      withTimezone: true,
      mode: 'date',
    }),
  },
  (table) => [
    uniqueIndex('event_waitlist_active_idx')
      .on(table.eventId, table.userId)
      .where(sql`${table.status} = 'waiting'`),
    index('event_waitlist_event_idx').on(table.eventId, table.status),
    index('event_waitlist_user_idx').on(table.userId),
  ],
);

/**
 * Stranger join-requests for public events with the approval policy.
 * Conflicted requests are hidden from governance queues per the
 * block-enforcement contract.
 */
export const eventJoinRequests = pgTable(
  'event_join_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status')
      .$type<EventJoinRequestStatus>()
      .notNull()
      .default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', {
      withTimezone: true,
      mode: 'date',
    }),
    resolvedBy: text('resolved_by').references(() => user.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('event_join_requests_pending_idx')
      .on(table.eventId, table.userId)
      .where(sql`${table.status} = 'pending'`),
    index('event_join_requests_user_idx').on(table.userId),
  ],
);

/**
 * Generic in-app notification records — the foundation for Phase 04
 * preference controls. Types are extensible strings; payloads carry the
 * rendering facts. Never used for guilt, pressure, or engagement nudging.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    index('notifications_user_read_idx').on(table.userId, table.readAt),
    index('notifications_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export type EventRow = typeof events.$inferSelect;
export type EventHostRow = typeof eventHosts.$inferSelect;
export type EventInvitationRow = typeof eventInvitations.$inferSelect;
export type EventRsvpRow = typeof eventRsvps.$inferSelect;
export type EventWaitlistRow = typeof eventWaitlist.$inferSelect;
export type EventJoinRequestRow = typeof eventJoinRequests.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
