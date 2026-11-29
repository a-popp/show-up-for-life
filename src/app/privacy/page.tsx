import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getCurrentPrivacyNotice,
  privacyNoticeVersions,
} from '@/server/privacy/notices';

export const metadata: Metadata = {
  title: 'Privacy notice',
};

export default function PrivacyNoticePage() {
  const current = getCurrentPrivacyNotice();

  return (
    <section
      aria-labelledby="privacy-notice-heading"
      className="mx-auto max-w-2xl space-y-8"
    >
      <div className="space-y-2">
        <h1 id="privacy-notice-heading" className="text-2xl font-bold">
          Privacy notice
        </h1>
        <p className="text-sm text-slate-600">
          Version {current.version}. Written to be read, not to hide behind. If
          anything here is unclear, that is a flaw in the notice — not in you.
        </p>
      </div>
      <current.Content />
      {privacyNoticeVersions.length > 1 ? (
        <section aria-labelledby="archive-heading" className="space-y-3">
          <h2 id="archive-heading" className="text-lg font-semibold">
            Previous versions
          </h2>
          <ul className="list-disc space-y-1 pl-6 text-slate-700">
            {privacyNoticeVersions.slice(0, -1).map((entry) => (
              <li key={entry.version}>
                <Link
                  href={`/privacy/${entry.version}`}
                  className="underline underline-offset-4"
                >
                  {entry.version}
                </Link>{' '}
                — {entry.summary}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
