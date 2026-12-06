import { createServer } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { ClientToServerEvents, DirectMessageDTO, ServerToClientEvents } from '@chessing/shared';

const TEST_SECRET = vi.hoisted(() => {
  const s = 'friends-dm-username-test-secret-0123456789abcdef';
  process.env.SUPABASE_JWT_SECRET = s;
  return s;
});

interface MockUser {
  id: string;
  email: string;
  username: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  statsVisibility: string;
  theme: string;
  avatarUrl: string | null;
  createdAt: Date;
  isBanned: boolean;
  ratings: Array<{
    category: 'BULLET' | 'BLITZ' | 'RAPID';
    rating: number;
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    bestRating: number;
  }>;
}

interface MockMessage {
  id: string;
  senderId: string;
  recipientId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
}

const store = vi.hoisted(() => ({
  users: new Map<string, MockUser>(),
  follows: [] as Array<{ followerId: string; followingId: string; createdAt: Date }>,
  messages: [] as MockMessage[],
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const usernameFilter = where.username as { equals?: string } | undefined;
        const notId = (where.id as { not?: string } | undefined)?.not;
        for (const u of store.users.values()) {
          if (notId && u.id === notId) continue;
          if (
            usernameFilter?.equals &&
            u.username.toLowerCase() === usernameFilter.equals.toLowerCase()
          ) {
            return { ...u };
          }
        }
        return null;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return store.users.get(where.id) ?? null;
        if (where.username) {
          for (const u of store.users.values()) {
            if (u.username === where.username) return u;
          }
        }
        return null;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockUser>;
        }) => {
          const u = store.users.get(where.id);
          if (!u) throw new Error('User not found');
          if (data.username !== undefined) u.username = data.username;
          if (data.statsVisibility !== undefined) u.statsVisibility = data.statsVisibility;
          if (data.theme !== undefined) u.theme = data.theme;
          if (data.avatarUrl !== undefined) u.avatarUrl = data.avatarUrl;
          return { ...u };
        },
      ),
    },
    userFollow: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        if (Array.isArray(where.OR)) {
          const pairs = where.OR as Array<{ followerId: string; followingId: string }>;
          return store.follows
            .filter((f) =>
              pairs.some((p) => p.followerId === f.followerId && p.followingId === f.followingId),
            )
            .map((f) => ({ ...f }));
        }
        if (typeof where.followerId === 'string') {
          return store.follows
            .filter((f) => f.followerId === where.followerId)
            .map((f) => ({
              ...f,
              following: store.users.get(f.followingId),
            }));
        }
        if (typeof where.followingId === 'string') {
          return store.follows
            .filter((f) => f.followingId === where.followingId)
            .map((f) => ({
              ...f,
              follower: store.users.get(f.followerId),
            }));
        }
        return [];
      }),
    },
    directMessage: {
      groupBy: vi.fn(async ({ where }: { where: { recipientId: string; readAt: null } }) => {
        const counts = new Map<string, number>();
        for (const m of store.messages) {
          if (m.recipientId === where.recipientId && m.readAt === null) {
            counts.set(m.senderId, (counts.get(m.senderId) ?? 0) + 1);
          }
        }
        return Array.from(counts.entries()).map(([senderId, count]) => ({
          senderId,
          _count: { _all: count },
        }));
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { senderId: string; recipientId: string; readAt: null };
          data: { readAt: Date };
        }) => {
          let count = 0;
          for (const m of store.messages) {
            if (
              m.senderId === where.senderId &&
              m.recipientId === where.recipientId &&
              m.readAt === null
            ) {
              m.readAt = data.readAt;
              count++;
            }
          }
          return { count };
        },
      ),
      findMany: vi.fn(async ({ where }: { where: { OR: Array<{ senderId: string; recipientId: string }> } }) => {
        const pairs = where.OR;
        return store.messages
          .filter((m) =>
            pairs.some((p) => p.senderId === m.senderId && p.recipientId === m.recipientId),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((m) => ({
            ...m,
            sender: { username: store.users.get(m.senderId)?.username ?? 'unknown' },
            recipient: { username: store.users.get(m.recipientId)?.username ?? 'unknown' },
          }));
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { senderId: string; recipientId: string; text: string };
        }) => {
          const msg: MockMessage = {
            id: `dm-${store.messages.length + 1}`,
            senderId: data.senderId,
            recipientId: data.recipientId,
            text: data.text,
            createdAt: new Date(),
            readAt: null,
          };
          store.messages.push(msg);
          return {
            ...msg,
            sender: { username: store.users.get(data.senderId)?.username ?? 'unknown' },
            recipient: { username: store.users.get(data.recipientId)?.username ?? 'unknown' },
          };
        },
      ),
    },
  },
}));

