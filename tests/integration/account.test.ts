import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { orchestrateSignUp } from '@/server/account/sign-up';
import { getDatabase } from '@/server/db/client';
import {
  ageAttestations,
  auditEvents,
  consentRecords,
  session,
  user,
  userProfiles,
} from '@/server/db/schema';
import { deleteUserAccount } from '@/server/privacy/delete';
import { exportUserData } from '@/server/privacy/export';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

function testHeaders(): Headers {
  return new Headers({
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
  });
}

function uniqueEmail(): string {
  return `integration-${randomUUID()}@example.test`;
}

function validInput(email: string) {
  return {
    email,
    password: 'test passphrase 42',
    displayName: 'Integration Tester',
    ageAttested: true as const,
    privacyNoticeAcknowledged: true as const,
  };
}

async function cleanupUser(email: string): Promise<void> {
  const { db } = getDatabase();
  const rows = await db.select().from(user).where(eq(user.email, email));
  if (rows[0]) {
    await db.delete(user).where(eq(user.id, rows[0].id));
  }
}

describeWithDatabase('account orchestration', () => {
  const createdEmails: string[] = [];

  afterAll(async () => {
    for (const email of createdEmails) {
      await cleanupUser(email);
    }
  });

  it('creates user, profile, attestation, consent, and audit rows', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const result = await orchestrateSignUp(validInput(email), testHeaders());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const { db } = getDatabase();
    const profiles = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, result.userId));
    const attestations = await db
      .select()
      .from(ageAttestations)
      .where(eq(ageAttestations.userId, result.userId));
    const consents = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.userId, result.userId));
    const audits = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.userId, result.userId));

    expect(profiles).toHaveLength(1);
    expect(attestations).toHaveLength(1);
    expect(attestations[0]?.attestationVersion).toBe('18-plus-v1');
    expect(consents).toHaveLength(1);
    expect(consents[0]?.consentType).toBe('privacy_notice');
    expect(audits.map((event) => event.eventType)).toContain('account.created');
    expect(result.responseHeaders.getSetCookie().length).toBeGreaterThan(0);
  });

  it('rejects invalid input before touching the database', async () => {
    const result = await orchestrateSignUp(
      { email: 'not-an-email' },
      testHeaders(),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
    }
  });

  it('rejects a duplicate email with a helpful message', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const first = await orchestrateSignUp(validInput(email), testHeaders());
    expect(first.ok).toBe(true);

    const second = await orchestrateSignUp(validInput(email), testHeaders());
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.message).toContain('already exists');
    }
  });

  it('enqueues a verification email in the outbox', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const result = await orchestrateSignUp(validInput(email), testHeaders());
    expect(result.ok).toBe(true);

    const { db } = getDatabase();
    const { outboxMessages } = await import('@/server/db/schema');
    const rows = await db
      .select()
      .from(outboxMessages)
      .where(eq(outboxMessages.type, 'email.verification'));
    const matching = rows.filter(
      (row) =>
        (row.payload as { to?: string }).to === email &&
        (row.payload as { html?: string }).html?.includes(
          '/api/auth/verify-email',
        ),
    );
    expect(matching.length).toBeGreaterThan(0);
  });

  it('export includes registered data and deletion removes it', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const result = await orchestrateSignUp(validInput(email), testHeaders());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const userId = result.userId;

    const exported = await exportUserData(userId);
    expect(exported.exportVersion).toBe(1);
    const account = exported.data.account as { email?: string } | null;
    expect(account?.email).toBe(email);
    expect(exported.data.age_attestations).toHaveLength(1);
    expect(exported.data.consent_records).toHaveLength(1);

    await deleteUserAccount(userId);

    const { db } = getDatabase();
    const users = await db.select().from(user).where(eq(user.id, userId));
    const profiles = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    const sessions = await db
      .select()
      .from(session)
      .where(eq(session.userId, userId));
    const linkedAudits = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.userId, userId));

    expect(users).toHaveLength(0);
    expect(profiles).toHaveLength(0);
    expect(sessions).toHaveLength(0);
    expect(linkedAudits).toHaveLength(0);

    const allAudits = await db.select().from(auditEvents);
    expect(
      allAudits.some((event) => event.eventType === 'account.deleted'),
    ).toBe(true);
  });
});
