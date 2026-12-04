import { eq, or } from 'drizzle-orm';
import {
  eventHosts,
  eventInvitations,
  eventJoinRequests,
  eventRsvps,
  events,
  eventWaitlist,
  notifications,
} from '@/server/db/schema';
import { handleHostDeletion } from '@/server/events/succession';
import { registerDataOwner } from '@/server/privacy/registry';

/**
 * Event data owners. Attendance data is among the most sensitive data the
 * product holds: an export shows exactly what the service knows about where
 * a person planned to be. Rows referencing the user cascade with the user
 * row; the exception is hosted events, which transfer to a valid designated
 * successor co-host or cancel neutrally — mirroring group owner succession
 * exactly (decision 17).
 */

registerDataOwner({
  name: 'events',
  exportData: async (db, userId) => {
    const created = await db
      .select()
      .from(events)
      .where(eq(events.createdBy, userId));
    const hostRows = await db
      .select()
      .from(eventHosts)
      .where(eq(eventHosts.userId, userId));
    const rsvps = await db
      .select()
      .from(eventRsvps)
      .where(eq(eventRsvps.userId, userId));
    const invitations = await db
      .select()
      .from(eventInvitations)
      .where(
        or(
          eq(eventInvitations.inviterId, userId),
          eq(eventInvitations.inviteeId, userId),
        ),
      );
    const joinRequests = await db
      .select()
      .from(eventJoinRequests)
      .where(eq(eventJoinRequests.userId, userId));
    const waitlist = await db
      .select()
      .from(eventWaitlist)
      .where(eq(eventWaitlist.userId, userId));
    return { created, hostRows, rsvps, invitations, joinRequests, waitlist };
  },
  eraseData: async (db, userId) => {
    await handleHostDeletion(db, userId);
  },
});

registerDataOwner({
  name: 'notifications',
  exportData: async (db, userId) =>
    db.select().from(notifications).where(eq(notifications.userId, userId)),
});
