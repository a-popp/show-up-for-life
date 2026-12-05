export default function HomePage() {
  return (
    <section aria-labelledby="foundation-heading" className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-wide text-slate-600">
          Application foundation
        </p>
        <h1
          id="foundation-heading"
          className="text-3xl font-bold tracking-tight"
        >
          Show Up For Life
        </h1>
        <p className="max-w-2xl text-lg text-slate-700">
          Show Up For Life is being built to help people plan in-person
          gatherings without pressure. You can create an account now, connect
          with friends, form groups, and plan one-off gatherings.
        </p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Current status</h2>
        <p className="mt-2 text-slate-700">
          Accounts, email verification, multi-factor authentication,
          friendships, groups, one-off event planning, and data export and
          deletion are available. Reminders, notification preferences, and
          recurring events are still being built.{' '}
          <a href="/sign-up" className="underline underline-offset-4">
            Create an account
          </a>{' '}
          or{' '}
          <a href="/sign-in" className="underline underline-offset-4">
            sign in
          </a>
          .
        </p>
      </div>
    </section>
  );
}
