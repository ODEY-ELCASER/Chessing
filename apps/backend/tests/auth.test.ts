import { describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';

const app = createApp();

describe('Auth middleware & JWT verification', () => {
  it('returns 401 when Authorization header is missing', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 when Bearer token is invalid', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not-a-valid-jwt');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('verifies a valid HS256 Supabase-style JWT', async () => {
    const secret = 'super-secret-test-jwt-key-1234567890';
    const token = await new SignJWT({ email: 'kasparov@chessing.dev', role: 'authenticated' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject('11111111-2222-3333-4444-555555555555')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secret));

    const claims = await verifySupabaseJwt(token, secret);
    expect(claims).toEqual({
      userId: '11111111-2222-3333-4444-555555555555',
      email: 'kasparov@chessing.dev',
      role: 'authenticated',
    });
  });
});
