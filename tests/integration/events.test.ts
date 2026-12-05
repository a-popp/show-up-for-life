import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { orchestrateSignUp } from '@/server/account/sign-up';
import { getDatabase } from '@/server/db/client';
import { eventHosts, eventRsvps, user } from '@/server/db/schema';
import { and, eq } from 'drizzle-orm';
import { deleteUserAccount } from '@/server/privacy/delete';
import { blockUser } from '@/server/relationships/blocks';
import {
  sendFriendRequest,
  acceptFriendRequest,
} from '@/server/relationships/friends';
import { createGroup, joinGroup } from '@/server/relationships/groups';
import {
  cancelEvent,
  createEvent,
  getEvent,
  rescheduleEvent,
} from '@/server/events/events';
import {
  respondToEvent,
  withdrawFromEvent,
  leaveWaitlist,
} from '@/server/events/responses';
import { inviteUsers } from '@/server/events/invitations';
import {
  submitJoinRequest,
  resolveJoinRequest,
} from '@/server/events/join-requests';
import { browsePublicEvents } from '@/server/events/discovery';
import { resolveCutoff } from '@/server/events/cutoff';
import { EventError } from '@/server/events/errors';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

function testHeaders(): Headers {
  return new Headers({
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
  });
}

const createdUserIds: string[] = [];

