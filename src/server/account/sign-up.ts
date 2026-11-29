import { eq } from 'drizzle-orm';
import { getAuth } from '@/server/auth';
import { writeAuditEvent } from '@/server/audit';
import { getDatabase } from '@/server/db/client';
import {
  ageAttestations,
  consentRecords,
  user,
  userProfiles,
} from '@/server/db/schema';
import {
  AGE_ATTESTATION_VERSION,
  PRIVACY_NOTICE_VERSION,
  signUpSchema,
} from '@/server/validation/account';

export type SignUpResult =
  | { ok: true; userId: string; responseHeaders: Headers }
  | { ok: false; status: number; message: string };

/**
 * Orchestrated sign-up: creates the credential account through Better
 * Auth and then writes the profile, age attestation, consent record, and
 * audit event in one transaction. If the side writes fail, the just-created
 * user row is deleted as compensation so no unattested account remains.
 */
export async function orchestrateSignUp(
  input: unknown,
  headers: Headers,
): Promise<SignUpResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? 'Please check the sign-up form.';
    return { ok: false, status: 400, message };
  }

  const { email, password, displayName } = parsed.data;
  const auth = getAuth();

  let signUpResponse: Response;
  try {
    signUpResponse = await auth.api.signUpEmail({
      body: { email, password, name: displayName },
      headers,
      asResponse: true,
    });
  } catch {
    return {
      ok: false,
      status: 500,
      message:
        'Something went wrong while creating the account. Please try again.',
    };
  }

  if (!signUpResponse.ok) {
    let message =
      'The account could not be created. Please check the details and try again.';
    try {
      const body = (await signUpResponse.clone().json()) as {
        code?: string;
        message?: string;
      };
      if (body.code?.startsWith('USER_ALREADY_EXISTS')) {
        message =
          'An account with this email address already exists. Try signing in instead.';
      } else if (
        typeof body.message === 'string' &&
        body.message.toLowerCase().includes('compromised')
      ) {
        message =
          'This password appears in a public data breach. Please choose a different one.';
      }
    } catch {
      // keep the generic message
    }
    return { ok: false, status: signUpResponse.status, message };
  }

  let userId: string | undefined;
  try {
    const body = (await signUpResponse.clone().json()) as {
      user?: { id?: string };
    };
    userId = body.user?.id;
  } catch {
    userId = undefined;
  }

  if (!userId) {
    return {
      ok: false,
      status: 500,
      message:
        'The account was created but its details could not be read. Please try signing in.',
    };
  }

  const { db } = getDatabase();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(userProfiles).values({ userId });
      await tx.insert(ageAttestations).values({
        userId,
        attestationVersion: AGE_ATTESTATION_VERSION,
      });
      await tx.insert(consentRecords).values({
        userId,
        consentType: 'privacy_notice',
        consentVersion: PRIVACY_NOTICE_VERSION,
      });
      await writeAuditEvent(tx as never, {
        userId,
        eventType: 'account.created',
      });
    });
  } catch {
    await db.delete(user).where(eq(user.id, userId));
    return {
      ok: false,
      status: 500,
      message:
        'Something went wrong while finishing the account setup. Please try again.',
    };
  }

  return { ok: true, userId, responseHeaders: signUpResponse.headers };
}
