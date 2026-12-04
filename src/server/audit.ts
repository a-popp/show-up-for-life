import type { Database } from '@/server/db/client';
import { auditEvents } from '@/server/db/schema';

export type AuditEventType =
  | 'account.created'
  | 'account.email_verified'
  | 'account.exported'
  | 'account.deleted'
  | 'account.password_changed'
  | 'account.mfa_enrolled'
  | 'account.mfa_removed'
  | 'profile.updated'
  | 'friend_code.generated'
  | 'friend_code.revoked'
  | 'friend_code.redeemed'
  | 'friend.request_sent'
  | 'friend.request_accepted'
  | 'friend.request_declined'
  | 'friend.request_cancelled'
  | 'friend.removed'
  | 'block.created'
  | 'block.removed'
  | 'contact_settings.updated'
  | 'group.created'
  | 'group.updated'
  | 'group.visibility_changed'
  | 'group.archived'
  | 'group.ownership_transferred'
  | 'group.successor_designated'
  | 'group.successor_cleared'
  | 'group.member_invited'
  | 'group.invitation_accepted'
  | 'group.invitation_declined'
  | 'group.invitation_cancelled'
  | 'group.join_requested'
  | 'group.join_request_approved'
  | 'group.join_request_denied'
  | 'group.member_joined'
  | 'group.member_removed'
  | 'group.member_left'
  | 'group.role_changed'
  | 'group.invite_link_created'
  | 'group.invite_link_revoked'
  | 'group.invite_link_redeemed'
  | 'event.created'
  | 'event.published'
  | 'event.edited'
  | 'event.rescheduled'
  | 'event.cancelled'
  | 'event.completed'
  | 'event.host_succeeded'
  | 'event.cohost_designated'
  | 'event.cohost_removed'
  | 'event.cohost_stepped_down'
  | 'event.successor_designated'
  | 'event.successor_cleared'
  | 'event.invitation_sent'
  | 'event.invitation_revoked'
  | 'event.rsvp_yes'
  | 'event.rsvp_no'
  | 'event.rsvp_undecided'
  | 'event.rsvp_withdrawn'
  | 'event.rsvp_auto_declined'
  | 'event.waitlist_joined'
  | 'event.waitlist_left'
  | 'event.waitlist_promoted'
  | 'event.join_request_submitted'
  | 'event.join_request_approved'
  | 'event.join_request_denied'
  | 'event.join_request_cancelled'
  | 'event.attendee_removed';

export async function writeAuditEvent(
  db: Database,
  input: {
    userId: string | null;
    eventType: AuditEventType;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditEvents).values({
    userId: input.userId,
    eventType: input.eventType,
    metadata: input.metadata ?? null,
  });
}
