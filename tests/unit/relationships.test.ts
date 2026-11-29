import { describe, expect, it } from 'vitest';
import {
  canViewerSeeMemberInGroup,
  countBlockedAttendees,
  pairIsBlocked,
  roleAtLeast,
} from '@/server/relationships/enforcement';
import { canonicalPair } from '@/server/relationships/friends';
import {
  createGroupSchema,
  friendCodeSchema,
  groupNameSchema,
  updateGroupSchema,
} from '@/server/validation/relationships';

describe('canonicalPair', () => {
  it('orders smaller id first', () => {
    expect(canonicalPair('aaa', 'bbb')).toEqual({
      userAId: 'aaa',
      userBId: 'bbb',
    });
    expect(canonicalPair('bbb', 'aaa')).toEqual({
      userAId: 'aaa',
      userBId: 'bbb',
    });
  });

  it('is symmetric and idempotent', () => {
    const first = canonicalPair('user-z', 'user-a');
    const second = canonicalPair(first.userBId, first.userAId);
    expect(second).toEqual(first);
  });
});

describe('canViewerSeeMemberInGroup — governance exception truth table', () => {
  it('no block: everyone sees everyone', () => {
    for (const viewer of ['owner', 'admin', 'member'] as const) {
      for (const target of ['owner', 'admin', 'member'] as const) {
        expect(canViewerSeeMemberInGroup(viewer, target, false)).toBe(true);
      }
    }
  });

  it('blocked peer members cannot see each other', () => {
    expect(canViewerSeeMemberInGroup('member', 'member', true)).toBe(false);
  });

  it('owners and admins always see all members despite blocks', () => {
    for (const viewer of ['owner', 'admin'] as const) {
      for (const target of ['owner', 'admin', 'member'] as const) {
        expect(canViewerSeeMemberInGroup(viewer, target, true)).toBe(true);
      }
    }
  });

  it('members always see governance role-holders despite blocks', () => {
    expect(canViewerSeeMemberInGroup('member', 'owner', true)).toBe(true);
    expect(canViewerSeeMemberInGroup('member', 'admin', true)).toBe(true);
  });
});

describe('countBlockedAttendees — event warning primitive', () => {
  it('counts only blocked attendees, never identifies them', () => {
    const attendees = ['a', 'b', 'c', 'd'];
    const blocked = new Set(['b', 'd', 'x']);
    expect(countBlockedAttendees(attendees, blocked)).toBe(2);
  });

  it('returns zero when no blocked users attend', () => {
    expect(countBlockedAttendees(['a', 'b'], new Set(['x']))).toBe(0);
    expect(countBlockedAttendees([], new Set(['a']))).toBe(0);
  });
});

describe('pairIsBlocked', () => {
  const pairs = [{ blockerId: 'a', blockedId: 'b' }];

  it('detects both directions', () => {
    expect(pairIsBlocked(pairs, 'a', 'b')).toBe(true);
    expect(pairIsBlocked(pairs, 'b', 'a')).toBe(true);
  });

  it('ignores unrelated pairs', () => {
    expect(pairIsBlocked(pairs, 'a', 'c')).toBe(false);
    expect(pairIsBlocked([], 'a', 'b')).toBe(false);
  });
});

describe('roleAtLeast', () => {
  it('ranks owner above admin above member', () => {
    expect(roleAtLeast('owner', 'member')).toBe(true);
    expect(roleAtLeast('owner', 'admin')).toBe(true);
    expect(roleAtLeast('owner', 'owner')).toBe(true);
    expect(roleAtLeast('admin', 'member')).toBe(true);
    expect(roleAtLeast('admin', 'admin')).toBe(true);
    expect(roleAtLeast('admin', 'owner')).toBe(false);
    expect(roleAtLeast('member', 'member')).toBe(true);
    expect(roleAtLeast('member', 'admin')).toBe(false);
  });
});

describe('friendCodeSchema', () => {
  it('accepts valid 8-character Crockford codes', () => {
    expect(
      friendCodeSchema.safeParse({ code: undefined } as never).success,
    ).toBe(false);
    expect(friendCodeSchema.safeParse('ABCD2345').success).toBe(true);
  });

  it('normalizes lowercase input', () => {
    const result = friendCodeSchema.safeParse('abcd2345');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe('ABCD2345');
    }
  });

  it('rejects ambiguous characters and wrong lengths', () => {
    expect(friendCodeSchema.safeParse('ABCD234').success).toBe(false);
    expect(friendCodeSchema.safeParse('ABCD23456').success).toBe(false);
    expect(friendCodeSchema.safeParse('ABCDOII1').success).toBe(false);
    expect(friendCodeSchema.safeParse('ABC 2345').success).toBe(false);
  });
});

describe('group validation schemas', () => {
  it('defaults new groups to invite-only', () => {
    const result = createGroupSchema.safeParse({
      name: 'Book club',
      description: '',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.visibility).toBe('invite_only');
    }
  });

  it('rejects empty names and overlong input', () => {
    expect(groupNameSchema.safeParse('  ').success).toBe(false);
    expect(groupNameSchema.safeParse('x'.repeat(81)).success).toBe(false);
    expect(
      createGroupSchema.safeParse({
        name: 'ok',
        description: 'x'.repeat(2001),
      }).success,
    ).toBe(false);
  });

  it('update schema allows partial updates', () => {
    expect(updateGroupSchema.safeParse({}).success).toBe(true);
    expect(
      updateGroupSchema.safeParse({ inviteLinksEnabled: true }).success,
    ).toBe(true);
    expect(
      updateGroupSchema.safeParse({ visibility: 'everywhere' }).success,
    ).toBe(false);
  });
});
