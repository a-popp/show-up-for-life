import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  getCurrentPrivacyNotice,
  getPrivacyNotice,
} from '@/server/privacy/notices';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy notice archive',
};

export default async function PrivacyNoticeVersionPage({
  params,
}: {
  params: Promise<{ version: string }>;
}) {
  const { version } = await params;
  const entry = getPrivacyNotice(version);
  if (!entry) {
    notFound();
  }

  const current = getCurrentPrivacyNotice();
  const isCurrent = entry.version === current.version;

  return (
    <section
      aria-labelledby="privacy-notice-version-heading"
      className="mx-auto max-w-2xl space-y-8"
    >
      <div className="space-y-2">
        <h1 id="privacy-notice-version-heading" className="text-2xl font-bold">
          Privacy notice — {entry.version}
        </h1>
        {isCurrent ? (
          <p className="text-sm text-slate-600">
            This is the current version of the privacy notice.
          </p>
        ) : (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            This version has been superseded. It is kept here so you can read
            exactly what you previously acknowledged.{' '}
            <Link href="/privacy" className="underline underline-offset-4">
              Read the current version
            </Link>
            .
          </p>
        )}
        <p className="text-sm text-slate-600">{entry.summary}</p>
      </div>
      <entry.Content />
    </section>
  );
}
