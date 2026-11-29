import type { Metadata } from 'next';
import Link from 'next/link';
import { getSession } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your account',
};

const sections = [
  {
    href: '/account/profile',
    title: 'Profile',
    description: 'Your display name and time zone.',
  },
  {
    href: '/account/security',
    title: 'Security',
    description: 'Password, two-factor authentication, passkeys, and sessions.',
  },
  {
    href: '/account/privacy',
    title: 'Privacy',
    description: 'Consent records, data export, and account deletion.',
  },
];

export default async function AccountPage() {
  const session = await getSession();

  return (
    <section aria-labelledby="account-heading" className="space-y-6">
      <div className="space-y-2">
        <h1 id="account-heading" className="text-2xl font-bold">
          Your account
        </h1>
        <p className="text-slate-700">
          Signed in as {session?.user.name} ({session?.user.email}).
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-3">
        {sections.map((section) => (
          <li
            key={section.href}
            className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold">
              <Link
                href={section.href}
                className="underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                {section.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-slate-700">{section.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
