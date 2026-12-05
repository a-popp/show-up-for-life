import { randomUUID } from 'node:crypto';
import { and, eq, or } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { orchestrateSignUp } from '@/server/account/sign-up';
import { getDatabase } from '@/server/db/client';
import {
  friendRequests,
  friendships,
  groupMemberships,
  groups,
  user,
} from '@/server/db/schema';
import { deleteUserAccount } from '@/server/privacy/delete';
import { exportUserData } from '@/server/privacy/export';
import {
  blockUser,
  getGovernanceConflicts,
  listBlockedUsers,
  unblockUser,
} from '@/server/relationships/blocks';
import {
  searchUserByEmail,
  setEmailDiscovery,
} from '@/server/relationships/discovery';
import {
  acceptFriendRequest,
  areFriends,
  generateFriendCode,
  listFriends,
  listPendingRequests,
  redeemFriendCode,
  removeFriendship,
  sendFriendRequest,
} from '@/server/relationships/friends';
import {
  archiveGroup,
  changeRole,
  createGroup,
  designateSuccessor,
  getGroupDetailForMember,
  inviteMember,
  joinGroup,
  leaveGroup,
  listJoinRequestQueue,
  removeMember,
  respondToInvitation,
  reviewJoinRequest,
  searchGroups,
} from '@/server/relationships/groups';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

function testHeaders(): Headers {
  return new Headers({
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
  });
}

async function createUser(displayName: string): Promise<string> {
  const email = `rel-${randomUUID()}@example.test`;
  const result = await orchestrateSignUp(
    {
      email,
      password: 'test passphrase 42',
      displayName,
      ageAttested: true,
      privacyNoticeAcknowledged: true,
    },
    testHeaders(),
  );
  if (!result.ok || !result.userId) {
    throw new Error('sign-up failed in test setup');
  }
  createdUserIds.push(result.userId);
  return result.userId;
}

const createdUserIds: string[] = [];

afterAll(async () => {
  const { db } = getDatabase();
  for (const userId of createdUserIds) {
    await db.delete(user).where(eq(user.id, userId));
  }
});

describeWithDatabase('friendships', () => {
  it('friend code redemption creates a canonical mutual friendship', async () => {
    const { db } = getDatabase();
    const alice = await createUser('Alice');
    const bob = await createUser('Bob');

    const code = await generateFriendCode(db, alice);
    const result = await redeemFriendCode(db, bob, code.code);
    expect(result.friendUserId).toBe(alice);

    expect(await areFriends(db, alice, bob)).toBe(true);
    expect(await areFriends(db, bob, alice)).toBe(true);

    // Exactly one row, canonically ordered.
    const rows = await db.select().from(friendships);
    const pair = rows.filter(
      (row) =>
        (row.userAId === alice && row.userBId === bob) ||
        (row.userAId === bob && row.userBId === alice),
    );
    expect(pair).toHaveLength(1);
    expect(pair[0]!.userAId < pair[0]!.userBId).toBe(true);

    // Idempotent redemption does not duplicate.
    await redeemFriendCode(db, bob, code.code);
    const after = await db.select().from(friendships);
    expect(
      after.filter(
        (row) =>
          (row.userAId === alice && row.userBId === bob) ||
          (row.userAId === bob && row.userBId === alice),
      ),
    ).toHaveLength(1);
  });

  it('rejects invalid, expired, and self redemption generically', async () => {
    const { db } = getDatabase();
    const alice = await createUser('Alice2');
    const code = await generateFriendCode(db, alice);

    await expect(redeemFriendCode(db, alice, code.code)).rejects.toThrow(
      'your own friend code',
    );
    await expect(redeemFriendCode(db, alice, 'ZZZZZZZZ')).rejects.toThrow(
      'not available',
    );
  });

  it('friend request lifecycle: send, list, accept, remove', async () => {
    const { db } = getDatabase();
    const carol = await createUser('Carol');
    const dan = await createUser('Dan');

    const sent = await sendFriendRequest(db, carol, dan);
    expect(sent.outcome).toBe('sent');

    const danPending = await listPendingRequests(db, dan);
    expect(danPending.incoming).toHaveLength(1);
    expect(danPending.incoming[0]!.displayName).toBe('Carol');

    await acceptFriendRequest(db, dan, danPending.incoming[0]!.id);
    expect(await areFriends(db, carol, dan)).toBe(true);

    const carolFriends = await listFriends(db, carol);
    expect(carolFriends.map((friend) => friend.userId)).toContain(dan);

    await removeFriendship(db, carol, dan);
    expect(await areFriends(db, carol, dan)).toBe(false);
  });

  it('mutual pending requests auto-accept on send', async () => {
    const { db } = getDatabase();
    const eve = await createUser('Eve');
    const frank = await createUser('Frank');

    await sendFriendRequest(db, eve, frank);
    const result = await sendFriendRequest(db, frank, eve);
    expect(result.outcome).toBe('accepted');
    expect(await areFriends(db, eve, frank)).toBe(true);

    // No lingering pending requests in either direction.
    const rows = await db
      .select()
      .from(friendRequests)
      .where(eq(friendRequests.status, 'pending'));
    expect(
      rows.filter(
        (row) =>
          (row.senderId === eve && row.recipientId === frank) ||
          (row.senderId === frank && row.recipientId === eve),
      ),
    ).toHaveLength(0);
  });

  it('email discovery honors opt-in', async () => {
    const { db } = getDatabase();
    const searcher = await createUser('Searcher');
    const target = await createUser('Target');

    const { db: database } = getDatabase();
    const targetRows = await database
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, target));
    const email = targetRows[0]!.email;

    expect(await searchUserByEmail(db, searcher, email)).toBeNull();

    await setEmailDiscovery(db, target, true);
    const found = await searchUserByEmail(db, searcher, email);
    expect(found?.userId).toBe(target);

    await setEmailDiscovery(db, target, false);
    expect(await searchUserByEmail(db, searcher, email)).toBeNull();
  });
});

