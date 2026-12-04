import { describe, expect, it } from 'vitest';
import {
  canInviteOthers,
  canSeeEvent,
  canSelfCommit,
  isStranger,
  needsApproval,
  NO_FACTS,
  type ViewerFacts,
} from '@/server/events/permissions';
import type {
  EventVisibilityLevel,
  StrangerJoinPolicy,
} from '@/server/db/schema';

/**
 * The permission-matrix truth table (docs/product/event-permissions.md).
 * Pure functions, exhaustively exercised — this is the authoritative
 * executable statement of who can see and join what.
 */

function event(
  visibilityLevel: EventVisibilityLevel,
  options: {
    strangerJoinPolicy?: StrangerJoinPolicy | null;
    group?: boolean;
  } = {},
) {
  return {
    visibilityLevel,
    strangerJoinPolicy: options.strangerJoinPolicy ?? null,
    sponsoringGroupId: options.group ? 'group-1' : null,
  };
}

function facts(overrides: Partial<ViewerFacts> = {}): ViewerFacts {
  return { ...NO_FACTS, ...overrides };
}

const ALL_LEVELS: EventVisibilityLevel[] = [
  'invite',
  'invite_plus',
  'friends',
  'friends_plus',
  'public',
  'group',
  'group_plus',
  'group_public',
];

describe('canSeeEvent', () => {
  it('hosts and group governance see everything', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canSeeEvent(e, facts({ isHostOrCohost: true }))).toBe(true);
      expect(canSeeEvent(e, facts({ isGroupGovernance: true }))).toBe(true);
    }
  });

  it('a total stranger sees only public levels', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      const visible = canSeeEvent(e, facts());
      const expectVisible = level === 'public' || level === 'group_public';
      expect(visible, `${level} stranger visibility`).toBe(expectVisible);
    }
  });

  it('invitees see every level', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canSeeEvent(e, facts({ isInvited: true }))).toBe(true);
    }
  });

  it('friends of hosts see friends levels but not invite levels', () => {
    const friend = facts({ isFriendOfHost: true });
    expect(canSeeEvent(event('friends'), friend)).toBe(true);
    expect(canSeeEvent(event('friends_plus'), friend)).toBe(true);
    expect(canSeeEvent(event('invite'), friend)).toBe(false);
    expect(canSeeEvent(event('invite_plus'), friend)).toBe(false);
  });

  it('group members see all group levels', () => {
    const member = facts({ isGroupMember: true });
    expect(canSeeEvent(event('group', { group: true }), member)).toBe(true);
    expect(canSeeEvent(event('group_plus', { group: true }), member)).toBe(
      true,
    );
    expect(canSeeEvent(event('group_public', { group: true }), member)).toBe(
      true,
    );
    // ... but never individual events they have no connection to
    expect(canSeeEvent(event('friends'), member)).toBe(false);
  });
});

describe('canSelfCommit', () => {
  it('hosts never RSVP — they auto-attend', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canSelfCommit(e, facts({ isHostOrCohost: true }))).toBe(false);
    }
  });

  it('invitees can always commit regardless of level', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canSelfCommit(e, facts({ isInvited: true }))).toBe(true);
    }
  });

  it('invite-only events exclude everyone without an invitation', () => {
    expect(
      canSelfCommit(event('invite'), facts({ isFriendOfHost: true })),
    ).toBe(false);
    expect(canSelfCommit(event('invite'), NO_FACTS)).toBe(false);
  });

  it('friends levels admit friends without invitations', () => {
    expect(
      canSelfCommit(event('friends'), facts({ isFriendOfHost: true })),
    ).toBe(true);
    expect(
      canSelfCommit(event('friends_plus'), facts({ isFriendOfHost: true })),
    ).toBe(true);
  });

  it('public direct_rsvp admits strangers; approval and closed do not', () => {
    expect(
      canSelfCommit(
        event('public', { strangerJoinPolicy: 'direct_rsvp' }),
        NO_FACTS,
      ),
    ).toBe(true);
    expect(
      canSelfCommit(
        event('public', { strangerJoinPolicy: 'approval' }),
        NO_FACTS,
      ),
    ).toBe(false);
    expect(
      canSelfCommit(
        event('public', { strangerJoinPolicy: 'closed' }),
        NO_FACTS,
      ),
    ).toBe(false);
  });

  it('group members commit freely on all group levels', () => {
    const member = facts({ isGroupMember: true });
    for (const level of ['group', 'group_plus', 'group_public'] as const) {
      expect(canSelfCommit(event(level, { group: true }), member)).toBe(true);
    }
  });

  it('committed attendees can always re-commit (fact edge)', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canSelfCommit(e, facts({ isCommitted: true }))).toBe(true);
    }
  });
});

describe('canInviteOthers', () => {
  it('governance can always invite', () => {
    for (const level of ALL_LEVELS) {
      const e = event(level, { group: level.startsWith('group') });
      expect(canInviteOthers(e, facts({ isHostOrCohost: true }))).toBe(true);
    }
  });

  it('non-plus levels never extend invitation power to attendees', () => {
    for (const level of ['invite', 'friends', 'group'] as const) {
      const e = event(level, { group: level === 'group' });
      expect(canInviteOthers(e, facts({ isInvited: true }))).toBe(false);
      expect(canInviteOthers(e, facts({ isCommitted: true }))).toBe(false);
    }
  });

  it('plus variants spread invitation power transitively to insiders', () => {
    for (const level of [
      'invite_plus',
      'friends_plus',
      'group_plus',
    ] as const) {
      const e = event(level, { group: level === 'group_plus' });
      expect(canInviteOthers(e, facts({ isInvited: true }))).toBe(true);
      expect(canInviteOthers(e, facts({ isCommitted: true }))).toBe(true);
    }
  });

  it('public attendees can invite once inside, but mere browsers cannot', () => {
    const e = event('public', { strangerJoinPolicy: 'direct_rsvp' });
    expect(canInviteOthers(e, facts({ isCommitted: true }))).toBe(true);
    expect(canInviteOthers(e, NO_FACTS)).toBe(false);
  });
});

describe('isStranger and needsApproval', () => {
  it('only public-level viewers without connections are strangers', () => {
    expect(isStranger(event('public'), NO_FACTS)).toBe(true);
    expect(isStranger(event('friends'), NO_FACTS)).toBe(false);
    expect(isStranger(event('public'), facts({ isFriendOfHost: true }))).toBe(
      false,
    );
    expect(isStranger(event('public'), facts({ isInvited: true }))).toBe(false);
  });

  it('needsApproval is strangers on approval-policy events only', () => {
    expect(
      needsApproval(
        event('public', { strangerJoinPolicy: 'approval' }),
        NO_FACTS,
      ),
    ).toBe(true);
    expect(
      needsApproval(
        event('public', { strangerJoinPolicy: 'direct_rsvp' }),
        NO_FACTS,
      ),
    ).toBe(false);
    expect(
      needsApproval(
        event('public', { strangerJoinPolicy: 'approval' }),
        facts({ isInvited: true }),
      ),
    ).toBe(false);
  });
});
