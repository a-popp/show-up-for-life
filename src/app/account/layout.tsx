import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getSession } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect('/sign-in');
  }

  return <>{children}</>;
}
