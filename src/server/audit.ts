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
  | 'profile.updated';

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