import { createApp } from '../src/app.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';
import { attachSocketServer, userRoom } from '../src/socket/index.js';

const ALICE_ID = '11111111-1111-1111-1111-111111111111';
const BOB_ID = '22222222-2222-2222-2222-222222222222';
const CHARLIE_ID = '33333333-3333-3333-3333-333333333333';

async function makeToken(userId: string, email: string) {
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(TEST_SECRET));
}

describe('Username rename & Friend direct messages', () => {
  let httpServer: ReturnType<typeof createServer>;
  let port: number;
  let closeSocket: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    let socketRef: ReturnType<typeof attachSocketServer>;
    app = createApp({
      isUserOnline: (userId) => socketRef?.isUserOnline(userId) ?? false,
      onDirectMessageSent: (message) => {
        socketRef?.io
          .to(userRoom(message.senderId))
          .to(userRoom(message.recipientId))
          .emit('dm:received', message);
      },
    });
    httpServer = createServer(app);
    socketRef = attachSocketServer(httpServer, {
      verifyToken: (token) => verifySupabaseJwt(token, TEST_SECRET),
      lookupUsername: async (uid) => store.users.get(uid)?.username ?? 'player',
    });
    closeSocket = socketRef.close;

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await closeSocket();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  beforeEach(() => {
    store.users.clear();
    store.follows.length = 0;
    store.messages.length = 0;

    store.users.set(ALICE_ID, {
      id: ALICE_ID,
      email: 'alice@chessing.dev',
      username: 'alice_chess',
      role: 'USER',
      statsVisibility: 'PUBLIC',
      theme: 'grayish-black',
      avatarUrl: null,
      createdAt: new Date(),
      isBanned: false,
      ratings: [
        { category: 'BLITZ', rating: 1450, gamesPlayed: 1, wins: 1, losses: 0, draws: 0, bestRating: 1450 },
      ],
    });
    store.users.set(BOB_ID, {
      id: BOB_ID,
      email: 'bob@chessing.dev',
      username: 'bob_chess',
      role: 'USER',
      statsVisibility: 'PUBLIC',
      theme: 'grayish-black',
      avatarUrl: null,
      createdAt: new Date(),
      isBanned: false,
      ratings: [
        { category: 'BLITZ', rating: 1520, gamesPlayed: 2, wins: 2, losses: 0, draws: 0, bestRating: 1520 },
      ],
    });
    store.users.set(CHARLIE_ID, {
      id: CHARLIE_ID,
      email: 'charlie@chessing.dev',
      username: 'charlie_chess',
      role: 'USER',
      statsVisibility: 'PUBLIC',
      theme: 'grayish-black',
      avatarUrl: null,
      createdAt: new Date(),
      isBanned: false,
      ratings: [],
    });

    // Alice <-> Bob are mutual friends; Charlie only follows Alice
    const now = new Date();
    store.follows.push(
      { followerId: ALICE_ID, followingId: BOB_ID, createdAt: now },
      { followerId: BOB_ID, followingId: ALICE_ID, createdAt: now },
      { followerId: CHARLIE_ID, followingId: ALICE_ID, createdAt: now },
    );
  });

  it('renames username cleanly and rejects duplicate usernames with 409', async () => {
    const aliceToken = await makeToken(ALICE_ID, 'alice@chessing.dev');

    const conflict = await request(app)
      .patch('/api/v1/auth/settings')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'BOB_CHESS' });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('USERNAME_TAKEN');

    const ok = await request(app)
      .patch('/api/v1/auth/settings')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'alice_gm' });

    expect(ok.status).toBe(200);
    expect(ok.body.username).toBe('alice_gm');
  });

  it('rejects profane usernames in all languages while allowing safe names', async () => {
    const aliceToken = await makeToken(ALICE_ID, 'alice@chessing.dev');

    for (const bad of ['x_amk_99', 'siktirgit1', 'p1c_pro', 'fuckyou99', 'Hurensohn_1', 'suka99']) {
      const res = await request(app)
        .patch('/api/v1/auth/settings')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ username: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('USERNAME_PROFANE');
    }

    const safe = await request(app)
      .patch('/api/v1/auth/settings')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'picasso_classic99' });
    expect(safe.status).toBe(200);
    expect(safe.body.username).toBe('picasso_classic99');
  });

  it('enforces mutual friendship for DMs, tracks unread counts, and marks messages read', async () => {
    const aliceToken = await makeToken(ALICE_ID, 'alice@chessing.dev');
    const bobToken = await makeToken(BOB_ID, 'bob@chessing.dev');

    // Charlie is not a mutual friend -> 403
    const denied = await request(app)
      .post('/api/v1/messages/charlie_chess')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ text: 'Selam' });
    expect(denied.status).toBe(403);

    // Bob sends DM to Alice
    const sent = await request(app)
      .post('/api/v1/messages/alice_chess')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ text: 'Selam dostum!' });
    expect(sent.status).toBe(201);
    expect(sent.body.text).toBe('Selam dostum!');

    // Alice checks /api/v1/follows and sees unreadCount = 1 for bob_chess
    const followsBefore = await request(app)
      .get('/api/v1/follows')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(followsBefore.status).toBe(200);
    expect(followsBefore.body.friends[0].username).toBe('bob_chess');
    expect(followsBefore.body.friends[0].unreadCount).toBe(1);

    // Alice opens history with bob_chess -> gets message and unread resets to 0
    const history = await request(app)
      .get('/api/v1/messages/bob_chess')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(1);
    expect(history.body.messages[0].text).toBe('Selam dostum!');

    const followsAfter = await request(app)
      .get('/api/v1/follows')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(followsAfter.body.friends[0].unreadCount).toBe(0);
  });

  it('delivers real-time DMs over Socket.IO dm:send -> dm:received and tracks online presence', async () => {
    const aliceToken = await makeToken(ALICE_ID, 'alice@chessing.dev');
    const bobToken = await makeToken(BOB_ID, 'bob@chessing.dev');

    const aliceSocket: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: aliceToken } },
    );
    const bobSocket: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: bobToken } },
    );

    await Promise.all([
      new Promise<void>((res, rej) => {
        aliceSocket.on('session:ready', () => res());
        aliceSocket.on('connect_error', rej);
      }),
      new Promise<void>((res, rej) => {
        bobSocket.on('session:ready', () => res());
        bobSocket.on('connect_error', rej);
      }),
    ]);

    const followsRes = await request(app)
      .get('/api/v1/follows')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(followsRes.body.friends[0].isOnline).toBe(true);

    const bobReceivedPromise = new Promise<DirectMessageDTO>((resolve) => {
      bobSocket.once('dm:received', resolve);
    });
    const aliceReceivedPromise = new Promise<DirectMessageDTO>((resolve) => {
      aliceSocket.once('dm:received', resolve);
    });

    aliceSocket.emit('dm:send', { recipientUsername: 'bob_chess', text: 'Maç atalım mı?' });

    const [bobMsg, aliceMsg] = await Promise.all([bobReceivedPromise, aliceReceivedPromise]);
    expect(bobMsg.text).toBe('Maç atalım mı?');
    expect(aliceMsg.text).toBe('Maç atalım mı?');
    expect(bobMsg.senderUsername).toBe('alice_chess');
    expect(bobMsg.recipientUsername).toBe('bob_chess');

    aliceSocket.disconnect();
    bobSocket.disconnect();
  });
});