describeWithDatabase('blocking', () => {
  it('block removes friendship and prevents all contact pathways', async () => {
    const { db } = getDatabase();
    const gail = await createUser('Gail');
    const hank = await createUser('Hank');

    // Become friends first.
    const code = await generateFriendCode(db, gail);
    await redeemFriendCode(db, hank, code.code);
    expect(await areFriends(db, gail, hank)).toBe(true);

    await blockUser(db, gail, hank);
    expect(await areFriends(db, gail, hank)).toBe(false);

    // Friend requests fail generically in both directions.
    await expect(sendFriendRequest(db, gail, hank)).rejects.toThrow(
      'not available',
    );
    await expect(sendFriendRequest(db, hank, gail)).rejects.toThrow(
      'not available',
    );

    // Friend code redemption fails generically in both directions.
    const gailCode = await generateFriendCode(db, gail);
    await expect(redeemFriendCode(db, hank, gailCode.code)).rejects.toThrow(
      'not available',
    );
    const hankCode = await generateFriendCode(db, hank);
    await expect(redeemFriendCode(db, gail, hankCode.code)).rejects.toThrow(
      'not available',
    );

    // Discovery is hidden in both directions even with opt-in.
    await setEmailDiscovery(db, hank, true);
    const hankRows = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, hank));
    expect(await searchUserByEmail(db, gail, hankRows[0]!.email)).toBeNull();

    // The block list is visible only to the blocker.
    const gailBlocked = await listBlockedUsers(db, gail);
    expect(gailBlocked.map((row) => row.userId)).toContain(hank);
    expect(await listBlockedUsers(db, hank)).toHaveLength(0);

    await unblockUser(db, gail, hank);
    // Friendship is not restored — fresh consent required.
    expect(await areFriends(db, gail, hank)).toBe(false);
  });

  it('block cancels pending requests in both directions', async () => {
    const { db } = getDatabase();
    const ivy = await createUser('Ivy');
    const jack = await createUser('Jack');

    await sendFriendRequest(db, ivy, jack);
    await blockUser(db, jack, ivy);

    const jackPending = await listPendingRequests(db, jack);
    const ivyPending = await listPendingRequests(db, ivy);
    expect(
      jackPending.incoming.filter((row) => row.userId === ivy),
    ).toHaveLength(0);
    expect(
      ivyPending.outgoing.filter((row) => row.userId === jack),
    ).toHaveLength(0);
  });
});

