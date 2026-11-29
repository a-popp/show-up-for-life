import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { haveIBeenPwned, twoFactor } from 'better-auth/plugins';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { getAuthEnv, isProduction } from '@/server/config/env';
import { getDatabase } from '@/server/db/client';
import * as schema from '@/server/db/schema';
import { sendTransactionalEmail } from '@/server/email/send';
import { renderPasswordResetEmail } from '@/server/email/templates/password-reset';
import { renderVerificationEmail } from '@/server/email/templates/verification';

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
    trustedOrigins: isProduction()
      ? [authEnv.BETTER_AUTH_URL]
      : [
          authEnv.BETTER_AUTH_URL,
          'http://localhost:3000',
          'http://127.0.0.1:3000',
        ],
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
