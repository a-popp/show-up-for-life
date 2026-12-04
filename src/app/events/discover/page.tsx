import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import {
  browseFriendVisibleEvents,
  browsePublicEvents,
} from '@/server/events/discovery';
import type { EventRow } from '@/server/db/schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Discover events',
};

function formatWhen(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

function EventCards({ events }: { events: EventRow[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {events.map((event) => (
        <li
          key={event.id}
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
        >
          <Link
            href={`/events/${event.id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {event.title}
          </Link>
          <p className="mt-1 text-sm text-slate-600">
            {formatWhen(event.startAt, event.timeZone)}
          </p>
          {event.description ? (
            <p className="mt-1 line-clamp-2 text-sm text-slate-700">
              {event.description}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default async function DiscoverEventsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }
  const { db } = getDatabase();
  const [publicEvents, friendEvents] = await Promise.all([
    browsePublicEvents(db, session.user.id),
    browseFriendVisibleEvents(db, session.user.id),
  ]);

  return (
    <section aria-labelledby="discover-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="discover-heading" className="text-2xl font-bold">
          Discover events
        </h1>
        <p className="text-slate-700">
          Public events and things your friends are hosting. What you see is
          filtered by your relationships — quietly, in both directions.
        </p>
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">From your friends</h2>
        {friendEvents.length === 0 ? (
          <p className="text-sm text-slate-700">
            Nothing yet — when your friends host events you can see, they appear
            here.
          </p>
        ) : (
          <EventCards events={friendEvents} />
        )}
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Public events</h2>
        {publicEvents.length === 0 ? (
          <p className="text-sm text-slate-700">No public events coming up.</p>
        ) : (
          <EventCards events={publicEvents} />
        )}
      </div>
    </section>
  );
}
