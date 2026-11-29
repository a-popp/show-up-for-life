import type { Metadata } from 'next';
import Link from 'next/link';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = {
  title: 'Sign in',
};

export default function SignInPage() {
  return (
    <section
      aria-labelledby="sign-in-heading"
      className="mx-auto max-w-md space-y-6"
    >
      <div className="space-y-2">
        <h1 id="sign-in-heading" className="text-2xl font-bold">
          Sign in
        </h1>
      </div>
      <SignInForm />
      <div className="space-y-1 text-sm text-slate-700">
        <p>
          <Link
            href="/forgot-password"
            className="underline underline-offset-4"
          >
            Forgot your password?
          </Link>
        </p>
        <p>
          Need an account?{' '}
          <Link href="/sign-up" className="underline underline-offset-4">
            Create one
          </Link>
        </p>
      </div>
    </section>
  );
}
