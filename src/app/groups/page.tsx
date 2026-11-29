import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import {
  listInvitationsForUser,
  listMyGroups,
} from '@/server/relationships/groups';
import { CreateGroupForm } from '@/components/relationships/create-group-form';
import { GroupInvitationsSection } from '@/components/relationships/group-invitations-section';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Groups',
};

const visibilityLabels: Record<string, string> = {
  invite_only: 'Invite only',
  private_searchable: 'Join by request',
  public: 'Public',
};

export default async function GroupsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  const { db } = getDatabase();
  const [groups, invitations] = await Promise.all([
    listMyGroups(db, session.user.id),
    listInvitationsForUser(db, session.user.id),
  ]);

  return (
    <section aria-labelledby="groups-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="groups-heading" className="text-2xl font-bold">
          Groups
        </h1>
        <p className="text-slate-700">
          Groups are how people gather here. New groups are invite-only unless
          you choose otherwise, and non-members can never see who is in a group
          — only how many.{' '}
          <Link
            href="/groups/discover"
            className="underline underline-offset-4"
          >
            Find groups
          </Link>
        </p>
      </div>
      <GroupInvitationsSection
        invitations={invitations.map((invitation) => ({
          id: invitation.id,
          groupId: invitation.groupId,
          groupName: invitation.groupName,
          inviterId: invitation.inviterId,
          inviterDisplayName: invitation.inviterDisplayName,
        }))}
      />
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Your groups</h2>
        {groups.length === 0 ? (
          <p className="text-sm text-slate-700">
            You are not in any groups yet. Create one below, or accept an
            invitation when a friend sends one.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {groups.map((group) => (
              <li key={group.groupId} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link
                      href={`/groups/${group.groupId}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {group.name}
                    </Link>
                    {group.status === 'archived' ? (
                      <span className="ml-2 rounded-sm bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700">
                        Archived
                      </span>
                    ) : null}
                    <p className="text-sm text-slate-600">
                      {visibilityLabels[group.visibility] ?? group.visibility} ·{' '}
                      {group.memberCount}{' '}
                      {group.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      {group.role === 'owner'
                        ? 'you are the owner'
                        : group.role === 'admin'
                          ? 'you are an admin'
                          : 'you are a member'}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <CreateGroupForm />
    </section>
  );
}
