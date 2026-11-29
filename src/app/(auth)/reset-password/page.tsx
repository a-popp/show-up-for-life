import type { Metadata } from 'next';
import { ResetPasswordForm } from './reset-password-form';

export const metadata: Metadata = {
  title: 'Choose a new password',
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const resetToken = params.token ?? null;

  return (
    <section
      aria-labelledby="reset-password-heading"
      className="mx-auto max-w-md space-y-6"
    >
      <div className="space-y-2">
        <h1 id="reset-password-heading" className="text-2xl font-bold">
          Choose a new password
        </h1>
      </div>
      <ResetPasswordForm resetToken={resetToken} />
    </section>
  );
}
