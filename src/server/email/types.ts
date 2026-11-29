export type TransactionalEmailType =
  'email.verification' | 'email.password_reset';

export type TransactionalEmailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type SendTransactionalEmailInput = TransactionalEmailPayload & {
  type: TransactionalEmailType;
  idempotencyKey?: string;
};
