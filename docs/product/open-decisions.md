# Product decision register

`design.md` is authoritative. This register restates Appendix B and records the human review required by that document. Where a decision is marked resolved here, the resolution is the current approved product decision. Use “project owner” rather than “Acme Inc” or “COR” in new documentation and user-facing operational language.

| ID | Decision | Proposed default / current text | Owner decision | Implementation impact | Status |
| --- | --- | --- | --- | --- | --- |
| OD-1 | Commitment wording (3.3) | No final “Maybe”/“Tentative”; undecided converts to “No” at cutoff | Confirmed 2026-11-28 | RSVP state machine, cutoff jobs, copy, notifications, tests | Resolved — firm-commitment model |
| OD-2 | Friendship model (3.6) | To be confirmed: mutual or one-way | Confirmed during megaplanning | Relationship graph, visibility, eligibility, privacy controls | Resolved — mutual friendship |
| OD-3 | Visibility defaults (3.10) | Availability and attendee-search visibility off by default | Confirmed during megaplanning | Default settings, onboarding copy, host search behavior | Resolved — off by default; explicit opt-in |
| OD-4 | Proposed timings | Spontaneous response window 30 min (10 min–2 hr); spontaneous availability 2 hr (max 12 hr); threshold lead time 24 hr | Approved proposed values 2026-11-28 | Configuration schema, validation, scheduling jobs, tests | Resolved — approved timing values |
| OD-5 | Minimum-threshold rules (3.13) | Host counting and return-to-pending behavior need confirmation | Confirmed during megaplanning | Threshold state machine, notifications, host/invitee copy | Resolved — host counts; pre-deadline drops return event to pending |
| OD-6 | Language support (8.2) | English initial assumption; other languages undecided | Confirmed during megaplanning | i18n architecture, content workflow, accessibility testing | Resolved — English at launch; architecture must remain i18n-ready |
| OD-7 | Service levels and targets (8.1, 8.2) | 99.0% monthly availability; RTO/RPO 24 hours; critical/high security findings closed within 15/30 days; blocking accessibility defects resolved within 30 days | Approved 2026-11-28 | Instrumentation, alerting, capacity/cost planning | Resolved — approved hobby-scale targets |
| OD-8 | Terminology | COR/Acme terminology adapted from contracting language | Approved “project owner” 2026-11-28 | Documentation, admin labels, future legal/privacy copy | Resolved — use “project owner” |

All Appendix B decisions are resolved as of 2026-11-28. New implementation questions should be recorded separately rather than retroactively treated as Appendix B open decisions.

## Confirmed supplementary planning inputs

These inputs were confirmed during megaplanning and are reflected in the phase run cards under `run-cards/`:

| Decision | Confirmed direction | Implementation impact |
| --- | --- | --- |
| Launch geography | United States first | USA postal/city reference data, time-zone handling, privacy/legal analysis |
| Group visibility | Group owner chooses invite-only, private-but-searchable, or public | Group schema, discovery, membership, moderation, search behavior |
| Identity/trust verification | Verified email plus behavioral/trust controls; no third-party ID verification initially | Authentication design, report/moderation workflows, user-facing safety copy |
| Notification channels | In-app notifications plus transactional email; no SMS/push initially | Notification schema, Mailgun adapter boundary, cost control |
| Reliability indicator | No default indicator; any future implementation is opt-in, user-controlled, and non-punitive | Deferred optional phase; data model must avoid unfair inference |
| Short-lead thresholds | Thresholds remain optional, but normal non-spontaneous validation applies; invalid timing must be explained rather than special-cased | Event validation and host-facing copy |
| Exact-address geocoding | Recommended deferral pending provider/privacy review | Initial location phase uses USA postal/city and named areas only |
| Block enforcement semantics | Silent either-direction blocking with a governance visibility exception inside groups; contact pathways never excepted; nothing ever revealed | Contract in `block-enforcement.md` implemented in Phase 02; binding on all future modules with user-to-user visibility or contact, including the Phase 03+ event-attendance warning |
| Event permission model | Eight visibility levels with pure-function permission evaluation over relationship facts; undecided never holds capacity; conflicts are private warnings only | Contract in `event-permissions.md` implemented in Phase 03; binding on all future event types (recurring, spontaneous, thresholds) |
| Authentication policy | Email verification is enforced before access (not advisory); passkeys are primary credentials — a user-verified passkey ceremony satisfies MFA on its own, password+TOTP remains the documented fallback; account creation must not reveal whether an email is registered | Confirmed 2026-12-05. Supersedes the Phase 01 implementation note that passkeys ship as a second factor only. Auth configuration, sign-in/sign-up UX, security copy, enumeration-resistant sign-up responses |

Implementation rule: implement approved product-behavior defaults behind configuration when they affect runtime behavior. Operational service targets are release/operations constraints rather than feature flags. Do not treat configuration values as permission to bypass confirmed safety, privacy, or wellbeing requirements.
