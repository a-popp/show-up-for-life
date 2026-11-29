import { createHash } from 'node:crypto';
import { getDatabase } from '@/server/db/client';
import { outboxMessages } from '@/server/db/schema';
import type {
  SendTransactionalEmailInput,
  TransactionalEmailPayload,
} from '@/server/email/types';

export type { SendTransactionalEmailInput, TransactionalEmailPayload };

function defaultIdempotencyKey(
  type: string,
  payload: TransactionalEmailPayload,
): string {
  return createHash('sha256')
    .update(type)
    .update(payload.to)
    .update(payload.subject)
    .update(payload.text)
    .digest('hex');
}

/**
 * Enqueues a transactional email for delivery through the outbox table.
 * The worker delivers it with the configured mailer adapter. Outside
 * production the dev-capture adapter keeps the message queryable through
 * the development mailbox; no external network calls are made.
 */
export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput,
): Promise<void> {
  const { db } = getDatabase();
  const payload: TransactionalEmailPayload = {
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  };

  await db
    .insert(outboxMessages)
    .values({
      type: input.type,
      payload: payload as Record<string, unknown>,
      idempotencyKey:
        input.idempotencyKey ?? defaultIdempotencyKey(input.type, payload),
    })
    .onConflictDoNothing({
      target: outboxMessages.idempotencyKey,
    });
}
