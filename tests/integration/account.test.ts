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
    // A genuine creation always resolves to the real user id; null is
    // reserved for non-enumerating duplicate responses.
    expect(result.userId).not.toBeNull();
    const userId = result.userId as string;

    const { db } = getDatabase();
    const profiles = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    const attestations = await db
      .select()
      .from(ageAttestations)
      .where(eq(ageAttestations.userId, userId));
    const consents = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.userId, userId));
    const audits = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.userId, userId));

    expect(profiles).toHaveLength(1);
    expect(attestations).toHaveLength(1);
    expect(attestations[0]?.attestationVersion).toBe('18-plus-v1');
    expect(consents).toHaveLength(1);
    expect(consents[0]?.consentType).toBe('privacy_notice');
    expect(audits.map((event) => event.eventType)).toContain('account.created');
    // Sign-up no longer creates a session: verification is required first.
    expect(result.responseHeaders.getSetCookie()).toHaveLength(0);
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

  it('answers duplicate sign-up with an indistinguishable success and no side effects', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const first = await orchestrateSignUp(validInput(email), testHeaders());
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const second = await orchestrateSignUp(validInput(email), testHeaders());
    // Outwardly identical: same success shape, no error, no signal.
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.userId).toBeNull();

    // No duplicate side records for the real user.
    const { db } = getDatabase();
    const userId = first.userId as string;
    const profiles = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    const consents = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.userId, userId));
    expect(profiles).toHaveLength(1);
    expect(consents).toHaveLength(1);

    // The account owner is notified through the outbox.
    const { outboxMessages } = await import('@/server/db/schema');
    const rows = await db
      .select()
      .from(outboxMessages)
      .where(eq(outboxMessages.type, 'email.existing_account_signup'));
    const notifications = rows.filter(
      (row) => (row.payload as { to?: string }).to === email,
    );
    expect(notifications.length).toBeGreaterThan(0);
  });

  it('blocks password sign-in until the email is verified', async () => {
    const email = uniqueEmail();
    createdEmails.push(email);

    const result = await orchestrateSignUp(validInput(email), testHeaders());
    expect(result.ok).toBe(true);

    const { getAuth } = await import('@/server/auth');
    const auth = getAuth();
    let error: unknown = null;
    try {
      await auth.api.signInEmail({
        body: { email, password: 'test passphrase 42' },
        headers: testHeaders(),
      });
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({
      status: 'FORBIDDEN',
      body: expect.objectContaining({ code: 'EMAIL_NOT_VERIFIED' }),
    });

    // sendOnSignIn queued a fresh verification email for the owner.
    const { db } = getDatabase();
    const { outboxMessages } = await import('@/server/db/schema');
    const rows = await db
      .select()
      .from(outboxMessages)
      .where(eq(outboxMessages.type, 'email.verification'));
    const matching = rows.filter(
      (row) => (row.payload as { to?: string }).to === email,
    );
    expect(matching.length).toBeGreaterThan(0);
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
    const userId = result.userId as string;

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
