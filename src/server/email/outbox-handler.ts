import { z } from 'zod';
import { getMailer } from '@/server/email/mailer';
import type { TransactionalEmailType } from '@/server/email/types';
import type { OutboxHandler } from '@/server/jobs/outbox-processor';

const payloadSchema = z.object({
  to: z.email(),
  subject: z.string().min(1),
  text: z.string().min(1),
  html: z.string().min(1),
});

export const EMAIL_OUTBOX_TYPES: readonly TransactionalEmailType[] = [
  'email.verification',
  'email.password_reset',
  'email.existing_account_signup',
];

export const emailOutboxHandler: OutboxHandler = async (message) => {
  const payload = payloadSchema.parse(message.payload);
  const mailer = getMailer();
  await mailer.send(payload);
};
