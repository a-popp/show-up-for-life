import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { haveIBeenPwned, twoFactor } from 'better-auth/plugins';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { getAuthEnv } from '@/server/config/env';
import { getDatabase } from '@/server/db/client';
import * as schema from '@/server/db/schema';
import { sendTransactionalEmail } from '@/server/email/send';
import { renderPasswordResetEmail } from '@/server/email/templates/password-reset';
import { renderVerificationEmail } from '@/server/email/templates/verification';

/**
 * Loopback URLs are equivalent in local development and CI: browsers and
 * tools reach the server as both localhost and 127.0.0.1. Trust both forms
 * only when the configured base URL is itself loopback; real production
 * domains are trusted exactly as configured.
 */
function computeTrustedOrigins(baseUrl: string): string[] {
  const url = new URL(baseUrl);
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    return [baseUrl];
  }
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  return [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
}

function isHibpCheckEnabled(): boolean {
  if (process.env.HIBP_CHECK === 'disabled') {
    return false;
  }
  return process.env.APP_ENV !== 'test' && process.env.NODE_ENV !== 'test';
}

export function createAuth() {
  const authEnv = getAuthEnv();
  const { db } = getDatabase();
  const rpID = new URL(authEnv.BETTER_AUTH_URL).hostname;

  return betterAuth({
    appName: 'Show Up For Life',
    baseURL: authEnv.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const rendered = renderPasswordResetEmail(url);
        await sendTransactionalEmail({
          type: 'email.password_reset',
          to: user.email,
          ...rendered,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        const rendered = renderVerificationEmail(url);
        await sendTransactionalEmail({
          type: 'email.verification',
          to: user.email,
          ...rendered,
        });
      },
    },
    rateLimit: {
      enabled: true,
    },
    trustedOrigins: computeTrustedOrigins(authEnv.BETTER_AUTH_URL),
    plugins: [
      twoFactor({
        issuer: 'Show Up For Life',
      }),
      passkey({
        rpID,
        rpName: 'Show Up For Life',
      }),
      haveIBeenPwned({ enabled: isHibpCheckEnabled() }),
    ],
  });
}

let authInstance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  authInstance ??= createAuth();
  return authInstance;
}
