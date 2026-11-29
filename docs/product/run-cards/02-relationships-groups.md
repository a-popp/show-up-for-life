# Phase 02 — Friendships, blocking, and groups

> **Status:** Implemented in local development (2025)<br>
> **Depends on:** Phase 01<br>
> **Release significance:** Private development alpha prerequisite

This run card is an execution contract for one phase. Do not start implementation until the outstanding questions are resolved, explicitly deferred, or converted into approved assumptions. `../../../design.md` is authoritative for product behavior.

## Purpose

Create the trusted relationship graph and group structures that later control invitations, availability visibility, group coordination, and safety enforcement. Friendship is mutual, and blocking is a global enforcement primitive.

## Requirement trace

- Section 3.6 — friendships, groups, and community membership
- Confirmed decision — mutual friendship
- Confirmed decision — group visibility owner-controlled as invite-only, private-searchable, or public
- Task 4 — blocking/reporting/exit interaction

Use `/trace-requirements` before implementation and map concrete tickets/commits back to these requirements.

## Functionality included

- Mutual friend request, accept, decline, cancel, and remove flows
- Canonical friendship storage preventing duplicate reciprocal relationships
- Block creation/removal and central enforcement helpers
- Group create/edit/archive lifecycle
- Group owner/admin/member roles
- Invite-only, private-but-searchable, and public group modes
- Group invitations and join requests
- Membership leave/remove flows
- Basic rate limits for relationship and group actions

## Explicitly out of scope or deferred

- Events or event invitations
- Public user directory
- Algorithmic friend/group recommendations
- Reliability scoring or vouching
- Complex moderation automation

## Implementation notes for the agent

- Do not treat friendship as follower/following; both parties must accept.
- Enforce blocks in queries and service operations, not only by hiding UI.
- Define exactly how blocks affect shared group visibility and existing memberships before implementation.
- Keep group discovery descriptions searchable without exposing member lists unnecessarily.

## Data and model changes

- friendship requests
- canonical friendships
- user blocks
- groups
- group memberships
- group invitations
- group join requests
- audit events for moderation-relevant actions

## Infrastructure additions or changes

- No new external infrastructure.
- Uses existing PostgreSQL/application modules only.

## Test and verification gates

### Required automated checks

- Unit tests for friendship state transitions and duplicate prevention
- Integration tests for group visibility and membership authorization
- Block-enforcement tests across profile, friend, group, and search paths
- Rate-limit tests for request spam
- Workspace validation and secret scanning

### Phase-specific acceptance checks

- Two test users can establish mutual friendship; one-sided follow is impossible.
- Group owners can select and change the three supported visibility modes with correct behavior.
- Blocked users cannot use relationship/group pathways to contact or target the blocking user.

Before completion, run `/verify` and the repository validation suite appropriate to the files changed.

## Manual steps for the user

- Review group visibility terminology and safety copy.
- Decide whether the default new-group mode is invite-only or private-searchable.

## Outstanding questions before implementation

All resolved through the megaplan decisions recorded in the implementation record below.

## Implementation record

### Decisions applied

1. **Friend discovery:** expiring friend codes (single active code per user, regenerable/revocable) plus opt-in email search as a secondary path — users choose whether they are findable by email at all.
2. **Friend codes:** 8-character typeable format, time-limited, with redemption-attempt rate limiting against brute force.
3. **Blocking:** silent, either-direction invisibility; blocking a friend ends the friendship permanently (unblocking does not restore it).
4. **Governance-exception semantics** — the six rules in `docs/product/block-enforcement.md`, decided after an explicit design discussion about "admin drama": contact pathways never excepted; peer invisibility for plain members; governance visibility (owners/admins always see all members, members always see role-holders and moderation attribution) inside the group only; silent join prevention across all three join paths; removal authority unaffected; nothing ever revealed.
5. **Join prevention** is enforced in both block directions and fails indistinguishably from ordinary unavailability on every join path (public join, join requests, invite links).
6. **Public groups** join instantly without a request; join requests exist only for private-searchable groups. Public groups expose aggregate member counts only — never member lists — and counts are block-independent.
7. **Owner deletion:** the group is archived by default. The owner may optionally designate one admin as successor; if the designee is still an admin member at deletion time, ownership transfers (even across a block — governance accountability supersedes invisibility, and the departing account makes the block moot). Otherwise the group archives, regardless of whether other admins exist. The designation auto-clears if the successor is demoted, leaves, or is removed.
8. **Notifications:** in-app nav badge counts only (pending friend requests, group invitations); nothing is emailed this phase.
9. **Rate limits:** moderate tier, values centralized in `src/server/config/product.ts` (`rateLimits` section).
10. **Block-time transparency:** the block confirmation dialog computes governance conflicts at block time and warns — using only information the blocker already has — when they share group responsibilities, including the note that post-block removal/role changes may suggest the block.
11. **Event-attendance warning:** when a blocking user and a blocked user are both confirmed attending the same event, the blocking user must see a non-identifying (count-only) warning. Events do not exist yet; the contract is documented in `docs/product/block-enforcement.md` and the `countBlockedAttendees` primitive ships now as executable documentation for Phase 03+.

