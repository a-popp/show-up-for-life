import { headers } from 'next/headers';
import { getAuth } from '@/server/auth';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
};

export type SessionResult = {
  user: SessionUser;
  session: { id: string; userId: string; expiresAt: Date };
} | null;

export async function getSession(): Promise<SessionResult> {
  const result = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (!result?.user) {
    return null;
  }

  return {
    user: {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      emailVerified: result.user.emailVerified,
    },
    session: {
      id: result.session.id,
      userId: result.session.userId,
      expiresAt: result.session.expiresAt,
    },
  };
}

export async function requireSession(): Promise<NonNullable<SessionResult>> {
  const session = await getSession();
  if (!session) {
    throw new Error('A signed-in session is required.');
  }
  return session;
}
