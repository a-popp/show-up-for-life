import { isProduction } from '@/server/config/env';
import { logger } from '@/server/logging/logger';
import type { TransactionalEmailPayload } from '@/server/email/types';

export interface Mailer {
  send: (payload: TransactionalEmailPayload) => Promise<void>;
}

/**
 * Development/test adapter: delivery is capturing the message in the
 * outbox row itself, which the development mailbox page reads. No
 * network calls are made.
 */
const devCaptureMailer: Mailer = {
  async send(payload) {
    logger.info(
      { to: payload.to, subject: payload.subject },
      'dev-capture mailer accepted transactional email',
    );
  },
};

export function getMailer(): Mailer {
  const adapter = process.env.EMAIL_ADAPTER ?? 'dev-capture';

  if (adapter === 'dev-capture') {
    if (isProduction()) {
      throw new Error(
        'EMAIL_ADAPTER=dev-capture is not allowed in production. Configure a real mail adapter before deploying.',
      );
    }
    return devCaptureMailer;
  }

  throw new Error(
    `Unsupported EMAIL_ADAPTER value: ${adapter}. Supported values: dev-capture.`,
  );
}