### Agent-decided details (approved assumptions)

- Friend codes use an 8-character unambiguous alphabet; redemption attempts are rate-limited per redeemer.
- No inter-user profile pages this phase; block/remove actions live on list rows.
- Member counts are always aggregate and never viewer-dependent.
- Users later promoted to admin are covered by the governance exception immediately (no retroactive effect).

### What was built

- Schema (`src/server/db/schema/relationships.ts`, migrations `drizzle/0002_naive_lady_mastermind.sql`, `drizzle/0003_mute_blazing_skull.sql`): friend codes, friend requests, canonical friendships (`userAId < userBId` enforced, making one-sided follows structurally impossible), user blocks, contact settings (email-search opt-in), groups (three visibility modes, `successorAdminId`), memberships with roles, invitations, join requests, invite links. The `groups.ownerId` foreign key intentionally does not cascade user deletion — archived groups must survive their owner.
- Service layer (`src/server/relationships/`): all state transitions plus central enforcement helpers implementing the six governance-exception rules.
- API routes following the Phase 01 session → zod → transaction pattern, with per-route rate limiting.
- UI: friends page (code card, redeem form, requests, friends list, discovery section), blocklist page, groups list, discovery page, group detail (member list, invitations, invite links, join queue, ownership/transfer/successor panel), invite-link landing page, block dialog with governance-conflict warning, nav badge counts.
- Privacy integration: all relationship tables registered in the export/erase registry; owner deletion runs the transfer-or-archive decision inside the deletion transaction.

### Test evidence

- `tests/unit/relationships.test.ts`: enforcement truth tables and pure logic (17 tests).
- `tests/unit/product-config.test.ts`: rate-limit configuration defaults and override constraints.
- `tests/integration/relationships.test.ts`: canonical pairing, silent generic failures in both block directions, governance-exception truth-table matrix, join prevention across all three paths including bypass attempts, successor transfer/archive/auto-clear matrix, privacy export/erase coverage.
- `tests/component/relationships.test.tsx`: block dialog copy and governance-conflict warning, redeem-code form.
- `tests/e2e/relationships.spec.ts`: two-browser-context friend lifecycle (connect by code, form a group, owner deletion archives it) and discovery privacy (public count-only vs invite-only invisibility); includes axe coverage of the new authenticated pages.
- Full E2E suite passes under CI conditions (production build, `APP_ENV=test`).

### Remaining manual steps and deferrals

- Group visibility terminology and safety copy review remains a user approval step before public beta.
- The event-attendance warning is a documented contract for Phase 03+; the primitive exists but no events consume it yet.
- Reporting/moderation UI remains deferred to Phase 08; notifications beyond the in-app badge are deferred to Phase 04.

## Completion criteria

The social graph can safely constrain later visibility and invitations. Group privacy mode behavior is explicit and testable. Blocking is implemented as a cross-module enforcement boundary.

## Safety, privacy, and cost boundaries

- Never commit secrets or real dotenv files.
- Do not provision or mutate DigitalOcean/Mailgun resources, send real email, push, or perform destructive actions without explicit approval.
- Preserve privacy-by-default, nonjudgmental copy, and least-privilege access.
- Prefer simple PostgreSQL-backed implementation over additional paid services.
