import type { Metadata } from 'next';
import { desc, eq } from 'drizzle-orm';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { passkey, session as sessionTable } from '@/server/db/schema';
import { ChangePasswordForm } from './change-password-form';
import { PasskeyManager } from './passkey-manager';
import { SessionManager } from './session-manager';
import { TotpEnrollment } from './totp-enrollment';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Security',
};

export default async function SecurityPage() {
  const session = await getSession();
  const { db } = getDatabase();

  const passkeyRows = session
    ? await db
        .select()
        .from(passkey)
        .where(eq(passkey.userId, session.user.id))
        .orderBy(desc(passkey.createdAt))
    : [];
  const passkeys = passkeyRows.map((row) => {
    const { id, name, deviceType, createdAt } = row;
    return { id, name, deviceType, createdAt };
  });

  const sessionRows = session
    ? await db
        .select()
        .from(sessionTable)
        .where(eq(sessionTable.userId, session.user.id))
        .orderBy(desc(sessionTable.createdAt))
    : [];
  const sessions = sessionRows.map((row) => {
    const { id, userAgent, createdAt, expiresAt } = row;
    return { id, userAgent, createdAt, expiresAt };
  });

  return (
    <section
      aria-labelledby="security-heading"
      className="mx-auto max-w-xl space-y-8"
    >
      <div className="space-y-2">
        <h1 id="security-heading" className="text-2xl font-bold">
          Security
        </h1>
        <p className="text-slate-700">
          These protections help keep your account yours. They do not verify
          anyone&rsquo;s real-world identity or intentions — always use your own
          judgment when meeting people.
        </p>
      </div>

      <section
        aria-labelledby="password-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="password-heading" className="text-lg font-semibold">
          Password
        </h2>
        <ChangePasswordForm />
      </section>

      <section
        aria-labelledby="totp-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="totp-heading" className="text-lg font-semibold">
          Two-factor authentication
        </h2>
        <TotpEnrollment />
      </section>

      <section
        aria-labelledby="passkey-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="passkey-heading" className="text-lg font-semibold">
          Passkeys
        </h2>
        <PasskeyManager initialPasskeys={passkeys} />
      </section>

      <section
        aria-labelledby="sessions-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="sessions-heading" className="text-lg font-semibold">
          Active sessions
        </h2>
        <SessionManager
          initialSessions={sessions}
          currentSessionId={session?.session.id}
        />
      </section>
    </section>
  );
}
