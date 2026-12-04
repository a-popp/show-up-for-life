import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { getDashboard } from '@/server/events/queries';
import type { EventRow } from '@/server/db/schema';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Events',
};

function formatWhen(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

function EventList({ events }: { events: EventRow[] }) {
  return (
    <ul className="divide-y divide-slate-200">
      {events.map((event) => (
        <li key={event.id} className="py-3">
          <Link
            href={`/events/${event.id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {event.title}
          </Link>
          <p className="text-sm text-slate-600">
            {formatWhen(event.startAt, event.timeZone)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default async function EventsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }
  const { db } = getDatabase();
  const dashboard = await getDashboard(db, session.user.id);

  return (
    <section aria-labelledby="events-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="events-heading" className="text-2xl font-bold">
          Events
        </h1>
        <p className="text-slate-700">
          A Yes here is a real commitment — hosts plan around it, and undecided
          never holds a spot.{' '}
          <Link href="/events/new" className="underline underline-offset-4">
            Host an event
          </Link>{' '}
          ·{' '}
          <Link
            href="/events/discover"
            className="underline underline-offset-4"
          >
            Discover events
          </Link>
        </p>
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Invitations for you</h2>
        {dashboard.invitations.length === 0 ? (
          <p className="text-sm text-slate-700">No invitations waiting.</p>
        ) : (
          <EventList events={dashboard.invitations} />
        )}
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">You are committed to</h2>
        {dashboard.attending.length === 0 ? (
          <p className="text-sm text-slate-700">
            Nothing yet — when you say Yes to an event, it shows up here.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {dashboard.attending.map(({ event, waitlisted }) => (
              <li key={event.id} className="py-3">
                <Link
                  href={`/events/${event.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {event.title}
                </Link>
                {waitlisted ? (
                  <span className="ml-2 rounded-sm bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700">
                    Waitlisted
                  </span>
                ) : null}
                <p className="text-sm text-slate-600">
                  {formatWhen(event.startAt, event.timeZone)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">You are hosting</h2>
        {dashboard.hosting.length === 0 ? (
          <p className="text-sm text-slate-700">
            You are not hosting anything upcoming.
          </p>
        ) : (
          <EventList events={dashboard.hosting} />
        )}
      </div>
    </section>
  );
}
