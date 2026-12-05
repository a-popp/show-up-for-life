import type { Metadata } from 'next';
import Link from 'next/link';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = {
  title: 'Sign in',
};

const linkClasses =
  'text-accent underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export default function SignInPage() {
  return (
    <section
      aria-labelledby="sign-in-heading"
      className="mx-auto max-w-md space-y-6 pt-10"
    >
      <div className="space-y-2">
        <h1
          id="sign-in-heading"
          className="text-3xl font-bold tracking-tight text-ink"
        >
          Sign in
        </h1>
      </div>
      <div className="rounded-lg border border-line bg-surface p-6 shadow-sm">
        <SignInForm />
      </div>
      <div className="space-y-1 text-sm text-ink-soft">
        <p>
          <Link href="/forgot-password" className={linkClasses}>
            Forgot your password?
          </Link>
        </p>
        <p>
          Need an account?{' '}
          <Link href="/sign-up" className={linkClasses}>
            Create one
          </Link>
        </p>
      </div>
    </section>
  );
}
