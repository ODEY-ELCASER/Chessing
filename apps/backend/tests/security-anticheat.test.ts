import express from 'express';
import { describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import request from 'supertest';

const TEST_SECRET = vi.hoisted(() => {
  const s = 'security-anticheat-test-secret-0123456789';
  process.env.SUPABASE_JWT_SECRET = s;
  return s;
});

import { analyzePlayerTiming } from '../src/anticheat/anti-cheat.js';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/error.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';

describe('Rate limiting middleware', () => {
  it('enforces sliding window limits and returns 429 RATE_LIMITED', async () => {
    const app = express();
    app.use(
      '/limited',
      createRateLimiter({
        prefix: 'test',
        limit: 2,
        window: '60 s',
        windowMs: 60_000,
        forceMemory: true,
      }),
    );
    app.get('/limited', (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);

    const r1 = await request(app).get('/limited');
    expect(r1.status).toBe(200);
    expect(r1.headers['x-ratelimit-limit']).toBe('2');
    expect(r1.headers['x-ratelimit-remaining']).toBe('1');

    const r2 = await request(app).get('/limited');
    expect(r2.status).toBe(200);
    expect(r2.headers['x-ratelimit-remaining']).toBe('0');

    const r3 = await request(app).get('/limited');
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
    expect(r3.headers['retry-after']).toBeDefined();
  });
});

describe('Anti-Cheat timing anomaly detection', () => {
  it('does not flag natural human timing variance', () => {
    const res = analyzePlayerTiming({
      gameId: 'gm_human',
      userId: 'u_human',
      category: 'BLITZ',
      moveTimesMs: [500, 700, 900, 1100, 450, 2400, 820, 4100, 610, 1750, 3200, 950, 1400],
    });
    expect(res).toBeNull();
  });

  it('flags constant bot-like timing intervals', () => {
    const res = analyzePlayerTiming({
      gameId: 'gm_bot',
      userId: 'u_bot',
      category: 'RAPID',
      moveTimesMs: [600, 700, 800, 900, 1500, 1510, 1495, 1505, 1502, 1498, 1512, 1490],
    });
    expect(res).not.toBeNull();
    expect(res?.reason).toBe('CONSTANT_BOT_TIMING');
    expect(res?.confidenceScore).toBeGreaterThanOrEqual(0.8);
  });

  it('flags inhuman fast bursts in RAPID but allows them in BULLET', () => {
    const fastMoves = [400, 500, 450, 350, 90, 80, 110, 95, 85, 105, 90, 100];

    const rapid = analyzePlayerTiming({
      gameId: 'gm_fast_rapid',
      userId: 'u_fast',
      category: 'RAPID',
      moveTimesMs: fastMoves,
    });
    expect(rapid?.reason).toBe('INHUMAN_FAST_BURST');

    const bullet = analyzePlayerTiming({
      gameId: 'gm_fast_bullet',
      userId: 'u_fast',
      category: 'BULLET',
      moveTimesMs: fastMoves,
    });
    expect(bullet).toBeNull();
  });
});

describe('Fair-Play reports endpoint', () => {
  it('rejects unauthenticated and self-report requests', async () => {
    const app = createApp();

    const unauth = await request(app).post('/api/v1/reports').send({
      suspectId: '22222222-2222-2222-2222-222222222222',
      category: 'ENGINE_CHEAT',
    });
    expect(unauth.status).toBe(401);

    const token = await new SignJWT({ email: 'player@chessing.dev', role: 'authenticated' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject('11111111-1111-1111-1111-111111111111')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(TEST_SECRET));

    const selfReport = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .send({
        suspectId: '11111111-1111-1111-1111-111111111111',
        category: 'ENGINE_CHEAT',
      });
    expect(selfReport.status).toBe(400);
  });
});
