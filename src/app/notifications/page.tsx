import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { listNotifications } from '@/server/events/notifications';
import { MarkReadButton } from '@/components/events/mark-read-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notifications',
};

export default async function NotificationsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }
  const { db } = getDatabase();
  const items = await listNotifications(db, session.user.id);

  return (
    <section aria-labelledby="notifications-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <h1 id="notifications-heading" className="text-2xl font-bold">
            Notifications
          </h1>
          <p className="text-slate-700">
            The things that need your attention — invitations, reminders, and
            host updates.
          </p>
        </div>
        {items.length > 0 ? <MarkReadButton /> : null}
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm">
          Nothing waiting for you.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const title = String(item.payload.title ?? item.type);
            const body = String(item.payload.body ?? '');
            const eventId = item.payload.eventId
              ? String(item.payload.eventId)
              : null;
            return (
              <li
                key={item.id}
                className={`rounded-lg border border-slate-200 p-4 shadow-sm ${
                  item.readAt ? 'bg-white' : 'bg-amber-50'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{title}</p>
                  <time className="text-xs text-slate-600">
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(item.createdAt)}
                  </time>
                </div>
                {body ? (
                  <p className="mt-1 text-sm text-slate-700">{body}</p>
                ) : null}
                {eventId ? (
                  <Link
                    href={`/events/${eventId}`}
                    className="mt-2 inline-block text-sm underline underline-offset-4"
                  >
                    View event
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
