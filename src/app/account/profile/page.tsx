import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { userProfiles } from '@/server/db/schema';
import { listTimeZones } from '@/server/validation/account';
import { ProfileForm } from './profile-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profile',
};

export default async function ProfilePage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  const { db } = getDatabase();
  const rows = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, session.user.id));
  const profile = rows[0];

  return (
    <section
      aria-labelledby="profile-heading"
      className="mx-auto max-w-md space-y-6"
    >
      <div className="space-y-2">
        <h1 id="profile-heading" className="text-2xl font-bold">
          Profile
        </h1>
        <p className="text-slate-700">
          This is the identity other people will see. Your email address stays
          private and is only used for sign-in and account messages.
        </p>
      </div>
      <ProfileForm
        initialDisplayName={session.user.name}
        initialTimeZone={profile?.timeZone ?? null}
        timeZones={listTimeZones()}
      />
    </section>
  );
}
