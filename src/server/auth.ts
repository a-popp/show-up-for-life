import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { haveIBeenPwned, twoFactor } from 'better-auth/plugins';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { eq } from 'drizzle-orm';
import { getAuthEnv } from '@/server/config/env';
import { getDatabase } from '@/server/db/client';
import * as schema from '@/server/db/schema';
import { sendTransactionalEmail } from '@/server/email/send';
import { renderExistingAccountSignUpEmail } from '@/server/email/templates/existing-account-signup';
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
      // Verified email is the product's identity/trust anchor (confirmed
      // open decision: verified email plus behavioral controls, no
      // third-party ID verification). Requiring it also switches Better
      // Auth sign-up to non-enumerating generic duplicate responses.
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      // Only reachable for the mailbox owner: the public sign-up response
      // stays generic either way. The daily-bucket idempotency key means
      // repeated attempts in one day enqueue at most one notification —
      // enough to alert the owner without letting strangers spam them.
      onExistingUserSignUp: async ({ user: existingUser }) => {
        const rendered = renderExistingAccountSignUpEmail();
        const dayBucket = new Date().toISOString().slice(0, 10);
        await sendTransactionalEmail({
          type: 'email.existing_account_signup',
          to: existingUser.email,
          idempotencyKey: `existing-account-signup:${existingUser.id}:${dayBucket}`,
          ...rendered,
        });
      },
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
      sendOnSignIn: true,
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
      // Edge defense against internet-facing abuse, active in production
      // deployments only. In development/test the server is a loopback,
      // single-user, throwaway-database context — and end-to-end suites
      // legitimately create many accounts in quick succession, so the
      // limiter only causes lockout friction there. Production deployment
      // requires APP_ENV=production (documented launch gate), which
      // re-enables this together with database SSL.
      enabled: process.env.APP_ENV === 'production',
    },
    trustedOrigins: computeTrustedOrigins(authEnv.BETTER_AUTH_URL),
    plugins: [
      twoFactor({
        issuer: 'Show Up For Life',
      }),
      passkey({
        rpID,
        rpName: 'Show Up For Life',
        // Passkeys are primary credentials here, not a second factor.
        // Requiring user verification means every ceremony includes the
        // device-unlock proof (biometric/PIN), which is what makes a
        // passkey a phishing-resistant multi-factor credential on its own.
        authenticatorSelection: {
          userVerification: 'required',
        },
        authentication: {
          // The passkey verify endpoint creates a session directly after
          // cryptographic verification and never consults emailVerified —
          // without this check passkeys would bypass the verified-email
          // requirement. Runs before the counter update and session
          // creation; throwing aborts the sign-in.
          afterVerification: async ({ clientData }) => {
            const passkeyRows = await db
              .select()
              .from(schema.passkey)
              .where(eq(schema.passkey.credentialID, clientData.id))
              .limit(1);
            const passkeyRow = passkeyRows[0];
            if (!passkeyRow) {
              return;
            }
            const userRows = await db
              .select()
              .from(schema.user)
              .where(eq(schema.user.id, passkeyRow.userId))
              .limit(1);
            const passkeyUser = userRows[0];
            if (passkeyUser && !passkeyUser.emailVerified) {
              throw new APIError('FORBIDDEN', {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Email not verified',
              });
            }
          },
        },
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
