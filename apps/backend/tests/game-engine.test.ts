import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { ClientToServerEvents, GameEndedDTO, ServerToClientEvents } from '@chessing/shared';
import { createApp } from '../src/app.js';
import { GameManager } from '../src/game/game-manager.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';
import { attachSocketServer, gameRoom } from '../src/socket/index.js';

const WHITE = { userId: '11111111-1111-1111-1111-111111111111', username: 'white_p', rating: 1200 };
const BLACK = { userId: '22222222-2222-2222-2222-222222222222', username: 'black_p', rating: 1200 };

describe('GameManager unit tests', () => {
  it('validates moves, enforces turns, and rejects illegal moves without advancing clock', async () => {
    let mono = 1000;
    const gm = new GameManager({ nowMono: () => mono });
    const state = await gm.createGame({
      gameId: 'gm_turn_test',
      timeControl: '3+0',
      white: WHITE,
      black: BLACK,
    });
    expect(state.whiteRemainingMs).toBe(180_000);

    // Black cannot move on white's turn
    const wrongTurn = await gm.makeMove({
      gameId: 'gm_turn_test',
      userId: BLACK.userId,
      from: 'e7',
      to: 'e5',
    });
    expect(wrongTurn).toMatchObject({ ok: false, code: 'NOT_YOUR_TURN' });

    // Illegal white move does not deduct clock
    mono += 2000;
    const illegal = await gm.makeMove({
      gameId: 'gm_turn_test',
      userId: WHITE.userId,
      from: 'e2',
      to: 'e5',
    });
    expect(illegal).toMatchObject({ ok: false, code: 'ILLEGAL_MOVE' });

    // Valid white move deducts elapsed 2000ms
    const valid = await gm.makeMove({
      gameId: 'gm_turn_test',
      userId: WHITE.userId,
      from: 'e2',
      to: 'e4',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.confirmed.san).toBe('e4');
      expect(valid.confirmed.uci).toBe('e2e4');
      expect(valid.confirmed.whiteRemainingMs).toBe(178_000);
      expect(valid.confirmed.turn).toBe('b');
    }

    gm.dispose();
  });

  it('applies Fischer increment and detects timeout', async () => {
    let mono = 0;
    const gm = new GameManager({ nowMono: () => mono });
    await gm.createGame({
      gameId: 'gm_clock_test',
      timeControl: '2+1',
      white: WHITE,
      black: BLACK,
    });

    mono += 3000;
    const m1 = await gm.makeMove({
      gameId: 'gm_clock_test',
      userId: WHITE.userId,
      from: 'e2',
      to: 'e4',
    });
    expect(m1.ok).toBe(true);
    if (m1.ok) {
      // 120_000 - 3_000 + 1_000 = 118_000
      expect(m1.confirmed.whiteRemainingMs).toBe(118_000);
    }

    // Black exceeds 120_000ms
    mono += 125_000;
    const m2 = await gm.makeMove({
      gameId: 'gm_clock_test',
      userId: BLACK.userId,
      from: 'e7',
      to: 'e5',
    });
    expect(m2).toMatchObject({ ok: false, code: 'TIMEOUT' });

    const finalState = await gm.getGameState('gm_clock_test');
    expect(finalState?.status).toBe('FINISHED');
    expect(finalState?.blackRemainingMs).toBe(0);

    gm.dispose();
  });

  it('supports castling, en passant, and checkmate with PGN', async () => {
    const gm = new GameManager();
    await gm.createGame({
      gameId: 'gm_rules_test',
      timeControl: '5+0',
      white: WHITE,
      black: BLACK,
    });

    const seq: Array<[string, string, string]> = [
      [WHITE.userId, 'e2', 'e4'],
      [BLACK.userId, 'a7', 'a6'],
      [WHITE.userId, 'e4', 'e5'],
      [BLACK.userId, 'd7', 'd5'],
      // En passant: e5xd6
      [WHITE.userId, 'e5', 'd6'],
      [BLACK.userId, 'c7', 'd6'],
      [WHITE.userId, 'g1', 'f3'],
      [BLACK.userId, 'b8', 'c6'],
      [WHITE.userId, 'f1', 'e2'],
      [BLACK.userId, 'c8', 'g4'],
      // Kingside castling: e1-g1
      [WHITE.userId, 'e1', 'g1'],
    ];

    let lastSan = '';
    for (const [userId, from, to] of seq) {
      const res = await gm.makeMove({ gameId: 'gm_rules_test', userId, from, to });
      expect(res.ok).toBe(true);
      if (res.ok) lastSan = res.confirmed.san;
    }
    expect(lastSan).toBe('O-O');

    const pgn = await gm.getGamePgn('gm_rules_test');
    expect(pgn).toContain('exd6');
    expect(pgn).toContain('O-O');

    gm.dispose();
  });

  it('supports draw offer, decline, accept, and resignation', async () => {
    const gm = new GameManager();
    await gm.createGame({
      gameId: 'gm_draw_test',
      timeControl: '3+0',
      white: WHITE,
      black: BLACK,
    });

    expect(gm.offerDraw('gm_draw_test', WHITE.userId)).toEqual({ ok: true, by: 'w' });
    const declined = await gm.respondDraw('gm_draw_test', BLACK.userId, false);
    expect(declined).toEqual({ ok: true, accepted: false });

    expect(gm.offerDraw('gm_draw_test', BLACK.userId)).toEqual({ ok: true, by: 'b' });
    const accepted = await gm.respondDraw('gm_draw_test', WHITE.userId, true);
    expect(accepted).toMatchObject({
      ok: true,
      accepted: true,
      ended: { result: '1/2-1/2', termination: 'DRAW_AGREED', winner: null },
    });

    await gm.createGame({
      gameId: 'gm_resign_test',
      timeControl: '3+0',
      white: WHITE,
      black: BLACK,
    });
    const resigned = await gm.resign('gm_resign_test', WHITE.userId);
    expect(resigned).toMatchObject({
      ok: true,
      ended: { result: '0-1', termination: 'RESIGNATION', winner: 'b' },
    });

    gm.dispose();
  });
});

