# Requirements traceability

This lightweight matrix connects `design.md` requirements to implementation and test evidence. Product behavior remains largely unimplemented; Phase 00 established the application foundation and supporting evidence.

| Requirement | Scope | Implementation status | Test/evidence | Notes |
| --- | --- | --- | --- | --- |
| Task 3 | Core application development | Not implemented | None | Includes accounts, events, groups, notifications, browser support |
| 3.1 | Accounts, identity, profiles | Implemented in local development | `src/server/auth.ts`; `src/server/account/sign-up.ts`; `tests/integration/account.test.ts`; `tests/e2e/auth.spec.ts` | Email+password, TOTP, passkeys-as-2FA, email verification, sessions; production email delivery deferred |
| 3.2 | Plans and event types | Not implemented | None | Recurring, one-off planned, spontaneous |
| 3.3 | Honest commitment | Not implemented | None | OD-1 resolved: firm-commitment model; workflow behavior still pending |
| 3.4 | Considerate cancellation | Not implemented | None | No forced disclosure of private reasons |
| 3.5 | Resilient gatherings | Not implemented | None | Flexible sizes, waitlists, thresholds |
| 3.6 | Groups/community and friendship | Not implemented | None | OD-2 resolved: mutual friendship |
| 3.7 | Notifications/reminders | Not implemented | None | Configurable by event type and filters |
| 3.8 | Browser support | Not implemented | None | Current major desktop/mobile browsers |
| 3.9 | Event-type workflows | Not implemented; timing configuration started | `src/server/config/product.ts`; `tests/unit/product-config.test.ts` | Spontaneous response-window defaults/constraints are configurable; workflow behavior still pending |
| 3.10 | Availability and visibility | Not implemented; timing configuration started | `src/server/config/product.ts`; `tests/unit/product-config.test.ts` | Spontaneous availability duration defaults are configurable; visibility behavior still pending and remains off by default |
| 3.11 | Location/proximity | Not implemented | None | No real-time/device location initially |
| 3.12 | Filters/eligibility | Not implemented | None | Transparency and fairness requirements |
| 3.13 | Minimum-attendance thresholds | Not implemented; timing configuration started | `src/server/config/product.ts`; `tests/unit/product-config.test.ts` | OD-5 resolved; 24-hour lead-time default is configurable; threshold behavior still pending |
| Task 4 | Trust and safety | Foundation started | 18+ attestation in `tests/integration/account.test.ts`; verification non-guarantee copy on sign-up page | Attestation records exist; report/review workflows arrive with Phase 08 |
| Task 5 | Privacy/data protection | Baseline implemented | `src/server/privacy/`; export/delete proven in `tests/integration/account.test.ts` and `tests/e2e/auth.spec.ts`; notice registry in `tests/unit/privacy-notices.test.ts` | Consent records, JSON export, immediate deletion with audit anonymization, data-owner registry for later modules, public versioned privacy notice at `/privacy` |
| Task 6 | Reliability signals/fairness | Not implemented | None | Must avoid shaming/penalties |
| Task 7 | Ethical design/wellbeing | Not implemented | None | High-priority constraint |
| Task 8 | Accessibility/inclusion | Foundation started | `tests/component/app-shell.test.tsx`; `tests/e2e/accessibility.spec.ts` | WCAG 2.2 AA direction; product UX not yet implemented |
| Task 9 | Security | Foundation plus auth hardening implemented | `tests/unit/rate-limit.test.ts`; Better Auth rate limiting, HIBP screening, session sign-out in `tests/e2e/auth.spec.ts` | Min-12 passwords, breach screening, origin checking, application-level rate limits on sensitive routes |
| Task 10 | Technology/architecture | Foundation implemented | `src/server`; `docker-compose.yml`; `drizzle/0000_lying_riptide.sql`; `src/server/jobs`; `src/server/config/product.ts` | TypeScript modular monolith, PostgreSQL, explicit migrations, same-app worker entrypoint, typed product timing configuration |
| Task 11 | Responsible AI (conditional) | Not implemented | None | No product AI without explicit approval |
| Task 12 | Analytics/measurement | Not implemented | None | Privacy-preserving measurement required |
| Task 13 | Testing | Foundation implemented | `tests/unit`; `tests/component`; `tests/integration`; `tests/e2e` | Requirement-specific product tests remain mandatory as behavior is added |
| Task 14 | Documentation | Foundation documented | `README.md`; architecture/security/run-card updates | Product docs must continue evolving with implementation |

Update this matrix whenever implementing or changing product behavior. Link test files, migration notes, review evidence, or manual verification notes in the evidence column.