describeWithDatabase('groups', () => {
  it('full lifecycle: create, invite, accept, leave', async () => {
    const { db } = getDatabase();
    const owner = await createUser('Owner');
    const friend = await createUser('Friend');

    const code = await generateFriendCode(db, owner);
    await redeemFriendCode(db, friend, code.code);

    const group = await createGroup(db, owner, {
      name: 'Test group',
      description: '',
      visibility: 'invite_only',
    });

    // Non-friends cannot be invited.
    const stranger = await createUser('Stranger');
    await expect(inviteMember(db, owner, group.id, stranger)).rejects.toThrow(
      'friends',
    );

    await inviteMember(db, owner, group.id, friend);

    const { listInvitationsForUser } =
      await import('@/server/relationships/groups');
    const invitations = await listInvitationsForUser(db, friend);
    const invitation = invitations.find((row) => row.groupId === group.id);
    expect(invitation).toBeDefined();

    await respondToInvitation(db, friend, invitation!.id, true);

    const detail = await getGroupDetailForMember(db, owner, group.id);
    expect(detail.memberCount).toBe(2);

    await leaveGroup(db, friend, group.id);
    const after = await getGroupDetailForMember(db, owner, group.id);
    expect(after.memberCount).toBe(1);
  });

  it('owners cannot leave; they must transfer or archive', async () => {
    const { db } = getDatabase();
    const owner = await createUser('Owner2');
    const group = await createGroup(db, owner, {
      name: 'No orphan groups',
      description: '',
      visibility: 'invite_only',
    });
    await expect(leaveGroup(db, owner, group.id)).rejects.toThrow(
      'Owners cannot leave',
    );
    await archiveGroup(db, owner, group.id);
    const rows = await db.select().from(groups).where(eq(groups.id, group.id));
    expect(rows[0]!.status).toBe('archived');
  });

  it('search visibility: invite-only hidden, count-only exposure', async () => {
    const { db } = getDatabase();
    const owner = await createUser('Owner3');
    const searcher = await createUser('Searcher3');
    const token = randomUUID().slice(0, 8);

    const hidden = await createGroup(db, owner, {
      name: `hidden-${token}`,
      description: '',
      visibility: 'invite_only',
    });
    const visible = await createGroup(db, owner, {
      name: `visible-${token}`,
      description: '',
      visibility: 'public',
    });

    const results = await searchGroups(db, searcher, token);
    expect(results.map((row) => row.id)).toContain(visible.id);
    expect(results.map((row) => row.id)).not.toContain(hidden.id);
    const found = results.find((row) => row.id === visible.id);
    expect(found?.memberCount).toBe(1);
    // No member identities in the result shape.
    expect(found).not.toHaveProperty('members');
  });

  it('public join is instant; private-searchable creates a reviewed request', async () => {
    const { db } = getDatabase();
    const owner = await createUser('Owner4');
    const joiner = await createUser('Joiner4');

    const publicGroup = await createGroup(db, owner, {
      name: 'public join test',
      description: '',
      visibility: 'public',
    });
    const outcome = await joinGroup(db, joiner, publicGroup.id);
    expect(outcome.outcome).toBe('joined');

    const privateGroup = await createGroup(db, owner, {
      name: 'private join test',
      description: '',
      visibility: 'private_searchable',
    });
    const requester = await createUser('Requester4');
    const requested = await joinGroup(db, requester, privateGroup.id);
    expect(requested.outcome).toBe('requested');

    const queue = await listJoinRequestQueue(db, privateGroup.id);
    expect(queue).toHaveLength(1);
    await reviewJoinRequest(db, owner, queue[0]!.id, true);

    const detail = await getGroupDetailForMember(db, owner, privateGroup.id);
    expect(detail.memberCount).toBe(2);
  });
});

