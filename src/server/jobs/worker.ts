import { randomUUID } from 'node:crypto';
import { closeDatabase, getDatabase } from '@/server/db/client';
import {
  EMAIL_OUTBOX_TYPES,
  emailOutboxHandler,
} from '@/server/email/outbox-handler';
import { processOutboxOnce } from '@/server/jobs/outbox-processor';
import { installGracefulShutdown } from '@/server/jobs/shutdown';
import { JobWorker } from '@/server/jobs/worker-runner';
import { logger } from '@/server/logging/logger';

const workerId = `worker-${randomUUID()}`;
const { db } = getDatabase();

const handlers = new Map([
  [
    'diagnostic.noop',
    async () => {
      logger.info({ workerId }, 'Processed diagnostic no-op job');
    },
  ],
]);

const worker = new JobWorker({
  db,
  workerId,
  handlers,
  logger,
});

const outboxHandlers = new Map(
  EMAIL_OUTBOX_TYPES.map((type) => [type, emailOutboxHandler]),
);

installGracefulShutdown(() => {
  logger.info({ workerId }, 'Worker shutdown requested');
  worker.stop();
});

logger.info({ workerId }, 'Worker starting');
if (process.argv.includes('--once')) {
  await worker.processOnce();
  await processOutboxOnce(db, outboxHandlers, logger);
} else {
  await worker.start(async () => {
    await processOutboxOnce(db, outboxHandlers, logger);
  });
}
await closeDatabase();
