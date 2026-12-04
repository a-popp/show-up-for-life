import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { listMyGroups } from '@/server/relationships/groups';
import { CreateEventForm } from '@/components/events/create-event-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Host an event',
};

export default async function NewEventPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }
  const { db } = getDatabase();
  const myGroups = await listMyGroups(db, session.user.id);
  const governableGroups = myGroups.filter(
    (group) =>
      group.status === 'active' &&
      (group.role === 'owner' || group.role === 'admin'),
  );

  return (
    <section aria-labelledby="new-event-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="new-event-heading" className="text-2xl font-bold">
          Host an event
        </h1>
        <p className="text-slate-700">
          People commit to what they understand. A clear time, place, and cutoff
          make firm Yeses possible — and a Yes here means something.
        </p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <CreateEventForm
          groups={governableGroups.map((group) => ({
            id: group.groupId,
            name: group.name,
          }))}
        />
      </div>
    </section>
  );
}
