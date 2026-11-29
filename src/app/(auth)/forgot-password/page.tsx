import type { Metadata } from 'next';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata: Metadata = {
  title: 'Reset your password',
};

export default function ForgotPasswordPage() {
  return (
    <section
      aria-labelledby="forgot-password-heading"
      className="mx-auto max-w-md space-y-6"
    >
      <div className="space-y-2">
        <h1 id="forgot-password-heading" className="text-2xl font-bold">
          Reset your password
        </h1>
        <p className="text-slate-700">
          Enter the email address for your account and we will send a reset link
          if the account exists.
        </p>
      </div>
      <ForgotPasswordForm />
    </section>
  );
}
