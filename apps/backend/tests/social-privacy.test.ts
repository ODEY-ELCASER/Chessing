import { createServer } from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { ClientToServerEvents, ServerToClientEvents } from '@chessing/shared';

const TEST_SECRET = vi.hoisted(() => {
  const s = 'social-privacy-test-secret-0123456789abcdef';
  process.env.SUPABASE_JWT_SECRET = s;
  return s;
});

import { createApp } from '../src/app.js';
import { GameManager } from '../src/game/game-manager.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';
import { ChallengeService } from '../src/matchmaking/challenge-service.js';
import { errorHandler } from '../src/middleware/error.js';
import { RatingService } from '../src/ratings/rating-service.js';
import { createChallengesRouter } from '../src/routes/challenges.js';
import { evaluateStatsHidden } from '../src/routes/users.js';
import { attachSocketServer, userRoom } from '../src/socket/index.js';

describe('Stats privacy rules (evaluateStatsHidden)', () => {
  const OWNER = '11111111-1111-1111-1111-111111111111';
  const VIEWER = '22222222-2222-2222-2222-222222222222';

  it('handles PUBLIC, HIDE_ALL, and HIDE_NON_FOLLOWING accurately', () => {
    expect(evaluateStatsHidden(OWNER, 'PUBLIC', undefined, false)).toBe(false);
    expect(evaluateStatsHidden(OWNER, 'PUBLIC', VIEWER, false)).toBe(false);

    expect(evaluateStatsHidden(OWNER, 'HIDE_ALL', undefined, true)).toBe(true);
    expect(evaluateStatsHidden(OWNER, 'HIDE_ALL', VIEWER, true)).toBe(true);
    expect(evaluateStatsHidden(OWNER, 'HIDE_ALL', OWNER, false)).toBe(false);

    expect(evaluateStatsHidden(OWNER, 'HIDE_NON_FOLLOWING', undefined, false)).toBe(true);
    expect(evaluateStatsHidden(OWNER, 'HIDE_NON_FOLLOWING', VIEWER, false)).toBe(true);
    expect(evaluateStatsHidden(OWNER, 'HIDE_NON_FOLLOWING', VIEWER, true)).toBe(false);
    expect(evaluateStatsHidden(OWNER, 'HIDE_NON_FOLLOWING', OWNER, false)).toBe(false);
  });
});

describe('Friend challenges & OVERALL leaderboard', () => {
  const U1 = '11111111-1111-1111-1111-111111111111';
  const U2 = '22222222-2222-2222-2222-222222222222';
  let port: number;
  let closeSocket: () => Promise<void>;
  let httpServer: ReturnType<typeof createServer>;
  let app: ReturnType<typeof createApp>;
  let challengeApp: express.Express;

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
    const gm = new GameManager();
    const challengeService = new ChallengeService({
      gameManager: gm,
      pickChallengerColor: () => 'w',
      onChallengeCreated: (challenge) => {
        socketAttach?.io.to(userRoom(challenge.to.userId)).emit('challenge:received', {
          id: challenge.id,
          timeControl: challenge.timeControl,
          isRated: challenge.isRated,
          from: challenge.from,
          to: challenge.to,
          createdAt: challenge.createdAt,
        });
      },
      onChallengeAccepted: ({ gameId, challengerId, challengerColor }) => {
        socketAttach?.io
          .to(userRoom(challengerId))
          .emit('queue:matched', { gameId, color: challengerColor });
      },
      onChallengeDeclined: ({ challengeId, notifyUserId, byUsername }) => {
        socketAttach?.io
          .to(userRoom(notifyUserId))
          .emit('challenge:declined', { challengeId, byUsername });
      },
    });

    app = createApp({ gameManager: gm, ratingService: new RatingService() });
    challengeApp = express();
    challengeApp.use(express.json());
    challengeApp.use(
      '/api/v1/test-challenges',
      createChallengesRouter(challengeService, {
        resolveTargetByUsername: async (username) =>
          username === 'bob'
            ? { userId: U2, username: 'bob', rating: 1300 }
            : username === 'alice'
              ? { userId: U1, username: 'alice', rating: 1250 }
              : null,
      }),
    );
    challengeApp.use(errorHandler);

    httpServer = createServer(app);
    socketAttach = attachSocketServer(httpServer, {
      gameManager: gm,
      verifyToken: (t) => verifySupabaseJwt(t, TEST_SECRET),
      lookupUsername: async (uid) => (uid === U1 ? 'alice' : 'bob'),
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

  it('supports OVERALL leaderboard query', async () => {
    const res = await request(app).get('/api/v1/leaderboard?category=OVERALL');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ category: 'OVERALL', entries: [] });
  });

  it('sends friend challenge over Socket.IO, accepts it, and rejects self-challenge', async () => {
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

    // Self-challenge blocked
    const selfRes = await request(challengeApp)
      .post('/api/v1/test-challenges')
      .set('Authorization', `Bearer ${t1}`)
      .send({ targetUsername: 'alice', timeControl: '3+0' });
    expect(selfRes.status).toBe(400);

    const receivedP = new Promise<{ id: string; from: { username: string } }>((r) =>
      s2.once('challenge:received', r),
    );

    const createRes = await request(challengeApp)
      .post('/api/v1/test-challenges')
      .set('Authorization', `Bearer ${t1}`)
      .send({ targetUsername: 'bob', timeControl: '3+0', isRated: true });
    expect(createRes.status).toBe(201);

    const received = await receivedP;
    expect(received.id).toBe(createRes.body.id);
    expect(received.from.username).toBe('alice');

    const matchedP = new Promise<{ gameId: string; color: 'w' | 'b' }>((r) =>
      s1.once('queue:matched', r),
    );

    const acceptRes = await request(challengeApp)
      .post(`/api/v1/test-challenges/${received.id}/accept`)
      .set('Authorization', `Bearer ${t2}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.color).toBe('b');

    const matched = await matchedP;
    expect(matched).toEqual({ gameId: acceptRes.body.gameId, color: 'w' });

    s1.disconnect();
    s2.disconnect();
  });
});
