# Event permission model

> **Status:** Implemented (Phase 03)<br>
> **Authoritative implementation:** `src/server/events/permissions.ts` (pure functions), enforced in `src/server/events/responses.ts`, `src/server/events/events.ts`, `src/server/events/invitations.ts`, `src/server/events/cohosts.ts`, and `src/server/events/join-requests.ts`. The executable truth table lives in `tests/unit/event-permissions.test.ts`.

This document is the authoritative statement of who can see, join, invite to, and govern an event. It complements `block-enforcement.md`: the permission matrix decides access in the absence of blocks; the block contract overrides it wherever they intersect.

## Design principles

1. **No permission flags in the schema.** Every access decision is a pure function of the event's visibility level plus pre-fetched relationship facts. There is nothing to drift out of sync, and the matrix is exhaustively unit-testable.
2. **Visibility and commitment power are separate questions.** Seeing an event never implies being able to commit to it.
3. **Invitation is the universal power-granting mechanism.** There is no special "approved" fact — join-request approval creates an ordinary invitation, and invitations are what grant commitment power beyond a level's natural population.
4. **Hosts never RSVP.** Hosts and co-hosts attend automatically and count toward capacity. They have no response row semantics of their own.

## The eight visibility levels

| Level | Who can see | Who can commit without invitation | Invitation power |
| --- | --- | --- | --- |
| `invite` | Hosts, invitees | Nobody — invitation required | Governance only |
| `invite_plus` | Hosts, invitees | Nobody — invitation required | Anyone inside (invitations spread transitively) |
| `friends` | Hosts, friends of any host, invitees | Friends of any host | Governance only |
| `friends_plus` | Same as `friends` | Friends of any host | Anyone inside |
| `public` | Everyone signed in | Everyone, subject to stranger join policy | Anyone inside (committed attendees included; mere browsers excluded) |
| `group` | Members of the sponsoring group | Group members | Governance only |
| `group_plus` | Members of the sponsoring group | Group members | Any group member |
| `group_public` | Everyone signed in | Group members directly; strangers subject to join policy | Any group member |

Facts evaluated per viewer: `isHostOrCohost`, `isGroupMember`, `isGroupGovernance`, `isFriendOfHost`, `isInvited`, `isCommitted`. Group-sponsored events derive host/co-host **live** from group roles (owner = host, admins = co-hosts) so role changes apply immediately.

## Stranger join policy (public levels only)

For `public` and `group_public` events, the host chooses how unconnected strangers join:

- `direct_rsvp` — strangers commit directly.
- `approval` — strangers submit join requests; governance approves or denies each. Approval creates an invitation, which then grants commitment power through the ordinary mechanism.
- `closed` — strangers cannot join at all; invitation required regardless.

The schema enforces coherence: the policy is non-null exactly when the level is `public` or `group_public`.

## Spot-holding semantics (decision 20)

- **Capacity counts hosts plus committed yeses. Nothing else.** Undecided holds nothing, ever — a product about firm commitment cannot let non-commitment reserve capacity.
- **The waitlist is the yes-queue.** It can only exist for yes-full events; saying Yes to a full event *is* joining the waitlist, a firm commitment to attend if promoted.
- **Every yes vacancy promotes immediately** — withdrawal, switching away from yes, or capacity increase — synchronously in the same transaction, FIFO. Promotion honors the pre-existing commitment regardless of the late-join toggle.
- **Joining** the waitlist is a new commitment and follows the `acceptsLateJoiners` toggle post-cutoff.
- Stepping back from Yes with waitlisters present loses the spot instantly. The UI warns honestly at the moment of switching.

## Commitment lifecycle rules

- Pre-cutoff response changes are free (yes ⇄ no ⇄ undecided).
- At the cutoff, unresolved undecided responses convert to No automatically (`resolveCutoff` job).
- Post-cutoff, responses are firm: withdrawal is always possible (nonjudgmentally), but returning to undecided is not.
- Rescheduling resets **every** response and bumps `responseResetVersion` — a Yes for one time is not a Yes for another. Version-keyed jobs make stale cutoff/reminder jobs no-op naturally.
- The `acceptsLateJoiners` toggle defaults to **off** — for most events a firm headcount is the point. Come-and-go gatherings opt in explicitly.

## Commitment conflicts (decision 21)

- Overlapping commitments are always **allowed** — party-hopping is legitimate, and a system that cannot judge feasibility must not pretend to (no certainty theater).
- Warnings are **private, non-blocking, and informational**, shown at the moment of commitment (yes or waitlist join) and in promotion notifications.
- **Nothing about conflicts ever reaches hosts or other users.** A host-visible conflict indicator would leak attendance data and enable pressure dynamics. This is a strict privacy invariant with explicit test coverage.
- Events without an end time use a 3-hour overlap heuristic, internal only, never displayed as fact.

## Governance and succession

- Co-hosts are designated directly by the host (no acceptance flow, consistent with group admin promotion) from among committed attendees.
- Co-host and successor management are **host-only**; lifecycle actions (edit, publish, reschedule, cancel, attendee removal, join-request resolution, invitation revocation) belong to all governance.
- On account deletion, the host's designated successor — if still a co-host — inherits the host role. Without a valid designation the event cancels with a neutral notice that never mentions the deletion. Group-sponsored events belong to the group and follow group succession. This mirrors group owner succession exactly (decision 17).
- `acceptsLateJoiners` defaults to false (decision 18 revision).

## Management-plane authorization

Every mutation in the service layer verifies the actor before acting:

| Mutation | Required authority |
| --- | --- |
| publish, edit, reschedule, cancel | Governance (host, co-host, or group owner/admin) |
| remove attendee, revoke invitation, resolve join request | Governance |
| designate/remove co-host, designate successor | Host only |
| invite users/groups | `canInviteOthers` — governance always; insiders in plus variants |
| respond yes / join waitlist | `canSelfCommit` + no governance block |
| submit join request | stranger on an approval-policy event + no governance block |

All failures use the generic non-distinguishing message — a caller without authority learns nothing about the event.
