import type { Database } from '@/server/db/client';
import type { OutboxMessageRow } from '@/server/db/schema';
import {
  claimOutboxMessages,
  markOutboxFailed,
  markOutboxProcessed,
  retryableOutboxToPending,
} from '@/server/jobs/queue';
import type { WorkerLogger } from '@/server/jobs/worker-runner';

export type OutboxHandler = (message: OutboxMessageRow) => Promise<void>;

const MAX_OUTBOX_ATTEMPTS = 5;

export async function processOutboxOnce(
  db: Database,
  handlers: ReadonlyMap<string, OutboxHandler>,
  logger: WorkerLogger,
  batchSize = 10,
): Promise<number> {
  await retryableOutboxToPending(db);
  const messages = await claimOutboxMessages(db, batchSize);

  for (const message of messages) {
    const handler = handlers.get(message.type);

    if (!handler) {
      await markOutboxFailed(
        db,
        message.id,
        new Error(`No handler registered for outbox type: ${message.type}`),
        true,
      );
      continue;
    }

    try {
      await handler(message);
      await markOutboxProcessed(db, message.id);
    } catch (error) {
      logger.error(
        {
          outboxType: message.type,
          errorName: error instanceof Error ? error.name : 'unknown',
        },
        'Outbox message processing failed',
      );
      await markOutboxFailed(
        db,
        message.id,
        error,
        message.attempts >= MAX_OUTBOX_ATTEMPTS,
      );
    }
  }

  return messages.length;
}