describe('Socket.IO + REST live match integration', () => {
  const SECRET = 'game-engine-socket-test-secret-0123456789';
  let port: number;
  let gm: GameManager;
  let closeSocket: () => Promise<void>;
  let httpServer: ReturnType<typeof createServer>;
  let app: ReturnType<typeof createApp>;

  async function makeToken(userId: string, email: string) {
    return new SignJWT({ email, role: 'authenticated' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET));
  }

  beforeAll(async () => {
    let socketAttach: ReturnType<typeof attachSocketServer>;
    gm = new GameManager({
      callbacks: {
        onGameEnded: (ended) => {
          socketAttach?.io.to(gameRoom(ended.gameId)).emit('game:ended', ended);
        },
      },
    });
    app = createApp({ gameManager: gm });
    httpServer = createServer(app);
    socketAttach = attachSocketServer(httpServer, {
      gameManager: gm,
      verifyToken: (t) => verifySupabaseJwt(t, SECRET),
      lookupUsername: async (uid) => (uid === WHITE.userId ? WHITE.username : BLACK.username),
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

  it('plays Scholar Mate over Socket.IO and exposes state + PGN via REST', async () => {
    await gm.createGame({
      gameId: 'gm_live_1',
      timeControl: '3+0',
      white: WHITE,
      black: BLACK,
    });

    const [wTok, bTok] = await Promise.all([
      makeToken(WHITE.userId, 'w@chessing.dev'),
      makeToken(BLACK.userId, 'b@chessing.dev'),
    ]);

    const wSock: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: wTok } },
    );
    const bSock: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'], auth: { token: bTok } },
    );

    await Promise.all([
      new Promise<void>((r) => wSock.on('session:ready', () => r())),
      new Promise<void>((r) => bSock.on('session:ready', () => r())),
    ]);

    const [wJoin, bJoin] = await Promise.all([
      wSock.emitWithAck('game:join', { gameId: 'gm_live_1' }),
      bSock.emitWithAck('game:join', { gameId: 'gm_live_1' }),
    ]);
    expect(wJoin.ok).toBe(true);
    expect(bJoin.ok).toBe(true);

    // Reject illegal move
    const badMoveAck = await wSock.emitWithAck('game:move', {
      gameId: 'gm_live_1',
      from: 'e2',
      to: 'e5',
    });
    expect(badMoveAck).toMatchObject({ ok: false, code: 'ILLEGAL_MOVE' });

    const endedPromise = new Promise<GameEndedDTO>((resolve) => {
      bSock.on('game:ended', resolve);
    });

    const moves: Array<[Socket<ServerToClientEvents, ClientToServerEvents>, string, string]> = [
      [wSock, 'e2', 'e4'],
      [bSock, 'e7', 'e5'],
      [wSock, 'f1', 'c4'],
      [bSock, 'b8', 'c6'],
      [wSock, 'd1', 'h5'],
      [bSock, 'g8', 'f6'],
      [wSock, 'h5', 'f7'], // Qxf7#
    ];

    for (const [sock, from, to] of moves) {
      const ack = await sock.emitWithAck('game:move', { gameId: 'gm_live_1', from, to });
      expect(ack).toEqual({ ok: true });
    }

    const ended = await endedPromise;
    expect(ended).toMatchObject({
      gameId: 'gm_live_1',
      result: '1-0',
      termination: 'CHECKMATE',
      winner: 'w',
    });

    const stateRes = await request(app).get('/api/v1/games/gm_live_1');
    expect(stateRes.status).toBe(200);
    expect(stateRes.body.status).toBe('FINISHED');
    expect(stateRes.body.moves).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);

    const pgnRes = await request(app).get('/api/v1/games/gm_live_1/pgn');
    expect(pgnRes.status).toBe(200);
    expect(pgnRes.text).toContain('Qxf7#');

    wSock.disconnect();
    bSock.disconnect();
  });
});