async function createUser(displayName: string): Promise<string> {
  const email = `evt-${randomUUID()}@example.test`;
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

async function befriend(a: string, b: string): Promise<void> {
  const { db } = getDatabase();
  await sendFriendRequest(db, a, b);
  const { listPendingRequests } =
    await import('@/server/relationships/friends');
  const pending = await listPendingRequests(db, b);
  const incoming = pending.incoming.find((row) => row.userId === a);
  await acceptFriendRequest(db, b, incoming!.id);
}

function futureInput(hoursFromNow: number) {
  const start = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  const cutoff = new Date(start.getTime() - 12 * 3600 * 1000);
  return {
    startAt: start.toISOString(),
    cutoffAt: cutoff.toISOString(),
  };
}

function baseEventInput(overrides: Record<string, unknown> = {}) {
  const times = futureInput(48);
  return {
    title: 'Test gathering',
    description: '',
    category: 'socializing' as const,
    venueType: 'public_venue' as const,
    venueDescription: '',
    ...times,
    endAt: null,
    timeZone: 'UTC',
    capacity: null,
    acceptsLateJoiners: false,
    visibilityLevel: 'friends' as const,
    strangerJoinPolicy: null,
    sponsoringGroupId: null,
    publishImmediately: true,
    ...overrides,
  };
}

describeWithDatabase('events integration', () => {
  afterAll(async () => {
    const { db } = getDatabase();
    for (const userId of createdUserIds) {
      await db.delete(user).where(eq(user.id, userId));
    }
  });

  it('creates a published friends-level event with the creator as host', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host A');
    const event = await createEvent(db, host, baseEventInput());
    expect(event.status).toBe('published');
    const hosts = await db
      .select()
      .from(eventHosts)
      .where(
        and(eq(eventHosts.eventId, event.id), eq(eventHosts.role, 'host')),
      );
    expect(hosts).toHaveLength(1);
    expect(hosts[0]?.userId).toBe(host);
  });

  it('friend can respond yes; stranger cannot self-commit on friends level', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host B');
    const friend = await createUser('Friend B');
    const stranger = await createUser('Stranger B');
    await befriend(host, friend);
    const event = await createEvent(db, host, baseEventInput());

    const result = await respondToEvent(db, event, friend, 'yes');
    expect(result.state).toBe('yes');

    await expect(respondToEvent(db, event, stranger, 'yes')).rejects.toThrow(
      EventError,
    );
  });

  it('capacity counts only committed yeses; overflow joins the waitlist', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host C');
    const f1 = await createUser('Friend C1');
    const f2 = await createUser('Friend C2');
    const f3 = await createUser('Friend C3');
    await befriend(host, f1);
    await befriend(host, f2);
    await befriend(host, f3);
    // capacity 2: the host fills one, leaving exactly one guest spot
    const event = await createEvent(db, host, baseEventInput({ capacity: 2 }));

    const r1 = await respondToEvent(db, event, f1, 'yes');
    expect(r1.state).toBe('yes');
    const r2 = await respondToEvent(db, event, f2, 'yes');
    expect(r2.state).toBe('waitlisted');

    // f3 as undecided must not hold a spot
    const r3 = await respondToEvent(db, event, f3, 'undecided');
    expect(r3.state).toBe('undecided');

    // f1 withdraws — f2 is promoted synchronously
    await withdrawFromEvent(db, event, f1);
    const promoted = await db
      .select()
      .from(eventRsvps)
      .where(and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, f2)))
      .limit(1);
    expect(promoted[0]?.response).toBe('yes');
    expect(promoted[0]?.withdrawnAt).toBeNull();
  });

  it('waitlist leave is a withdrawal back to undecided pre-cutoff', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host D');
    const f1 = await createUser('Friend D1');
    const f2 = await createUser('Friend D2');
    await befriend(host, f1);
    await befriend(host, f2);
    const event = await createEvent(db, host, baseEventInput({ capacity: 2 }));
    await respondToEvent(db, event, f1, 'yes');
    const r = await respondToEvent(db, event, f2, 'yes');
    expect(r.state).toBe('waitlisted');
    await leaveWaitlist(db, event, f2);
    const rows = await db
      .select()
      .from(eventRsvps)
      .where(and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, f2)))
      .limit(1);
    // pre-cutoff waitlist withdrawal returns the user to undecided
    expect(rows[0]?.response ?? 'none').not.toBe('yes');
  });

  it('invitations grant commitment power along existing relationship edges', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host E');
    const invitee = await createUser('Invitee E');
    // Host and invitee are not friends — but they share a group, which is
    // the contact pathway that makes invitation possible at all.
    const sharedGroup = await createGroup(db, host, {
      name: 'Shared group E',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, invitee, sharedGroup.id);
    const event = await createEvent(db, host, baseEventInput());

    // not a friend of the host: cannot commit before invitation
    await expect(respondToEvent(db, event, invitee, 'yes')).rejects.toThrow(
      EventError,
    );
    const inviteResult = await inviteUsers(db, event, host, [invitee]);
    expect(inviteResult.invited).toBe(1);
    const result = await respondToEvent(db, event, invitee, 'yes');
    expect(result.state).toBe('yes');
  });

  it('a total stranger cannot be invited — no contact pathway', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host E2');
    const stranger = await createUser('Stranger E2');
    const event = await createEvent(db, host, baseEventInput());
    // Silently skipped: the inviter has no relationship edge to draw on.
    const result = await inviteUsers(db, event, host, [stranger]);
    expect(result.invited).toBe(0);
  });

  it('a user in a block with the host cannot be invited — silently', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host F');
    const blockedUser = await createUser('Blocked F');
    const event = await createEvent(db, host, baseEventInput());
    await blockUser(db, host, blockedUser);
    // Contact pathways fail indistinguishably: no error, no invitation.
    const result = await inviteUsers(db, event, host, [blockedUser]);
    expect(result.invited).toBe(0);
    const { eventInvitations } = await import('@/server/db/schema');
    const rows = await db
      .select()
      .from(eventInvitations)
      .where(eq(eventInvitations.eventId, event.id));
    expect(rows).toHaveLength(0);
  });

  it('public events appear in discovery for strangers but not for blocked users', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host G');
    const viewer = await createUser('Viewer G');
    const blocker = await createUser('Blocker G');
    const event = await createEvent(
      db,
      host,
      baseEventInput({
        visibilityLevel: 'public',
        strangerJoinPolicy: 'direct_rsvp',
      }),
    );
    const visible = await browsePublicEvents(db, viewer);
    expect(visible.some((row) => row.id === event.id)).toBe(true);

    await blockUser(db, blocker, host);
    const hidden = await browsePublicEvents(db, blocker);
    expect(hidden.some((row) => row.id === event.id)).toBe(false);
  });

  it('public approval events require join-request approval for strangers', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host H');
    const stranger = await createUser('Stranger H');
    const event = await createEvent(
      db,
      host,
      baseEventInput({
        visibilityLevel: 'public',
        strangerJoinPolicy: 'approval',
      }),
    );

    // direct commit must fail — approval required
    await expect(respondToEvent(db, event, stranger, 'yes')).rejects.toThrow(
      EventError,
    );
    await submitJoinRequest(db, event, stranger);
    const { listPendingJoinRequests } =
      await import('@/server/events/join-requests');
    const queue = await listPendingJoinRequests(db, event);
    expect(queue).toHaveLength(1);
    await resolveJoinRequest(db, event, host, queue[0]!.id, 'approved');
    const result = await respondToEvent(db, event, stranger, 'yes');
    expect(result.state).toBe('yes');
  });

  it('rescheduling resets all responses and bumps the reset version', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host I');
    const friend = await createUser('Friend I');
    await befriend(host, friend);
    const event = await createEvent(db, host, baseEventInput());
    await respondToEvent(db, event, friend, 'yes');

    const newStart = new Date(Date.now() + 96 * 3600 * 1000);
    const updated = await rescheduleEvent(db, event, host, {
      startAt: newStart.toISOString(),
      cutoffAt: new Date(newStart.getTime() - 12 * 3600 * 1000).toISOString(),
    });
    expect(updated.responseResetVersion).toBe(event.responseResetVersion + 1);
    const rsvps = await db
      .select()
      .from(eventRsvps)
      .where(eq(eventRsvps.eventId, event.id));
    // every response is reset — nothing survives a time change silently
    for (const rsvp of rsvps) {
      expect(rsvp.response).not.toBe('yes');
    }
  });

  it('cutoff converts undecided non-responses to no', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host J');
    const friend = await createUser('Friend J');
    await befriend(host, friend);
    const event = await createEvent(db, host, baseEventInput());
    await inviteUsers(db, event, host, [friend]);
    await respondToEvent(db, event, friend, 'undecided');

    await resolveCutoff(db, event, event.responseResetVersion);
    const rows = await db
      .select()
      .from(eventRsvps)
      .where(
        and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.userId, friend)),
      )
      .limit(1);
    expect(rows[0]?.response).toBe('no');
  });

  it('stale-version cutoff jobs no-op after a reschedule', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host K');
    const friend = await createUser('Friend K');
    await befriend(host, friend);
    const event = await createEvent(db, host, baseEventInput());
    await inviteUsers(db, event, host, [friend]);
    await respondToEvent(db, event, friend, 'undecided');

    const newStart = new Date(Date.now() + 96 * 3600 * 1000);
    const rescheduled = await rescheduleEvent(db, event, host, {
      startAt: newStart.toISOString(),
      cutoffAt: new Date(newStart.getTime() - 12 * 3600 * 1000).toISOString(),
    });
    // the pre-reschedule cutoff job fires with the old version — must no-op
    await resolveCutoff(db, rescheduled, event.responseResetVersion);
    const rows = await db
      .select()
      .from(eventRsvps)
      .where(eq(eventRsvps.eventId, event.id));
    for (const rsvp of rows) {
      expect(rsvp.response).not.toBe('no');
    }
  });

  it('cancelling releases everyone and marks the event cancelled', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host L');
    const friend = await createUser('Friend L');
    await befriend(host, friend);
    const event = await createEvent(db, host, baseEventInput());
    await respondToEvent(db, event, friend, 'yes');
    await cancelEvent(db, event, host, 'Sorry — have to cancel.');
    const after = await getEvent(db, event.id);
    expect(after?.status).toBe('cancelled');
  });

  it('non-governance actors cannot publish, edit, remove attendees, or resolve requests', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host P');
    const outsider = await createUser('Outsider P');
    const friend = await createUser('Friend P');
    await befriend(host, friend);
    const event = await createEvent(
      db,
      host,
      baseEventInput({ publishImmediately: false }),
    );
    const { publishEvent, editEvent } = await import('@/server/events/events');
    const { removeAttendee } = await import('@/server/events/responses');

    await expect(publishEvent(db, event, outsider)).rejects.toThrow(EventError);
    await expect(
      editEvent(db, event, outsider, { title: 'hijacked' }),
    ).rejects.toThrow(EventError);
    await expect(removeAttendee(db, event, outsider, friend)).rejects.toThrow(
      EventError,
    );

    // the host still can — guards are not indiscriminate
    await publishEvent(db, event, host);
    const after = await getEvent(db, event.id);
    expect(after?.status).toBe('published');
  });

  it('co-hosts cannot manage other co-hosts or successors — host only', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host Q');
    const cohost = await createUser('Cohost Q');
    const third = await createUser('Third Q');
    await befriend(host, cohost);
    await befriend(host, third);
    const event = await createEvent(db, host, baseEventInput());
    await respondToEvent(db, event, cohost, 'yes');
    await respondToEvent(db, event, third, 'yes');
    const { designateCohost, designateSuccessor } =
      await import('@/server/events/cohosts');
    await designateCohost(db, event, host, cohost);
    await expect(designateCohost(db, event, cohost, third)).rejects.toThrow(
      EventError,
    );
    await expect(designateSuccessor(db, event, cohost, cohost)).rejects.toThrow(
      EventError,
    );
  });

  it('a mere public browser cannot invite others', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host R');
    const browser_user = await createUser('Browser R');
    const target = await createUser('Target R');
    await befriend(browser_user, target);
    const event = await createEvent(
      db,
      host,
      baseEventInput({
        visibilityLevel: 'public',
        strangerJoinPolicy: 'direct_rsvp',
      }),
    );
    // Browser can see the event but has not joined — no invitation power.
    const result = inviteUsers(db, event, browser_user, [target]);
    await expect(result).rejects.toThrow(EventError);
  });

  it('group events are committable by group members', async () => {
    const { db } = getDatabase();
    const owner = await createUser('Owner M');
    const member = await createUser('Member M');
    const group = await createGroup(db, owner, {
      name: 'Event group M',
      description: '',
      visibility: 'public',
    });
    await joinGroup(db, member, group.id);
    const event = await createEvent(
      db,
      owner,
      baseEventInput({
        visibilityLevel: 'group',
        sponsoringGroupId: group.id,
      }),
    );
    const result = await respondToEvent(db, event, member, 'yes');
    expect(result.state).toBe('yes');
  });

  it('host deletion transfers the event to a designated successor co-host', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host N');
    const cohost = await createUser('Cohost N');
    await befriend(host, cohost);
    const event = await createEvent(db, host, baseEventInput());
    await respondToEvent(db, event, cohost, 'yes');
    const { designateCohost, designateSuccessor } =
      await import('@/server/events/cohosts');
    await designateCohost(db, event, host, cohost);
    await designateSuccessor(db, event, host, cohost);

    const freshEvent = (await getEvent(db, event.id))!;
    await deleteUserAccount(host);
    createdUserIds.splice(createdUserIds.indexOf(host), 1);

    const after = await getEvent(db, freshEvent.id);
    expect(after?.status).toBe('published');
    const hostRows = await db
      .select()
      .from(eventHosts)
      .where(
        and(eq(eventHosts.eventId, event.id), eq(eventHosts.role, 'host')),
      );
    expect(hostRows).toHaveLength(1);
    expect(hostRows[0]?.userId).toBe(cohost);
    await db.delete(user).where(eq(user.id, cohost));
    createdUserIds.splice(createdUserIds.indexOf(cohost), 1);
  });

  it('host deletion without a successor cancels the event neutrally', async () => {
    const { db } = getDatabase();
    const host = await createUser('Host O');
    const event = await createEvent(db, host, baseEventInput());
    await deleteUserAccount(host);
    createdUserIds.splice(createdUserIds.indexOf(host), 1);
    const after = await getEvent(db, event.id);
    expect(after?.status).toBe('cancelled');
  });
});
