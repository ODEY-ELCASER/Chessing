import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@chessing/shared';
import { attachSocketServer } from '../src/socket/index.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';

const TEST_SECRET = 'socket-test-jwt-secret-0123456789abcdef';

async function signTestToken(userId: string, email: string): Promise<string> {
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(TEST_SECRET));
}

describe('Socket.IO gateway', () => {
  let port: number;
  let closeSocket: () => Promise<void>;
  let httpServer: ReturnType<typeof createServer>;

  beforeAll(async () => {
    httpServer = createServer();
    const attached = attachSocketServer(httpServer, {
      verifyToken: (token) => verifySupabaseJwt(token, TEST_SECRET),
      lookupUsername: async (_userId, email) => email.split('@')[0] || 'player',
    });
    closeSocket = attached.close;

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

  it('rejects connections without a token', async () => {
    const client = createClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      autoConnect: true,
    });

    const err = await new Promise<Error>((resolve) => {
      client.on('connect_error', resolve);
    });
    client.disconnect();
    expect(err.message).toContain('UNAUTHORIZED');
  });

  it('accepts valid JWT handshake and emits session:ready', async () => {
    const token = await signTestToken('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', 'tal@chessing.dev');
    const client: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      {
        transports: ['websocket'],
        auth: { token },
      },
    );

    const ready = await new Promise<{ userId: string; username: string }>((resolve, reject) => {
      client.on('session:ready', resolve);
      client.on('connect_error', reject);
    });

    client.disconnect();
    expect(ready).toEqual({
      userId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      username: 'tal',
    });
  });
});
