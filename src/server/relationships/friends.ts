import { randomInt } from 'node:crypto';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { writeAuditEvent } from '@/server/audit';
import type { Database } from '@/server/db/client';
import {
  friendCodes,
  friendRequests,
  friendships,
  user,
} from '@/server/db/schema';
import { isBlockedEitherDirection } from '@/server/relationships/enforcement';
import {
  GENERIC_UNAVAILABLE_MESSAGE,
  RelationshipError,
} from '@/server/relationships/errors';
import {
  CODE_ALPHABET,
  FRIEND_CODE_LENGTH,
  FRIEND_CODE_VALIDITY_HOURS,
} from '@/server/validation/relationships';

export function generateCodeValue(): string {
  let code = '';
  for (let index = 0; index < FRIEND_CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

/** Canonical pair ordering: smaller id first — one-sided follows impossible. */
export function canonicalPair(
  firstUserId: string,
  secondUserId: string,
): { userAId: string; userBId: string } {
  return firstUserId < secondUserId
    ? { userAId: firstUserId, userBId: secondUserId }
    : { userAId: secondUserId, userBId: firstUserId };
}

export async function areFriends(
  db: Database,
  firstUserId: string,
  secondUserId: string,
): Promise<boolean> {
  const pair = canonicalPair(firstUserId, secondUserId);
  const rows = await db
    .select({ id: friendships.id })
    .from(friendships)
    .where(
      and(
        eq(friendships.userAId, pair.userAId),
        eq(friendships.userBId, pair.userBId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function insertFriendship(
  db: Database,
  firstUserId: string,
  secondUserId: string,
): Promise<void> {
  const pair = canonicalPair(firstUserId, secondUserId);
  await db
    .insert(friendships)
    .values({ userAId: pair.userAId, userBId: pair.userBId })
    .onConflictDoNothing();
}

// ─── Friend codes ────────────────────────────────────────────────────────

export async function generateFriendCode(db: Database, userId: string) {
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + FRIEND_CODE_VALIDITY_HOURS * 60 * 60 * 1000,
  );
  const code = generateCodeValue();

  return db.transaction(async (tx) => {
    // Regenerating revokes any currently active code.
    await tx
      .update(friendCodes)
      .set({ revokedAt: now })
      .where(
        and(eq(friendCodes.userId, userId), isNull(friendCodes.revokedAt)),
      );

    const [row] = await tx
      .insert(friendCodes)
      .values({ userId, code, expiresAt })
      .returning();
    if (!row) {
      throw new Error('Friend code insert returned no row.');
    }

    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend_code.generated',
      metadata: { expiresAt: expiresAt.toISOString() },
    });
    return row;
  });
}

export async function revokeFriendCode(db: Database, userId: string) {
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(friendCodes)
      .set({ revokedAt: now })
      .where(
        and(eq(friendCodes.userId, userId), isNull(friendCodes.revokedAt)),
      );
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend_code.revoked',
    });
  });
}

export async function getActiveFriendCode(db: Database, userId: string) {
  const rows = await db
    .select()
    .from(friendCodes)
    .where(
      and(
        eq(friendCodes.userId, userId),
        isNull(friendCodes.revokedAt),
        gt(friendCodes.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Redeeming a code creates the friendship directly — the code is itself
 * the consent signal. All failure modes return the same generic error so
 * blocked users learn nothing (rules 1/6).
 */
export async function redeemFriendCode(
  db: Database,
  userId: string,
  rawCode: string,
): Promise<{ friendUserId: string }> {
  const code = rawCode.trim().toUpperCase();
  const rows = await db
    .select()
    .from(friendCodes)
    .where(eq(friendCodes.code, code))
    .limit(1);
  const row = rows[0];

  const now = new Date();
  if (!row || row.revokedAt || row.expiresAt <= now) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  if (row.userId === userId) {
    throw new RelationshipError('invalid', 'That is your own friend code.');
  }
  if (await isBlockedEitherDirection(db, userId, row.userId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }

  await db.transaction(async (tx) => {
    await insertFriendship(tx as never, userId, row.userId);
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend_code.redeemed',
    });
  });

  return { friendUserId: row.userId };
}

// ─── Friend requests ─────────────────────────────────────────────────────

/**
 * Sending a request when the recipient has already sent one to the sender
 * accepts the existing request instead — the mutual intent is unambiguous
 * and this is the "first acceptance consumes both" case handled eagerly.
 */
export async function sendFriendRequest(
  db: Database,
  senderId: string,
  recipientId: string,
): Promise<{ outcome: 'sent' | 'accepted' }> {
  if (senderId === recipientId) {
    throw new RelationshipError(
      'invalid',
      'You cannot send a request to yourself.',
    );
  }

  const recipientRows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, recipientId))
    .limit(1);
  if (recipientRows.length === 0) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  if (await isBlockedEitherDirection(db, senderId, recipientId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }
  if (await areFriends(db, senderId, recipientId)) {
    throw new RelationshipError('conflict', 'You are already friends.');
  }

  const existing = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(
          and(
            eq(friendRequests.senderId, senderId),
            eq(friendRequests.recipientId, recipientId),
          ),
          and(
            eq(friendRequests.senderId, recipientId),
            eq(friendRequests.recipientId, senderId),
          ),
        ),
      ),
    );

  const sameDirection = existing.find((row) => row.senderId === senderId);
  if (sameDirection) {
    throw new RelationshipError(
      'conflict',
      'You already have a pending request with this person.',
    );
  }

  const reverse = existing.find((row) => row.recipientId === senderId);
  if (reverse) {
    // Mutual intent: accept their pending request.
    return db.transaction(async (tx) => {
      await tx
        .update(friendRequests)
        .set({ status: 'accepted', respondedAt: new Date() })
        .where(eq(friendRequests.id, reverse.id));
      await insertFriendship(tx as never, senderId, recipientId);
      await writeAuditEvent(tx as never, {
        userId: senderId,
        eventType: 'friend.request_accepted',
        metadata: { via: 'mutual_request' },
      });
      return { outcome: 'accepted' as const };
    });
  }

  await db.transaction(async (tx) => {
    await tx.insert(friendRequests).values({
      senderId,
      recipientId,
      status: 'pending',
    });
    await writeAuditEvent(tx as never, {
      userId: senderId,
      eventType: 'friend.request_sent',
    });
  });
  return { outcome: 'sent' };
}

