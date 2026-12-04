import { eq } from 'drizzle-orm';
import {
  ageAttestations,
  auditEvents,
  consentRecords,
  passkey,
  session,
  twoFactor,
  user,
  userProfiles,
} from '@/server/db/schema';
import { registerDataOwner } from '@/server/privacy/registry';

registerDataOwner({
  name: 'account',
  exportData: async (db, userId) => {
    const rows = await db.select().from(user).where(eq(user.id, userId));
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      email: row.email,
      displayName: row.name,
      emailVerified: row.emailVerified,
      createdAt: row.createdAt,
    };
  },
});

registerDataOwner({
  name: 'profile',
  exportData: async (db, userId) => {
    const rows = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    return rows[0] ?? null;
  },
});

registerDataOwner({
  name: 'age_attestations',
  exportData: async (db, userId) =>
    db.select().from(ageAttestations).where(eq(ageAttestations.userId, userId)),
});

registerDataOwner({
  name: 'consent_records',
  exportData: async (db, userId) =>
    db.select().from(consentRecords).where(eq(consentRecords.userId, userId)),
});

registerDataOwner({
  name: 'audit_events',
  exportData: async (db, userId) =>
    db.select().from(auditEvents).where(eq(auditEvents.userId, userId)),
  eraseData: async (db, userId) => {
    await db
      .update(auditEvents)
      .set({ userId: null })
      .where(eq(auditEvents.userId, userId));
  },
});

registerDataOwner({
  name: 'sessions',
  exportData: async (db, userId) => {
    const rows = await db
      .select({
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        userAgent: session.userAgent,
      })
      .from(session)
      .where(eq(session.userId, userId));
    return rows;
  },
});

registerDataOwner({
  name: 'multi_factor',
  exportData: async (db, userId) => {
    const totpRows = await db
      .select({ verified: twoFactor.verified })
      .from(twoFactor)
      .where(eq(twoFactor.userId, userId));
    const passkeyRows = await db
      .select({
        name: passkey.name,
        deviceType: passkey.deviceType,
        createdAt: passkey.createdAt,
      })
      .from(passkey)
      .where(eq(passkey.userId, userId));
    return {
      totpEnrolled: totpRows.length > 0,
      passkeys: passkeyRows,
    };
  },
});
import './relationship-registrations';
import './event-registrations';
