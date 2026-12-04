import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '@/server/db/client';
import { notifications } from '@/server/db/schema';

/**
 * In-app notification writes. Copy is rendered in the UI from type +
 * payload; payloads carry facts, never pre-baked sentences, so copy review
 * happens in one place (the notifications UI). Types are extensible strings.
 *
 * Task 7 boundary: notifications inform about lifecycle facts. They never
 * shame, pressure, or manufacture urgency.
 */

export type NotificationType =
  | 'event.invited'
  | 'event.rsvp_reminder_cutoff'
  | 'event.reminder_start'
  | 'event.rescheduled'
  | 'event.cancelled'
  | 'event.waitlist_promoted'
  | 'event.join_request_received'
  | 'event.join_request_approved'
  | 'event.join_request_denied'
  | 'event.cohost_designated'
  | 'event.host_succeeded'
  | 'event.removed_from_event';

export async function writeNotification(
  db: Database,
  input: {
    userId: string;
    type: NotificationType;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    payload: input.payload,
  });
}

export async function writeNotifications(
  db: Database,
  userIds: Iterable<string>,
  input: {
    type: NotificationType;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  const rows = [...new Set(userIds)].map((userId) => ({
    userId,
    type: input.type,
    payload: input.payload,
  }));
  if (rows.length > 0) {
    await db.insert(notifications).values(rows);
  }
}

export async function listNotifications(
  db: Database,
  userId: string,
  limit = 100,
) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function countUnreadNotifications(
  db: Database,
  userId: string,
): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return rows.length;
}

export async function markNotificationsRead(
  db: Database,
  userId: string,
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
