import { eq } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import { getDatabase } from '@/server/db/client';
import { user } from '@/server/db/schema';
import { listDataOwners } from '@/server/privacy/registry';
import '@/server/privacy/registrations';

/**
 * Immediate account deletion: runs owner erase hooks (for example,
 * anonymizing audit events), then deletes the user row, which cascades
 * to sessions, accounts, passkeys, TOTP, verifications, profile,
 * attestations, and consent records.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  const { db } = getDatabase();

  await db.transaction(async (tx) => {
    for (const owner of listDataOwners()) {
      await owner.eraseData?.(tx as never, userId);
    }
    await tx.delete(user).where(eq(user.id, userId));
    await writeAuditEvent(tx as never, {
      userId: null,
      eventType: 'account.deleted',
    });
  });
}
