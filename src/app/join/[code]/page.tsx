import type { Metadata } from 'next';
import Link from 'next/link';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { getInviteLinkPreview } from '@/server/relationships/groups';
import { getMembership } from '@/server/relationships/enforcement';
import { RedeemInviteButton } from '@/components/relationships/redeem-invite-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Group invitation',
};

export default async function JoinPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const { db } = getDatabase();
  const preview = await getInviteLinkPreview(db, code);
  const session = await getSession();

  if (!preview) {
    return (
      <section
        aria-labelledby="join-heading"
        className="mx-auto max-w-md space-y-4"
      >
        <h1 id="join-heading" className="text-2xl font-bold">
          Invite link unavailable
        </h1>
        <p className="text-slate-700">
          This invite link is not available. It may have expired or been
          revoked. Ask the person who shared it for a fresh link.
        </p>
      </section>
    );
  }

  if (!session) {
    return (
      <section
        aria-labelledby="join-heading"
        className="mx-auto max-w-md space-y-4"
      >
        <h1 id="join-heading" className="text-2xl font-bold">
          You have been invited to {preview.name}
        </h1>
        <p className="text-slate-700">
          {preview.memberCount}{' '}
          {preview.memberCount === 1 ? 'member' : 'members'}
          {preview.description ? ` · ${preview.description}` : ''}
        </p>
        <p className="text-slate-700">
          You need to sign in or create an account before you can join.
        </p>
        <p className="text-sm">
          <Link href="/sign-in" className="underline underline-offset-4">
            Sign in
          </Link>{' '}
          ·{' '}
          <Link href="/sign-up" className="underline underline-offset-4">
            Create account
          </Link>{' '}
          — then come back to this link.
        </p>
      </section>
    );
  }

  const membership = await getMembership(db, preview.groupId, session.user.id);

  return (
    <section
      aria-labelledby="join-heading"
      className="mx-auto max-w-md space-y-4"
    >
      <h1 id="join-heading" className="text-2xl font-bold">
        You have been invited to {preview.name}
      </h1>
      <p className="text-slate-700">
        {preview.memberCount} {preview.memberCount === 1 ? 'member' : 'members'}
      </p>
      {preview.description ? (
        <p className="text-slate-700">{preview.description}</p>
      ) : null}
      {membership ? (
        <p className="text-slate-700">
          You are already a member of this group.{' '}
          <Link
            href={`/groups/${preview.groupId}`}
            className="underline underline-offset-4"
          >
            Open the group
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Joining makes you visible to the group&apos;s owners and admins, and
            to other members except anyone you have blocked or who has blocked
            you.
          </p>
          <RedeemInviteButton code={code.toUpperCase()} />
        </>
      )}
    </section>
  );
}
