import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { DiscoverGroups } from '@/components/relationships/discover-groups';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Find groups',
};

export default async function DiscoverPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  return (
    <section aria-labelledby="discover-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="discover-heading" className="text-2xl font-bold">
          Find groups
        </h1>
        <p className="text-slate-700">
          Only groups that choose to be searchable appear here. You can see a
          group&apos;s name, description, and how many members it has — never
          who is in it.
        </p>
      </div>
      <DiscoverGroups />
    </section>
  );
}