async function getPendingRequestForRecipient(
  db: Database,
  userId: string,
  requestId: string,
) {
  const rows = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.id, requestId),
        eq(friendRequests.recipientId, userId),
        eq(friendRequests.status, 'pending'),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function acceptFriendRequest(
  db: Database,
  userId: string,
  requestId: string,
): Promise<void> {
  const request = await getPendingRequestForRecipient(db, userId, requestId);
  if (!request) {
    throw new RelationshipError(
      'not_found',
      'That request is no longer available.',
    );
  }
  if (await isBlockedEitherDirection(db, userId, request.senderId)) {
    throw new RelationshipError('generic', GENERIC_UNAVAILABLE_MESSAGE);
  }

  await db.transaction(async (tx) => {
    await tx
      .update(friendRequests)
      .set({ status: 'accepted', respondedAt: new Date() })
      .where(eq(friendRequests.id, request.id));
    // Consume any reverse pending request — one friendship only.
    await tx
      .update(friendRequests)
      .set({ status: 'accepted', respondedAt: new Date() })
      .where(
        and(
          eq(friendRequests.senderId, userId),
          eq(friendRequests.recipientId, request.senderId),
          eq(friendRequests.status, 'pending'),
        ),
      );
    await insertFriendship(tx as never, userId, request.senderId);
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend.request_accepted',
    });
  });
}

export async function declineFriendRequest(
  db: Database,
  userId: string,
  requestId: string,
): Promise<void> {
  const request = await getPendingRequestForRecipient(db, userId, requestId);
  if (!request) {
    throw new RelationshipError(
      'not_found',
      'That request is no longer available.',
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .update(friendRequests)
      .set({ status: 'declined', respondedAt: new Date() })
      .where(eq(friendRequests.id, request.id));
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend.request_declined',
    });
  });
}

export async function cancelFriendRequest(
  db: Database,
  userId: string,
  requestId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.id, requestId),
        eq(friendRequests.senderId, userId),
        eq(friendRequests.status, 'pending'),
      ),
    )
    .limit(1);
  if (!rows[0]) {
    throw new RelationshipError(
      'not_found',
      'That request is no longer available.',
    );
  }
  await db.transaction(async (tx) => {
    await tx
      .update(friendRequests)
      .set({ status: 'cancelled', respondedAt: new Date() })
      .where(eq(friendRequests.id, rows[0]!.id));
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend.request_cancelled',
    });
  });
}

// ─── Listing & removal ───────────────────────────────────────────────────

export async function listFriends(db: Database, userId: string) {
  const rows = await db
    .select()
    .from(friendships)
    .where(
      or(eq(friendships.userAId, userId), eq(friendships.userBId, userId)),
    );

  const friendIds = rows.map((row) =>
    row.userAId === userId ? row.userBId : row.userAId,
  );
  if (friendIds.length === 0) {
    return [];
  }

  const users = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(or(...friendIds.map((id) => eq(user.id, id))));
  const names = new Map(users.map((row) => [row.id, row.name]));

  return rows.map((row) => {
    const friendId = row.userAId === userId ? row.userBId : row.userAId;
    return {
      friendshipId: row.id,
      userId: friendId,
      displayName: names.get(friendId) ?? 'Unknown user',
      since: row.createdAt,
    };
  });
}

export async function listPendingRequests(db: Database, userId: string) {
  const rows = await db
    .select()
    .from(friendRequests)
    .where(
      and(
        eq(friendRequests.status, 'pending'),
        or(
          eq(friendRequests.senderId, userId),
          eq(friendRequests.recipientId, userId),
        ),
      ),
    );

  const otherIds = rows.map((row) =>
    row.senderId === userId ? row.recipientId : row.senderId,
  );
  const users =
    otherIds.length === 0
      ? []
      : await db
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(or(...otherIds.map((id) => eq(user.id, id))));
  const names = new Map(users.map((row) => [row.id, row.name]));

  const incoming = rows
    .filter((row) => row.recipientId === userId)
    .map((row) => ({
      id: row.id,
      userId: row.senderId,
      displayName: names.get(row.senderId) ?? 'Unknown user',
      createdAt: row.createdAt,
    }));
  const outgoing = rows
    .filter((row) => row.senderId === userId)
    .map((row) => ({
      id: row.id,
      userId: row.recipientId,
      displayName: names.get(row.recipientId) ?? 'Unknown user',
      createdAt: row.createdAt,
    }));
  return { incoming, outgoing };
}

export async function removeFriendship(
  db: Database,
  userId: string,
  friendUserId: string,
): Promise<void> {
  const pair = canonicalPair(userId, friendUserId);
  await db.transaction(async (tx) => {
    await tx
      .delete(friendships)
      .where(
        and(
          eq(friendships.userAId, pair.userAId),
          eq(friendships.userBId, pair.userBId),
        ),
      );
    await writeAuditEvent(tx as never, {
      userId,
      eventType: 'friend.removed',
    });
  });
}
