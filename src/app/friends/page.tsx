import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { getContactSettings } from '@/server/relationships/discovery';
import {
  getActiveFriendCode,
  listFriends,
  listPendingRequests,
} from '@/server/relationships/friends';
import { DiscoverySection } from '@/components/relationships/discovery-section';
import { FriendCodeCard } from '@/components/relationships/friend-code-card';
import { FriendRequestsSection } from '@/components/relationships/friend-requests-section';
import { FriendsList } from '@/components/relationships/friends-list';
import { RedeemCodeForm } from '@/components/relationships/redeem-code-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Friends',
};

export default async function FriendsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  const { db } = getDatabase();
  const [friends, pending, activeCode, contactSettings] = await Promise.all([
    listFriends(db, session.user.id),
    listPendingRequests(db, session.user.id),
    getActiveFriendCode(db, session.user.id),
    getContactSettings(db, session.user.id),
  ]);

  return (
    <section aria-labelledby="friends-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="friends-heading" className="text-2xl font-bold">
          Friends
        </h1>
        <p className="text-slate-700">
          Friendship here is always mutual — both people agree, and either can
          end it at any time. There is no following, no searching by name, and
          no public list of members.{' '}
          <Link
            href="/friends/blocked"
            className="underline underline-offset-4"
          >
            Manage blocked people
          </Link>
        </p>
      </div>
      <FriendRequestsSection
        incoming={pending.incoming.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        }))}
        outgoing={pending.outgoing.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        }))}
      />
      <FriendCodeCard
        activeCode={
          activeCode
            ? {
                code: activeCode.code,
                expiresAt: activeCode.expiresAt.toISOString(),
              }
            : null
        }
      />
      <RedeemCodeForm />
      <DiscoverySection initialOptIn={contactSettings.allowEmailDiscovery} />
      <FriendsList
        friends={friends.map((friend) => ({
          userId: friend.userId,
          displayName: friend.displayName,
          since: friend.since.toISOString(),
        }))}
      />
    </section>
  );
}
