import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { ClientToServerEvents, ServerToClientEvents } from '@chessing/shared';

const TEST_SECRET = vi.hoisted(() => {
  const s = 'matchmaking-test-jwt-secret-0123456789abcdef';
  process.env.SUPABASE_JWT_SECRET = s;
  return s;
});

import { createApp } from '../src/app.js';
import { GameManager } from '../src/game/game-manager.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';
import { InviteService } from '../src/matchmaking/invite-service.js';
import {
  getAdaptiveEloWindow,
  MatchmakingService,
  type MatchCreatedEvent,
} from '../src/matchmaking/matchmaking-service.js';
import { attachSocketServer, gameRoom, userRoom } from '../src/socket/index.js';

describe('MatchmakingService unit tests', () => {
  it('computes adaptive ELO window thresholds correctly', () => {
    expect(getAdaptiveEloWindow(0)).toBe(50);
    expect(getAdaptiveEloWindow(4_999)).toBe(50);
    expect(getAdaptiveEloWindow(5_000)).toBe(100);
    expect(getAdaptiveEloWindow(15_000)).toBe(200);
    expect(getAdaptiveEloWindow(30_000)).toBe(400);
    expect(getAdaptiveEloWindow(60_000)).toBe(Number.POSITIVE_INFINITY);
  });

  it('matches players as adaptive ELO window widens over wait time', async () => {
    let now = 1_000;
    const matches: MatchCreatedEvent[] = [];
    const gm = new GameManager();
    const mm = new MatchmakingService({
      gameManager: gm,
      nowEpoch: () => now,
      pickColor: () => 'w',
      sweepIntervalMs: 0,
      onMatched: (m) => matches.push(m),
    });

    // 180 points apart -> should not match within 0-5s window (±50)
    await mm.joinQueue({ userId: 'u1', username: 'alice', rating: 1200, timeControl: '3+0' });
    const res2 = await mm.joinQueue({ userId: 'u2', username: 'bob', rating: 1380, timeControl: '3+0' });
    expect(res2.matched).toBe(false);
    expect(mm.getQueueSize('3+0')).toBe(2);

    // At +16s wait time, window widens to ±200 -> 180 diff now matches
    now += 16_000;
    const matchedPairs = await mm.sweepAll();
    expect(matchedPairs).toBe(1);
    expect(mm.getQueueSize('3+0')).toBe(0);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      timeControl: '3+0',
      white: { userId: 'u1', rating: 1200 },
      black: { userId: 'u2', rating: 1380 },
    });

    mm.dispose();
    gm.dispose();
  });

  it('prevents duplicate tickets for the same user', async () => {
    const gm = new GameManager();
    const mm = new MatchmakingService({
      gameManager: gm,
      sweepIntervalMs: 0,
      onMatched: () => {},
    });

    await mm.joinQueue({ userId: 'u1', username: 'alice', rating: 1200, timeControl: '3+0' });
    await mm.joinQueue({ userId: 'u1', username: 'alice', rating: 1200, timeControl: '3+0' });
    expect(mm.getQueueSize('3+0')).toBe(1);

    await mm.leaveQueue('u1');
    expect(mm.getQueueSize()).toBe(0);

    mm.dispose();
    gm.dispose();
  });
});

