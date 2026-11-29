import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { consentRecords } from '@/server/db/schema';
import { Button } from '@/components/ui/button';
import { DeleteAccountForm } from './delete-account-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy',
};

const CONSENT_LABELS: Record<string, string> = {
  privacy_notice: 'Privacy notice acknowledgment',
};

export default async function PrivacyPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  const { db } = getDatabase();
  const consents = await db
    .select()
    .from(consentRecords)
    .where(eq(consentRecords.userId, session.user.id));

  return (
    <section
      aria-labelledby="privacy-heading"
      className="mx-auto max-w-xl space-y-8"
    >
      <div className="space-y-2">
        <h1 id="privacy-heading" className="text-2xl font-bold">
          Privacy
        </h1>
        <p className="text-slate-700">
          You control your data. Export it whenever you like, see what you have
          agreed to, and delete your account without talking to anyone.
        </p>
      </div>

      <section
        aria-labelledby="consent-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="consent-heading" className="text-lg font-semibold">
          Your consent records
        </h2>
        <p className="text-sm text-slate-700">
          Read the{' '}
          <Link href="/privacy" className="underline underline-offset-4">
            privacy notice
          </Link>{' '}
          these records refer to.
        </p>
        {consents.length === 0 ? (
          <p className="text-sm text-slate-600">No consent records yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {consents.map((consent) => (
              <li
                key={consent.id}
                className="rounded-md border border-slate-200 p-3"
              >
                <p className="font-medium">
                  {CONSENT_LABELS[consent.consentType] ?? consent.consentType}
                </p>
                <p className="text-slate-600">
                  Version{' '}
                  <Link
                    href={`/privacy/${consent.consentVersion}`}
                    className="underline underline-offset-4"
                  >
                    {consent.consentVersion}
                  </Link>{' '}
                  · recorded {consent.grantedAt.toLocaleDateString()}
                  {consent.revokedAt
                    ? ` · withdrawn ${consent.revokedAt.toLocaleDateString()}`
                    : ' · active'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="export-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="export-heading" className="text-lg font-semibold">
          Export your data
        </h2>
        <p className="text-sm text-slate-700">
          Download everything stored about your account as a JSON file: your
          profile, attestations, consent records, and account history. The file
          is generated fresh each time and never stored on the server.
        </p>
        <Button asChild className="min-h-11">
          <a href="/api/account/export" download>
            Download my data
          </a>
        </Button>
      </section>

      <section
        aria-labelledby="delete-heading"
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="delete-heading" className="text-lg font-semibold">
          Delete your account
        </h2>
        <DeleteAccountForm />
      </section>
    </section>
  );
}
