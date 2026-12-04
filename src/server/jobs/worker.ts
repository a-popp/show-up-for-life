import { randomUUID } from 'node:crypto';
import { closeDatabase, getDatabase } from '@/server/db/client';
import {
  EMAIL_OUTBOX_TYPES,
  emailOutboxHandler,
} from '@/server/email/outbox-handler';
import {
  completeEvent,
  resolveCutoff,
  sendCutoffReminders,
  sendStartReminders,
} from '@/server/events/cutoff';
import { getEvent } from '@/server/events/events';
import { processOutboxOnce } from '@/server/jobs/outbox-processor';
import { installGracefulShutdown } from '@/server/jobs/shutdown';
import { JobWorker } from '@/server/jobs/worker-runner';
import { logger } from '@/server/logging/logger';

const workerId = `worker-${randomUUID()}`;
const { db } = getDatabase();

async function loadEvent(payload: Record<string, unknown>) {
  const eventId = String(payload.eventId ?? '');
  const event = await getEvent(db, eventId);
  if (!event) {
    return null;
  }
  return event;
}

/**
 * Event lifecycle jobs are idempotent and version-aware: rescheduling bumps
 * responseResetVersion, so stale-version jobs no-op naturally.
 */
const handlers = new Map([
  [
    'diagnostic.noop',
    async () => {
      logger.info({ workerId }, 'Processed diagnostic no-op job');
    },
  ],
  [
    'event.cutoff',
    async (job: { payload: Record<string, unknown> }) => {
      const event = await loadEvent(job.payload);
      if (event) {
        await resolveCutoff(db, event, Number(job.payload.version ?? 0));
      }
    },
  ],
  [
    'event.reminder.cutoff',
    async (job: { payload: Record<string, unknown> }) => {
      const event = await loadEvent(job.payload);
      if (event) {
        await sendCutoffReminders(db, event, Number(job.payload.version ?? 0));
      }
    },
  ],
  [
    'event.reminder.start',
    async (job: { payload: Record<string, unknown> }) => {
      const event = await loadEvent(job.payload);
      if (event) {
        await sendStartReminders(db, event, Number(job.payload.version ?? 0));
      }
    },
  ],
  [
    'event.complete',
    async (job: { payload: Record<string, unknown> }) => {
      const event = await loadEvent(job.payload);
      if (event) {
        await completeEvent(db, event);
      }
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