describe('Live Socket.IO matchmaking & Private Invites', () => {
  const U1 = '11111111-1111-1111-1111-111111111111';
  const U2 = '22222222-2222-2222-2222-222222222222';
  let port: number;
  let closeSocket: () => Promise<void>;
  let httpServer: ReturnType<typeof createServer>;
  let app: ReturnType<typeof createApp>;

  async function makeToken(userId: string, email: string) {
    return new SignJWT({ email, role: 'authenticated' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(TEST_SECRET));
  }

  beforeAll(async () => {
    let socketAttach: ReturnType<typeof attachSocketServer>;
    const gm = new GameManager({
      callbacks: {
        onGameEnded: (ended) => {
          socketAttach?.io.to(gameRoom(ended.gameId)).emit('game:ended', ended);
        },
      },
    });
    const invites = new InviteService({
      gameManager: gm,
      pickHostColor: () => 'w',
      onInviteMatched: ({ gameId, hostUserId, hostColor }) => {
        socketAttach?.io.to(userRoom(hostUserId)).emit('queue:matched', { gameId, color: hostColor });
      },
    });
    app = createApp({ gameManager: gm, inviteService: invites });
    httpServer = createServer(app);
    socketAttach = attachSocketServer(httpServer, {
      gameManager: gm,
      verifyToken: (t) => verifySupabaseJwt(t, TEST_SECRET),
      lookupUsername: async (uid) => (uid === U1 ? 'alice' : 'bob'),
      lookupRating: async () => 1200,
    });
    closeSocket = socketAttach.close;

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

  it('pairs two players over Socket.IO queue:join and lets them play', async () => {
    const [t1, t2] = await Promise.all([
      makeToken(U1, 'alice@chessing.dev'),
      makeToken(U2, 'bob@chessing.dev'),
    ]);

    const s1: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: t1 } },
    );
    const s2: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: t2 } },
    );

    await Promise.all([
      new Promise<void>((r) => s1.on('session:ready', () => r())),
      new Promise<void>((r) => s2.on('session:ready', () => r())),
    ]);

    const m1P = new Promise<{ gameId: string; color: 'w' | 'b' }>((r) =>
      s1.once('queue:matched', r),
    );
    const m2P = new Promise<{ gameId: string; color: 'w' | 'b' }>((r) =>
      s2.once('queue:matched', r),
    );

    const a1 = await s1.emitWithAck('queue:join', { timeControl: '3+0' });
    const a2 = await s2.emitWithAck('queue:join', { timeControl: '3+0' });
    expect(a1).toEqual({ ok: true });
    expect(a2).toEqual({ ok: true });

    const [m1, m2] = await Promise.all([m1P, m2P]);
    expect(m1.gameId).toBe(m2.gameId);
    expect([m1.color, m2.color].sort()).toEqual(['b', 'w']);

    const j1 = await s1.emitWithAck('game:join', { gameId: m1.gameId });
    expect(j1.ok).toBe(true);

    s1.disconnect();
    s2.disconnect();
  });

  it('creates a private invite, notifies host via Socket.IO when friend joins', async () => {
    const [t1, t2] = await Promise.all([
      makeToken(U1, 'alice@chessing.dev'),
      makeToken(U2, 'bob@chessing.dev'),
    ]);

    const hostSock: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: t1 } },
    );
    await new Promise<void>((r) => hostSock.on('session:ready', () => r()));

    const createRes = await request(app)
      .post('/api/v1/invites')
      .set('Authorization', `Bearer ${t1}`)
      .send({ timeControl: '5+0', isRated: false });
    expect(createRes.status).toBe(201);
    expect(createRes.body.inviteCode).toBeTypeOf('string');
    expect(createRes.body.status).toBe('WAITING');

    const code = createRes.body.inviteCode as string;

    // Self-join must fail
    const selfJoin = await request(app)
      .post(`/api/v1/invites/${code}/join`)
      .set('Authorization', `Bearer ${t1}`);
    expect(selfJoin.status).toBe(400);

    const hostMatchedP = new Promise<{ gameId: string; color: 'w' | 'b' }>((r) =>
      hostSock.once('queue:matched', r),
    );

    const joinRes = await request(app)
      .post(`/api/v1/invites/${code}/join`)
      .set('Authorization', `Bearer ${t2}`);
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.color).toBe('b');
    expect(joinRes.body.state.timeControl).toBe('5+0');

    const hostMatched = await hostMatchedP;
    expect(hostMatched).toEqual({ gameId: joinRes.body.gameId, color: 'w' });

    hostSock.disconnect();
  });
});
