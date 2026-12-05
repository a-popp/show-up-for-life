# Phase 01 — Identity, profile, and privacy baseline

> **Status:** Implemented in local development (2025)<br>
> **Depends on:** Phase 00<br>
> **Release significance:** Private development alpha prerequisite

This run card is an execution contract for one phase. Do not start implementation until the outstanding questions are resolved, explicitly deferred, or converted into approved assumptions. `../../../design.md` is authoritative for product behavior.

## Purpose

Establish safe accounts before any social graph or invitation behavior exists. Users must understand that authentication and lightweight verification are not safety guarantees, while privacy consent and lifecycle rights are designed in from the start.

## Requirement trace

- Section 3.1 — account creation, authentication, MFA/passkeys
- Task 4 — adults-only age assurance, proportionate verification, and clear non-guarantee of safety
- Task 5 — consent, privacy rights, data minimization

Use `/trace-requirements` before implementation and map concrete tickets/commits back to these requirements.

## Functionality included

- Sign-up, sign-in, logout, session management, and account status handling
- Verified email flow using local/test delivery only
- Passkey and/or TOTP MFA support through Better Auth
- 18+ self-declaration captured at account creation
- Basic profile, display identity, and time-zone selection
- Plain-language consent capture for sensitive optional features
- Initial privacy preference records
- Account export/delete architecture, even if full fulfillment arrives later
- Age-assurance risk workflow foundation for reports/review
- Clear copy that verification does not guarantee user safety

## Explicitly out of scope or deferred

- Third-party identity-document verification
- Public profiles or discoverability before visibility controls exist
- Mailgun production integration or real email delivery
- Behavioral scoring, reliability scoring, or sensitive inference

## Implementation notes for the agent

- Separate authentication identity from public/social profile data.
- Make time-zone handling explicit; never infer or store a time zone without user visibility/control.
- Design deletion/export so later modules register owned data rather than retrofitting every table.
- Use neutral, non-alarming copy for age assurance and verification.

## Data and model changes

- users/profiles/time-zone fields
- Better Auth account/session/verification/MFA tables
- age attestations
- consent records
- audit events
- initial export/delete request tables

## Infrastructure additions or changes

- Better Auth database-backed authentication configuration.
- Local/test email delivery adapter; no external provider mutation.
- No production infrastructure change.

## Test and verification gates

### Required automated checks

- Unit/integration tests for sign-up, verified email state, MFA setup, session revocation, age attestation, and consent capture
- Security tests verifying session cookies and unauthenticated access behavior
- Accessibility checks for authentication and profile forms
- Workspace validation and secret scanning

### Phase-specific acceptance checks

- A new local test user can register, verify email in test mode, configure MFA/passkey where supported, and manage basic profile/time zone.
- Verification limitations and adult-only requirements are plainly disclosed.
- No user is searchable or visible to others merely because an account exists.

Before completion, run `/verify` and the repository validation suite appropriate to the files changed.

## Manual steps for the user

- Review and approve adult-only, verification, privacy, and non-guarantee copy.
- Generate local-only auth secrets; never commit them.
- Decide passkey/TOTP rollout order if both cannot be completed in the phase.

## Outstanding questions before implementation

All resolved through the megaplan decisions recorded in the implementation record below: both TOTP and passkeys shipped (passkeys as a second factor only), non-unique display name, and immediate deletion without a grace period.

## Implementation record

### Decisions applied

1. Email+password sign-in; both TOTP and passkeys ship, with passkeys offered as a second factor only (not passwordless). **Superseded 2026-12-05:** passkeys are now primary credentials satisfying MFA when user-verified, with password+TOTP as the documented fallback — see the authentication policy row in `docs/product/open-decisions.md`. The same change enforced verified email before access; if that enforcement is ever deployed after real users exist, pre-existing unverified sessions must be revoked or expired as part of the rollout, because sign-in enforcement alone does not invalidate already-issued cookies.
2. Non-unique display name, editable at any time; no legal-name requirement.
3. Immediate account deletion with an export offer; no grace period, no retention leverage.
4. Sign-in is allowed before email verification, with a persistent non-blocking banner and resend option.
5. Baseline hardening: minimum 12-character passwords, Have I Been Pwned breach screening, Better Auth rate limiting, and application-level rate limiting on sensitive routes.
6. Transactional email through the existing outbox table with a local dev-capture adapter and a `/dev/mailbox` viewer hidden in production builds and environments (explicitly available only when `APP_ENV=test` in CI).
7. Session checks in server components and route handlers rather than edge middleware.

