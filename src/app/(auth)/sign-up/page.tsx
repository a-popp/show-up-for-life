import type { Metadata } from 'next';
import Link from 'next/link';
import { SignUpForm } from './sign-up-form';

export const metadata: Metadata = {
  title: 'Create your account',
};

export default function SignUpPage() {
  return (
    <section
      aria-labelledby="sign-up-heading"
      className="mx-auto max-w-md space-y-6"
    >
      <div className="space-y-2">
        <h1 id="sign-up-heading" className="text-2xl font-bold">
          Create your account
        </h1>
        <p className="text-slate-700">
          Accounts are for adults 18 and older. Email verification and
          multi-factor authentication help protect your account, but they are
          not proof that any person is who they claim to be or that they are
          safe to meet.
        </p>
      </div>
      <SignUpForm />
      <p className="text-sm text-slate-700">
        Already have an account?{' '}
        <Link href="/sign-in" className="underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </section>
  );
}
