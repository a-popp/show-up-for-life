import { desc, inArray } from 'drizzle-orm';
import { isProduction } from '@/server/config/env';
import { getDatabase } from '@/server/db/client';
import { outboxMessages } from '@/server/db/schema';
import type { TransactionalEmailPayload } from '@/server/email/types';

export type DevMailboxMessage = {
  id: string;
  type: string;
  status: string;
  createdAt: Date;
  payload: TransactionalEmailPayload;
};

/**
 * Hidden whenever the deployment environment or build mode is production,
 * unless the environment is explicitly test — CI runs production builds in
 * which the mailbox is needed to complete email flows. A production
 * deployment that forgets APP_ENV is still protected because production
 * builds run with NODE_ENV=production.
 */
export function isDevMailboxAvailable(): boolean {
  if (process.env.APP_ENV === 'production') {
    return false;
  }
  if (process.env.APP_ENV === 'test') {
    return true;
  }
  return !isProduction();
}

export async function listDevMailboxMessages(
  limit = 25,
): Promise<DevMailboxMessage[]> {
  const { db } = getDatabase();
  const rows = await db
    .select()
    .from(outboxMessages)
    .where(
      inArray(outboxMessages.type, [
        'email.verification',
        'email.password_reset',
        'email.existing_account_signup',
      ]),
    )
    .orderBy(desc(outboxMessages.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    status: row.status,
    createdAt: row.createdAt,
    payload: row.payload as unknown as TransactionalEmailPayload,
  }));
}
