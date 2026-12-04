# Phase 03 — Core event engine and one-off planned events

> **Status:** Implemented<br>
> **Depends on:** Phases 01–02<br>
> **Release significance:** Private alpha possible for trusted test users only

This run card is an execution contract for one phase. Do not start implementation until the outstanding questions are resolved, explicitly deferred, or converted into approved assumptions. `../../../design.md` is authoritative for product behavior.

## Purpose

Prove the central commitment model using the simplest event type. This phase establishes event lifecycle, invitations, RSVP resolution, capacity/waitlist behavior, cancellation, and plain-language commitment communication.

## Requirement trace

- Section 3.2 — plans and events
- Section 3.3 — honest commitment and cutoff resolution
- Section 3.9(b) — one-off planned event workflow
- Section 1.2 — nonjudgmental framing
- Task 7 — nonjudgmental commitment/withdrawal
- Section 8.1 — follow-through and cancellation measurement prerequisites

Use `/trace-requirements` before implementation and map concrete tickets/commits back to these requirements.

## Functionality included

- One-off planned event creation/edit/cancel/reschedule workflow
- Event draft/published lifecycle
- Host and co-host model if approved
- Invitations to existing eligible users
- RSVP states: yes, no, undecided until cutoff, expired/withdrawn as applicable
- Automatic conversion of unresolved undecided responses to No at cutoff
- Capacity and waitlist basics
- Cancellation and reschedule notifications in-app
- Transparent committed attendee count including host where applicable
- Plain-language explanation of what commitment means

## Explicitly out of scope or deferred

- Recurring events and series
- Spontaneous events
- Minimum thresholds
- Exact proximity/location-aware matching
- Production email delivery
- Reliability scoring

## Implementation notes for the agent

- Model invitations/RSVPs separately from event status.
- Use explicit server time calculations and event time zones.
- Cancellation/rescheduling must be easy and nonjudgmental while preserving auditability.
- Do not permit silent post-cutoff response edits; use explicit cancellation/withdrawal semantics.

## Data and model changes

- events/occurrences
- event hosts
- venues or venue descriptors
- event invitations
- event RSVPs
- waitlist entries
- event cancellations
- event status history
- minimal notification records

## Infrastructure additions or changes

- Uses database job/outbox primitives from Phase 00.
- No external services or production deployment changes.

## Test and verification gates

### Required automated checks

- Unit/property tests for cutoff resolution across time zones
- Integration tests for RSVP/waitlist/capacity transitions
- Authorization tests for host/invitee/non-invitee access
- E2E test for create → invite → commit → cutoff/cancel
- Accessibility checks for event creation and response flows

### Phase-specific acceptance checks

- A host can create a one-off event, invite users, receive firm commitments, and cancel/reschedule without ambiguous attendee state.
- At cutoff, no unresolved undecided response remains.
- Committed counts are understandable and do not hide whether the host is included.

Before completion, run `/verify` and the repository validation suite appropriate to the files changed.

## Manual steps for the user

- Review event commitment and cancellation copy.
- Select initial event category taxonomy if categories are required in the first UI.
- Run trusted-user exploratory testing if desired before proceeding.


## Implementation record (Phase 03 complete)

### Decisions made during planning

1. **Event-instance model (VRChat-style).** Visibility is one enum of eight levels (`invite`, `invite_plus`, `friends`, `friends_plus`, `public`, `group`, `group_plus`, `group_public`); permission evaluation is pure functions over pre-fetched relationship facts — no permission flags in the schema. Authoritative statement: `docs/product/event-permissions.md`.
2. **Co-hosts included in the first implementation** — designated directly by the host from committed attendees, no acceptance flow.
3. **Full invitation power for attendees in plus variants** — invitations spread transitively along existing relationship edges. Inviter attribution is always visible (accountability).
4. **Public events in scope** with a three-valued stranger join policy (`direct_rsvp` / `approval` / `closed`); schema-enforced coherence with the visibility level.
5. **Invitation requires a contact pathway** — inviter and invitee must be friends or share a group. Total strangers cannot be invited; failures are indistinguishable.
6. **Join-request approval creates an ordinary invitation** — there is no special "approved" fact; the permission matrix stays uniform.
7. **Spot-holding: undecided holds nothing, ever.** Capacity counts hosts plus committed yeses only. The waitlist is the yes-queue and joining it is a firm commitment. Every yes vacancy promotes the FIFO head synchronously in the same transaction.
8. **Waitlist joining post-cutoff follows `acceptsLateJoiners`; promotions do not** — promotion honors a pre-existing commitment.
9. **`acceptsLateJoiners` defaults to false** — firm headcounts are the point for most events.
10. **Rescheduling resets all responses** and bumps `responseResetVersion`; version-keyed jobs make stale cutoff/reminder jobs no-op.
11. **Commitment conflicts are private warnings, never blocks** — overlapping yeses and waitlists are allowed; nothing about conflicts ever reaches hosts or other users (strict privacy invariant). Endtime-less events use an internal 3-hour overlap heuristic.
12. **Succession mirrors groups exactly** — the host optionally designates a successor co-host; on account deletion a valid designee inherits, otherwise the event cancels neutrally. Group-sponsored events belong to the group.
13. **Default cutoff: 24 hours before start** when the host does not choose one.
14. **Initial category taxonomy:** socializing, food and drink, outdoors, games, sports, arts, music, learning, volunteering, wellness, other.
15. **In-app notifications only** — a generic notifications table; email delivery remains deferred.

### Agent-decided implementation details

- Approval-power design: invitations are the single power-granting mechanism across the whole matrix.
- `VENUE_TYPES` are descriptive (`public_venue`, `private_home`, `online`, `other`) — exact addresses stay optional by design.
- The management plane verifies actor authority in the service layer (`assertEventGovernance` / `assertEventHost`), not in route handlers — the checks cannot be bypassed by future callers.

### Test evidence

- 18/18 permission-matrix truth-table unit tests (`tests/unit/event-permissions.test.ts`).
- 19/19 integration tests against real PostgreSQL (`tests/integration/events.test.ts`): lifecycle, capacity/waitlist promotion, cutoff conversion, stale-version no-op, reschedule reset, block enforcement (silent invitation prevention, discovery filtering), approval flow, group events, succession both ways, and negative authorization regression tests (non-governance publish/edit/remove, co-host management boundaries, browser invitation power).
- 2/2 E2E lifecycle tests including axe checks on `/events`, `/events/new`, `/events/discover`, `/notifications`, and the event detail page.

### Deferrals carried forward

- Email delivery of notifications (Phase 04).
- Recurring events, spontaneous events, thresholds (later phases).

## Outstanding questions before implementation (resolved — see implementation record)

1. What is the initial event category/tag taxonomy?
2. Are co-hosts required in the first implementation or deferrable?
3. Can hosts invite only existing registered users, or is email-based non-user invitation in scope later?
4. What default cutoff should apply when the host does not choose one?

## Completion criteria

The application has a functioning commitment engine for one-off events. All subsequent event types can extend this engine rather than introduce a parallel workflow.

## Safety, privacy, and cost boundaries

- Never commit secrets or real dotenv files.
- Do not provision or mutate DigitalOcean/Mailgun resources, send real email, push, or perform destructive actions without explicit approval.
- Preserve privacy-by-default, nonjudgmental copy, and least-privilege access.
- Prefer simple PostgreSQL-backed implementation over additional paid services.
