import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  isDevMailboxAvailable,
  listDevMailboxMessages,
} from '@/server/email/dev-mailbox';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Development mailbox',
};

function extractLinks(html: string): string[] {
  const links: string[] = [];
  const pattern = /href="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const link = match[1];
    if (link) {
      links.push(link);
    }
  }
  return links;
}

export default async function DevMailboxPage() {
  if (!isDevMailboxAvailable()) {
    notFound();
  }

  const messages = await listDevMailboxMessages();

  return (
    <section aria-labelledby="dev-mailbox-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="dev-mailbox-heading" className="text-2xl font-bold">
          Development mailbox
        </h1>
        <p className="max-w-2xl text-slate-700">
          Transactional emails captured by the local development adapter appear
          here. This page is unavailable in production. Use the links below to
          complete verification and password reset flows while testing.
        </p>
      </div>

      {messages.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-slate-700">
          No emails have been captured yet. The worker processes the outbox
          every few seconds; refresh after it runs.
        </p>
      ) : (
        <ul className="space-y-4">
          {messages.map((message) => (
            <li
              key={message.id}
              className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  {message.payload.subject}
                </h2>
                <p className="text-sm text-slate-600">
                  {message.createdAt.toISOString()} · {message.status}
                </p>
              </div>
              <p className="mt-1 text-sm text-slate-700">
                To: {message.payload.to}
              </p>
              <ul className="mt-3 space-y-1">
                {extractLinks(message.payload.html).map((link) => (
                  <li key={link}>
                    <a
                      href={link}
                      className="inline-flex min-h-11 items-center break-all text-slate-900 underline underline-offset-4"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  Plain-text content
                </summary>
                <pre className="mt-2 overflow-x-auto rounded-md bg-slate-100 p-3 text-sm whitespace-pre-wrap">
                  {message.payload.text}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
