import { eq, sql } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import { user, userContactSettings } from '@/server/db/schema';
import { isBlockedEitherDirection } from '@/server/relationships/enforcement';

/**
 * Exact-email discovery. Returns a result only when the target has opted
 * in (off by default) and no block exists in either direction. Every
 * negative case — unknown email, not opted in, blocked — returns the same
 * null, so the response never reveals which case occurred (rules 1/6).
 */
export async function searchUserByEmail(
  db: Database,
  searcherId: string,
  email: string,
): Promise<{ userId: string; displayName: string } | null> {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(sql`lower(${user.email}) = ${normalized}`)
    .limit(1);
  const target = rows[0];
  if (!target || target.id === searcherId) {
    return null;
  }

  const settings = await db
    .select()
    .from(userContactSettings)
    .where(eq(userContactSettings.userId, target.id))
    .limit(1);
  if (!settings[0]?.allowEmailDiscovery) {
    return null;
  }

  if (await isBlockedEitherDirection(db, searcherId, target.id)) {
    return null;
  }

  return { userId: target.id, displayName: target.name };
}

export async function getContactSettings(db: Database, userId: string) {
  const rows = await db
    .select()
    .from(userContactSettings)
    .where(eq(userContactSettings.userId, userId))
    .limit(1);
  return rows[0] ?? { userId, allowEmailDiscovery: false };
}

export async function setEmailDiscovery(
  db: Database,
  userId: string,
  allow: boolean,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(userContactSettings)
      .values({ userId, allowEmailDiscovery: allow, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userContactSettings.userId,
        set: { allowEmailDiscovery: allow, updatedAt: new Date() },
      });
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'contact_settings.updated',
      metadata: { allowEmailDiscovery: allow },
    });
  });
}
