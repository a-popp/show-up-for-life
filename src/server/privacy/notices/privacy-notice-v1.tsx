export function PrivacyNoticeV1Content() {
  return (
    <div className="space-y-8">
      <section aria-labelledby="collect-heading" className="space-y-3">
        <h2 id="collect-heading" className="text-lg font-semibold">
          What we collect
        </h2>
        <ul className="list-disc space-y-2 pl-6 text-slate-700">
          <li>
            <strong>Account details:</strong> your email address, display name,
            and the time zone you choose. Your display name does not have to be
            your legal name.
          </li>
          <li>
            <strong>Sign-in security:</strong> your password stored only as a
            cryptographic hash, plus optional two-factor secrets and passkeys.
            We can never read your password.
          </li>
          <li>
            <strong>Attestations and consents:</strong> the record that you
            confirmed you are 18 or older, and the version of this notice you
            acknowledged, with timestamps.
          </li>
          <li>
            <strong>Account events:</strong> a security audit trail such as
            account creation and deletion.
          </li>
          <li>
            <strong>Sessions:</strong> the devices and browsers signed in to
            your account, so you can review and revoke them.
          </li>
        </ul>
      </section>

      <section aria-labelledby="never-heading" className="space-y-3">
        <h2 id="never-heading" className="text-lg font-semibold">
          What we never do
        </h2>
        <ul className="list-disc space-y-2 pl-6 text-slate-700">
          <li>We never sell or rent your personal data.</li>
          <li>We never show advertising or use advertising trackers.</li>
          <li>
            We never infer sensitive traits about you, score your reliability as
            a person, or use your behavior to pressure you.
          </li>
          <li>
            We never store or change your time zone without you choosing it
            yourself.
          </li>
          <li>
            Your account is not publicly visible or searchable merely because it
            exists.
          </li>
        </ul>
      </section>

      <section aria-labelledby="third-parties-heading" className="space-y-3">
        <h2 id="third-parties-heading" className="text-lg font-semibold">
          Third parties that process limited data
        </h2>
        <ul className="list-disc space-y-2 pl-6 text-slate-700">
          <li>
            <strong>Have I Been Pwned</strong> helps us check whether a password
            you choose has appeared in a public data breach. Only a short prefix
            of the password&rsquo;s hash is sent, using a privacy technique
            called k-anonymity; your password itself never leaves this service,
            and the provider cannot recover it.
          </li>
          <li>
            Transactional email delivery (verification and password reset
            messages) will use an email delivery provider, which will be listed
            here before launch. During development, emails are captured locally
            and never sent.
          </li>
        </ul>
      </section>

      <section aria-labelledby="rights-heading" className="space-y-3">
        <h2 id="rights-heading" className="text-lg font-semibold">
          Your rights and controls
        </h2>
        <ul className="list-disc space-y-2 pl-6 text-slate-700">
          <li>
            <strong>Export everything</strong> stored about your account as a
            JSON file, whenever you like, from your account privacy page. It is
            generated fresh each time and never stored on the server.
          </li>
          <li>
            <strong>Delete your account</strong> at any time, immediately and
            without talking to anyone. Your profile, attestations, consents, and
            sessions are removed. Security audit events are anonymized — the
            record that an event happened is kept, but it is no longer connected
            to you.
          </li>
          <li>
            <strong>Correct your data</strong> by editing your display name and
            time zone at any time.
          </li>
        </ul>
      </section>

      <section aria-labelledby="retention-heading" className="space-y-3">
        <h2 id="retention-heading" className="text-lg font-semibold">
          Retention
        </h2>
        <p className="text-slate-700">
          We keep your account data only until you delete your account.
          Anonymized audit events may be retained for security purposes, but
          they cannot be traced back to you.
        </p>
      </section>

      <section aria-labelledby="cookies-heading" className="space-y-3">
        <h2 id="cookies-heading" className="text-lg font-semibold">
          Cookies
        </h2>
        <p className="text-slate-700">
          We use only the essential session cookie that keeps you signed in. No
          analytics, advertising, or third-party tracking cookies.
        </p>
      </section>

      <section aria-labelledby="changes-heading" className="space-y-3">
        <h2 id="changes-heading" className="text-lg font-semibold">
          Changes to this notice
        </h2>
        <p className="text-slate-700">
          If this notice changes in a way that affects what you have agreed to,
          we will tell you and ask you to acknowledge the new version — silence
          is never consent.
        </p>
      </section>
    </div>
  );
}