### What was built

- Better Auth configuration with email+password, TOTP, passkey, and Have I Been Pwned plugins (`src/server/auth.ts`); migration `drizzle/0001_magical_albert_cleary.sql` adds `two_factor`, `passkey`, `user_profiles`, `age_attestations`, `consent_records`, and `audit_events`.
- Orchestrated sign-up (`src/server/account/sign-up.ts`): credential creation, profile, 18+ attestation, privacy-notice consent, and audit event written atomically with compensating cleanup on failure.
- Auth UI: sign-up, sign-in (including the TOTP challenge step), forgot/reset password, unverified-email banner, sign-out.
- Account area: profile editing (display name, user-controlled time zone), security page (password change, TOTP enrollment with backup codes, passkey management, session revocation), privacy page (consent records, JSON export, self-service deletion).
- Privacy architecture: data-owner registry (`src/server/privacy/registry.ts`) so later modules register export/delete behavior instead of retrofitting.
- Email pipeline: outbox adapter, dev-capture mailer, verification and reset templates, worker processing.
- Public privacy notice (`/privacy`) with an immutable versioned registry (`src/server/privacy/notices/`): superseded versions remain readable at `/privacy/<version>`, consent records link to the exact acknowledged text, and new sign-ups always record the registry's current version.
- Environment separation fixes proven by CI failure analysis: database SSL follows `APP_ENV` rather than build mode, trusted auth origins are loopback-aware, and the CI Node job runs with `APP_ENV=test` (which also disables Have I Been Pwned network calls in CI).

### Test evidence

- `tests/unit/account-validation.test.ts`, `rate-limit.test.ts`, `email-templates.test.ts`, `privacy-registry.test.ts`, `dev-mailbox.test.ts`
- `tests/integration/account.test.ts`: atomic sign-up writes, duplicate handling, verification outbox, export contents, deletion cascade and audit anonymization against real PostgreSQL
- `tests/e2e/auth.spec.ts`: full lifecycle in a browser (sign up, verify via dev mailbox, update profile, sign out/in, export download, delete, post-deletion sign-in failure)
- `tests/e2e/accessibility.spec.ts`: axe WCAG 2.x A/AA checks for the auth pages
- TOTP enrollment and two-factor sign-in redirect verified manually against the live development server
- `tests/unit/privacy-notices.test.ts`: registry integrity, consent-version currency, uniqueness
- Full E2E suite reproduced and passes under exact CI conditions (production build, `APP_ENV=test`) after the environment fixes; passkey registration additionally verified manually by the user on a real browser

### Remaining manual steps and deferrals

- Copy review (adult-only, verification non-guarantee, privacy notice) remains a user approval step before public beta.
- Mailgun production integration remains deferred to the deployment phase; only local dev-capture delivery exists.
- The age-assurance report/review workflow is foundation-only (attestation records exist); moderation workflows arrive with Phase 08.
- Have I Been Pwned screening can be disabled for offline development with `HIBP_CHECK=disabled`; it is automatically disabled under test.

## Completion criteria

Accounts can exist without creating any social exposure by default. Privacy and verification constraints are represented in data and UI rather than documentation only. The next phase can build friendships/groups without reworking identity.

## Safety, privacy, and cost boundaries

- Never commit secrets or real dotenv files.
- Do not provision or mutate DigitalOcean/Mailgun resources, send real email, push, or perform destructive actions without explicit approval.
- Preserve privacy-by-default, nonjudgmental copy, and least-privilege access.
- Prefer simple PostgreSQL-backed implementation over additional paid services.
