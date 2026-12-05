import Link from 'next/link';
import type { ReactNode } from 'react';
import { SignOutButton } from '@/components/auth/sign-out-button';
import { UnverifiedEmailBanner } from '@/components/auth/unverified-email-banner';
import { getSession } from '@/server/auth-session';
import { getDatabase } from '@/server/db/client';
import { countUnreadNotifications } from '@/server/events/notifications';
import { listPendingRequests } from '@/server/relationships/friends';
import { listInvitationsForUser } from '@/server/relationships/groups';

const linkClasses =
  'inline-flex min-h-6 items-center rounded-sm px-2 py-1 text-ink-soft underline-offset-4 hover:text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export async function AppShell({ children }: { children: ReactNode }) {
  const session = await getSession();

  // In-app badge only (decision): pending friend requests plus group
  // invitations surface as nav counts — nothing is emailed this phase.
  let friendRequestCount = 0;
  let groupInvitationCount = 0;
  let notificationCount = 0;
  if (session) {
    const { db } = getDatabase();
    const [pendingRequests, invitations, unread] = await Promise.all([
      listPendingRequests(db, session.user.id),
      listInvitationsForUser(db, session.user.id),
      countUnreadNotifications(db, session.user.id),
    ]);
    friendRequestCount = pendingRequests.incoming.length;
    groupInvitationCount = invitations.length;
    notificationCount = unread;
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to main content
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
          <Link
            href="/"
            className="whitespace-nowrap text-lg font-semibold"
            aria-label="Show Up For Life home"
          >
            Show Up For Life
          </Link>
          <nav aria-label="Primary navigation">
            <ul className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm">
              <li>
                <Link className={linkClasses} href="/">
                  Home
                </Link>
              </li>
              {session ? (
                <>
                  <li>
                    <Link className={linkClasses} href="/friends">
                      Friends
                      {friendRequestCount > 0 ? (
                        <span
                          aria-label={`${friendRequestCount} pending friend ${friendRequestCount === 1 ? 'request' : 'requests'}`}
                          className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-surface-muted px-1.5 py-0.5 text-xs font-semibold text-ink"
                        >
                          {friendRequestCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                  <li>
                    <Link className={linkClasses} href="/groups">
                      Groups
                      {groupInvitationCount > 0 ? (
                        <span
                          aria-label={`${groupInvitationCount} pending group ${groupInvitationCount === 1 ? 'invitation' : 'invitations'}`}
                          className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-surface-muted px-1.5 py-0.5 text-xs font-semibold text-ink"
                        >
                          {groupInvitationCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                  <li>
                    <Link className={linkClasses} href="/events">
                      Events
                    </Link>
                  </li>
                  <li>
                    <Link className={linkClasses} href="/notifications">
                      Notifications
                      {notificationCount > 0 ? (
                        <span
                          aria-label={`${notificationCount} unread ${notificationCount === 1 ? 'notification' : 'notifications'}`}
                          className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-surface-muted px-1.5 py-0.5 text-xs font-semibold text-ink"
                        >
                          {notificationCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                  <li>
                    <Link className={linkClasses} href="/account">
                      Account
                    </Link>
                  </li>
                  <li>
                    <SignOutButton />
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link className={linkClasses} href="/sign-in">
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link className={linkClasses} href="/sign-up">
                      Create account
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>
        {session && !session.user.emailVerified ? (
          <UnverifiedEmailBanner email={session.user.email} />
        ) : null}
      </header>
      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8"
        tabIndex={-1}
      >
        {children}
      </main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-ink-soft">
          <p>A privacy-respecting gathering coordination foundation.</p>
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy notice
          </Link>
        </div>
      </footer>
    </div>
  );
}
