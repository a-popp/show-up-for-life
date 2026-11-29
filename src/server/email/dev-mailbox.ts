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

export function isDevMailboxAvailable(): boolean {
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
