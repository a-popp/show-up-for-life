export type TransactionalEmailType =
  | 'email.verification'
  | 'email.password_reset'
  | 'email.existing_account_signup';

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
