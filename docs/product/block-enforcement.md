# Block-enforcement contract

This document is the authoritative reference for how blocking affects every module in the application. Any feature that shows one user to another, lets one user contact another, or places users in a shared space **must** implement these semantics. The central helpers in `src/server/relationships/enforcement.ts` exist so consuming modules never re-implement the rules by hand — use them.

## The six rules

### 1. Contact pathways — no exceptions, ever

A block in either direction prevents all contact pathways, without exception:

- friend requests (sending, and pending requests become invisible)
- friend-code redemption
- group invitations
- discovery/search visibility

There is no role, context, or membership that overrides this rule.

### 2. Peer invisibility

Plain members never see each other across a block, in either direction. Inside a shared group, a member with no governance role does not see blocked peers in member lists, and does not see their activity. This is symmetric: neither direction of the block sees the other.

### 3. Governance visibility exception

Roles imply responsibility, responsibility requires accountability, and accountability requires visibility. Inside a group — and only inside that group:

- Owners and admins always see all members, regardless of blocks.
- All members always see owners and admins as role-holders, regardless of blocks.
- Moderation attribution (who removed whom, who approved what) is never hidden.

The exception grants the blocked party **nothing**: no contact ability, no profile access, no visibility outside the group. It exists so that no moderator is ever unaccountable and no member of a governed space is ungovernable.

The exception is invisible by construction: a governed view looks identical whether or not a block exists, so it reveals nothing.

### 4. Join prevention

A user cannot join a group when a block exists in either direction between them and any owner/admin of that group. This is enforced silently and indistinguishably across all three join paths:

- public group instant join — the join fails as if the action were unavailable
- join requests to private-searchable groups — the request fails generically, and conflicted pending requests are hidden from the approval queue
- invite links — redemption fails as if the link were invalid or expired

Failure must be indistinguishable from ordinary unavailability so the joiner cannot infer the block.

### 5. Removal authority unaffected

Blocks never limit moderation authority. Owners/admins can remove members and change roles regardless of any block. The block confirmation dialog warns the blocker — using only information they already have — when they share group responsibilities with the target, and notes that removing someone or changing their role *after* blocking may suggest to them that they were blocked. The decision is left with the person the block exists to protect.

### 6. Nothing is ever revealed

No UI, error message, absence, count difference, or behavior may disclose that a block exists:

- Error messages for blocked contact attempts are identical to those for nonexistent or unavailable targets.
- Member counts are aggregate and block-independent (counts never leak anything because they never change based on who is looking).
- The governance exception is invisible by construction (rule 3).
- The blocklist is visible only to the blocking user.

## Derived edge cases

| Situation | Resolution |
| --- | --- |
| Member promoted to admin while a block exists with another member | The governance exception covers it immediately — the new admin sees all members, accountability is preserved. No retroactive effect. |
| Owner deletes account with a designated successor who is in a block relationship with the owner | Transfer always proceeds: governance visibility supersedes invisibility, and the departing account makes the block moot. |
| Blocking a current friend | The friendship ends immediately (blocking is the stronger state). Unblocking does not restore the friendship. |
| Re-block after unblock | Independent action; no memory of prior blocks affects behavior. |

## Event-attendance warning contract (implemented in Phase 03)

Events do not exist yet. When they do, consuming modules **must** implement:

> When a blocking user and a user they are in a block relationship with are both confirmed attending the same event, the blocking user sees a warning — a banner or notification — that one or more blocked users will attend. The warning is **non-identifying**: a count only, never names, never avatars, never any hint of who.

Rationale: attendance is a physical-world commitment, and the blocking user consented to the possibility of encountering anyone when they confirmed; but they deserve the information needed to make an informed decision about their own safety and comfort. Identity is never revealed because that would expose the blocked party's attendance — information the blocker is not entitled to.

The enforcement primitive is `countBlockedAttendees` in `src/server/relationships/enforcement.ts`. Event modules must call it when rendering event detail pages and attendance state for a confirmed attendee, and surface the count-only warning when it returns a positive number.

## How the six rules map onto events (Phase 03)

| Rule | Event enforcement |
| --- | --- |
| 1. Contact pathways — no exceptions | Invitations require no block in either direction between inviter/invitee **and** no block between the invitee and any host/co-host (`assertInvitable` in `src/server/events/invitations.ts`). Failures are silent skips, indistinguishable per-user. Discovery filters blocked-host events (`src/server/events/discovery.ts`). |
| 2. Peer invisibility | Plain attendees never see blocked peers in attendee lists (`listAttendees` in `src/server/events/queries.ts`). |
| 3. Governance visibility | Hosts/co-hosts (including derived group governance) always see the full attendee list — the same exception as groups, because attendee removal is a governance action requiring accountability. |
| 4. Silent prevention | Committing (`respondToEvent` yes / waitlist join) and join-request submission fail with the generic non-distinguishing error when a block exists with any host/co-host (`assertNoGovernanceBlock`). |
| 5. Removal authority unaffected | Hosts can always remove attendees regardless of blocks (`removeAttendee`). |
| 6. Nothing ever revealed | The count-only attendance warning is implemented exactly as specified: `getEventDetail` computes it via `countBlockedAttendees`, and the event detail page renders a count-only note visible only to the viewer. |

The permission matrix itself (`docs/product/event-permissions.md`) is block-independent — blocks override it at the enforcement points above, never by altering the matrix.


## Implementation checklist for consuming modules

When building a feature that involves user-to-user visibility or contact:

1. Identify every query that returns users, user-generated content, or user-derived presence.
2. Apply peer-invisibility filtering for plain-member viewers using the central helpers — never hand-rolled block queries.
3. Apply the governance exception where the viewer or target holds owner/admin roles in the shared context.
4. Route all contact mutations through checks that fail indistinguishably.
5. Never expose counts, differences, or error variants that correlate with block existence.
6. Add integration tests exercising both block directions for each new pathway.

The truth-table matrix in `tests/integration/relationships.test.ts` is the executable specification; extend it when adding pathways.