describeWithDatabase('governance exception', () => {
  it('blocked members invisible to peers, visible to governance; governance always visible', async () => {
    const { db } = getDatabase();
    const owner = await createUser('GOwner');
    const memberA = await createUser('GMemberA');
    const memberB = await createUser('GMemberB');

    const group = await createGroup(db, owner, {
      name: 'governance test',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, memberA, group.id);
    await joinGroup(db, memberB, group.id);

    await blockUser(db, memberA, memberB);

    // Owner sees all three members despite the block (rule 3).
    const ownerView = await getGroupDetailForMember(db, owner, group.id);
    expect(ownerView.members).toHaveLength(3);

    // MemberA cannot see memberB (rule 2) but still sees the owner (rule 3).
    const memberAView = await getGroupDetailForMember(db, memberA, group.id);
    const visibleIds = memberAView.members.map((row) => row.userId);
    expect(visibleIds).not.toContain(memberB);
    expect(visibleIds).toContain(owner);
    expect(visibleIds).toContain(memberA);

    // Counts are aggregate and block-independent.
    expect(memberAView.memberCount).toBe(3);

    // Reverse direction symmetric: memberB cannot see memberA either.
    const memberBView = await getGroupDetailForMember(db, memberB, group.id);
    expect(memberBView.members.map((row) => row.userId)).not.toContain(memberA);
  });

  it('member who blocks an admin still sees the admin in-group', async () => {
    const { db } = getDatabase();
    const owner = await createUser('GOwn2');
    const adminUser = await createUser('GAdm2');
    const member = await createUser('GMem2');

    const group = await createGroup(db, owner, {
      name: 'governance admin test',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, adminUser, group.id);
    await joinGroup(db, member, group.id);
    await changeRole(db, owner, group.id, adminUser, 'admin');

    await blockUser(db, member, adminUser);

    const view = await getGroupDetailForMember(db, member, group.id);
    expect(view.members.map((row) => row.userId)).toContain(adminUser);

    // The admin sees the member too (governance visibility is symmetric).
    const adminView = await getGroupDetailForMember(db, adminUser, group.id);
    expect(adminView.members.map((row) => row.userId)).toContain(member);
  });

  it('governance conflicts computed only for role-involved overlaps', async () => {
    const { db } = getDatabase();
    const owner = await createUser('GOwn3');
    const member = await createUser('GMem3');

    const group = await createGroup(db, owner, {
      name: 'conflict test',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, member, group.id);

    // Owner blocking a member: governance conflict (owner governs).
    const conflicts = await getGovernanceConflicts(db, owner, member);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.groupId).toBe(group.id);

    // Peer members blocking each other: no conflict.
    const peerA = await createUser('GPeerA');
    const peerB = await createUser('GPeerB');
    await joinGroup(db, peerA, group.id);
    await joinGroup(db, peerB, group.id);
    expect(await getGovernanceConflicts(db, peerA, peerB)).toHaveLength(0);
  });
});

describeWithDatabase('join prevention', () => {
  it('blocked users cannot join groups the blocker owns or admins — all paths', async () => {
    const { db } = getDatabase();
    const owner = await createUser('JOwner');
    const blocked = await createUser('JBlocked');

    const group = await createGroup(db, owner, {
      name: 'prevention test',
      description: '',
      visibility: 'public',
    });

    await blockUser(db, owner, blocked);

    // Public join fails indistinguishably with group unavailability.
    await expect(joinGroup(db, blocked, group.id)).rejects.toThrow(
      'not available',
    );

    // Reverse direction also prevents.
    await unblockUser(db, owner, blocked);
    await blockUser(db, blocked, owner);
    await expect(joinGroup(db, blocked, group.id)).rejects.toThrow(
      'not available',
    );
    await unblockUser(db, blocked, owner);

    // Private-searchable path also prevented.
    const privateGroup = await createGroup(db, owner, {
      name: 'prevention private',
      description: '',
      visibility: 'private_searchable',
    });
    await blockUser(db, owner, blocked);
    await expect(joinGroup(db, blocked, privateGroup.id)).rejects.toThrow(
      'not available',
    );

    // No request is left lingering in the approval queue.
    expect(await listJoinRequestQueue(db, privateGroup.id)).toHaveLength(0);
  });

  it('plain-member blockers do not prevent joining', async () => {
    const { db } = getDatabase();
    const owner = await createUser('JOwner2');
    const member = await createUser('JMem2');
    const joiner = await createUser('JJoin2');

    const group = await createGroup(db, owner, {
      name: 'member block test',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, member, group.id);

    // Member blocks joiner — joiner can still join (peer invisibility only).
    await blockUser(db, member, joiner);
    const outcome = await joinGroup(db, joiner, group.id);
    expect(outcome.outcome).toBe('joined');
  });

  it('approval queue hides requests conflicted with any owner or admin', async () => {
    const { db } = getDatabase();
    const owner = await createUser('JOwner3');
    const requester = await createUser('JReq3');

    const group = await createGroup(db, owner, {
      name: 'queue filter test',
      description: '',
      visibility: 'private_searchable',
    });

    // Request first, then block — the queue must filter it out.
    await joinGroup(db, requester, group.id);
    expect(await listJoinRequestQueue(db, group.id)).toHaveLength(1);

    await blockUser(db, owner, requester);
    expect(await listJoinRequestQueue(db, group.id)).toHaveLength(0);
  });

  it('invitations fail when the invitee is blocked by group governance', async () => {
    const { db } = getDatabase();
    const owner = await createUser('JOwner4');
    const adminUser = await createUser('JAdm4');
    const target = await createUser('JTgt4');

    // Public group so the admin can join; owner promotes them to admin.
    const group = await createGroup(db, owner, {
      name: 'invitation prevention',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, adminUser, group.id);
    await changeRole(db, owner, group.id, adminUser, 'admin');

    // Admin and target are genuine friends, so the friends check passes.
    const adminCode = await generateFriendCode(db, adminUser);
    await redeemFriendCode(db, target, adminCode.code);
    expect(await areFriends(db, adminUser, target)).toBe(true);

    // The owner blocks the target. The admin's invitation must now fail
    // indistinguishably: accepting would place the target in a space
    // governed by someone who blocked them (rule 4).
    await blockUser(db, owner, target);
    await expect(inviteMember(db, adminUser, group.id, target)).rejects.toThrow(
      'not available',
    );
  });
});

describeWithDatabase('owner deletion matrix', () => {
  it('no successor: group archived on owner deletion', async () => {
    const { db } = getDatabase();
    const owner = await createUser('DOwn1');
    const group = await createGroup(db, owner, {
      name: 'archive me',
      description: '',
      visibility: 'invite_only',
    });

    await deleteUserAccount(owner);

    const rows = await db.select().from(groups).where(eq(groups.id, group.id));
    expect(rows[0]!.status).toBe('archived');
    expect(rows[0]!.ownerId).toBeNull();
  });

  it('valid successor: ownership transferred on owner deletion', async () => {
    const { db } = getDatabase();
    const owner = await createUser('DOwn2');
    const successor = await createUser('DSucc2');

    const group = await createGroup(db, owner, {
      name: 'transfer me',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, successor, group.id);
    await changeRole(db, owner, group.id, successor, 'admin');
    await designateSuccessor(db, owner, group.id, successor);

    await deleteUserAccount(owner);

    const rows = await db.select().from(groups).where(eq(groups.id, group.id));
    expect(rows[0]!.status).toBe('active');
    expect(rows[0]!.ownerId).toBe(successor);

    const memberships = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, group.id),
          eq(groupMemberships.userId, successor),
        ),
      );
    expect(memberships[0]!.role).toBe('owner');
  });

  it('stale successor (demoted): group archived on owner deletion', async () => {
    const { db } = getDatabase();
    const owner = await createUser('DOwn3');
    const successor = await createUser('DSucc3');

    const group = await createGroup(db, owner, {
      name: 'stale successor',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, successor, group.id);
    await changeRole(db, owner, group.id, successor, 'admin');
    await designateSuccessor(db, owner, group.id, successor);

    // Demotion auto-clears the designation.
    await changeRole(db, owner, group.id, successor, 'member');
    const midRows = await db
      .select()
      .from(groups)
      .where(eq(groups.id, group.id));
    expect(midRows[0]!.successorAdminId).toBeNull();

    await deleteUserAccount(owner);
    const rows = await db.select().from(groups).where(eq(groups.id, group.id));
    expect(rows[0]!.status).toBe('archived');
  });

  it('removal of successor admin auto-clears designation', async () => {
    const { db } = getDatabase();
    const owner = await createUser('DOwn4');
    const successor = await createUser('DSucc4');

    const group = await createGroup(db, owner, {
      name: 'removal clear',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, successor, group.id);
    await changeRole(db, owner, group.id, successor, 'admin');
    await designateSuccessor(db, owner, group.id, successor);
    await removeMember(db, owner, group.id, successor);

    const rows = await db.select().from(groups).where(eq(groups.id, group.id));
    expect(rows[0]!.successorAdminId).toBeNull();
  });
});

describeWithDatabase('privacy integration', () => {
  it('export includes relationship data', async () => {
    const { db } = getDatabase();
    const exporter = await createUser('Exporter');
    const friend = await createUser('ExFriend');

    const code = await generateFriendCode(db, exporter);
    await redeemFriendCode(db, friend, code.code);
    await createGroup(db, exporter, {
      name: 'export group',
      description: '',
      visibility: 'invite_only',
    });

    const exported = await exportUserData(exporter);
    expect(exported.data).toHaveProperty('friendships');
    expect(exported.data).toHaveProperty('friend_requests');
    expect(exported.data).toHaveProperty('friend_codes');
    expect(exported.data).toHaveProperty('blocks');
    expect(exported.data).toHaveProperty('contact_settings');
    expect(exported.data).toHaveProperty('groups');

    const friendshipsData = exported.data.friendships as unknown[];
    expect(friendshipsData.length).toBeGreaterThan(0);
    // Codes export metadata only — never the code itself.
    const codesData = exported.data.friend_codes as Array<
      Record<string, unknown>
    >;
    expect(codesData.length).toBeGreaterThan(0);
    expect(codesData[0]).not.toHaveProperty('code');
  });

  it('deletion removes relationship rows', async () => {
    const { db } = getDatabase();
    const leaver = await createUser('Leaver');
    const friend = await createUser('LeaverFriend');

    const code = await generateFriendCode(db, leaver);
    await redeemFriendCode(db, friend, code.code);

    await deleteUserAccount(leaver);

    const remaining = await db
      .select()
      .from(friendships)
      .where(
        or(eq(friendships.userAId, leaver), eq(friendships.userBId, leaver)),
      );
    expect(remaining).toHaveLength(0);
  });
});
