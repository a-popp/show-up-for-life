import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { listBlockedUsers } from '@/server/relationships/blocks';
import { UnblockButton } from '@/components/relationships/unblock-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Blocked people',
};

export default async function BlockedPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  const { db } = getDatabase();
  const blocked = await listBlockedUsers(db, session.user.id);

  return (
    <section aria-labelledby="blocked-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="blocked-heading" className="text-2xl font-bold">
          Blocked people
        </h1>
        <p className="text-slate-700">
          Blocking is private — no one is ever told they have been blocked, and
          this list is visible only to you. While a block is in place, neither
          of you can contact the other or see each other in most places. One
          exception keeps groups safe: inside a shared group, owners and admins
          can always see members and what moderators do, so groups stay
          accountable.{' '}
          <Link href="/friends" className="underline underline-offset-4">
            Back to friends
          </Link>
        </p>
      </div>
      {blocked.length === 0 ? (
        <p className="text-sm text-slate-700">You have not blocked anyone.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white shadow-sm">
          {blocked.map((row) => (
            <li
              key={row.userId}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div>
                <p className="font-medium">{row.displayName}</p>
                <p className="text-sm text-slate-600">
                  Blocked{' '}
                  {new Date(row.blockedAt).toLocaleDateString(undefined, {
                    dateStyle: 'medium',
                  })}
                </p>
              </div>
              <UnblockButton userId={row.userId} />
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-slate-600">
        Unblocking does not restore any friendship — if you both want to
        reconnect, you will need to share a friend code or request again.
      </p>
    </section>
  );
}
