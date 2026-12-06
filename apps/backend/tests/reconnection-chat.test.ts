import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { io as createClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import type {
  ChatMessageDTO,
  ClientToServerEvents,
  GameEndedDTO,
  MoveConfirmedDTO,
  ServerToClientEvents,
} from '@chessing/shared';
import { createApp } from '../src/app.js';
import { ChatFilter } from '../src/chat/chat-filter.js';
import { GameManager } from '../src/game/game-manager.js';
import { verifySupabaseJwt } from '../src/lib/jwt.js';
import { attachSocketServer, gameRoom } from '../src/socket/index.js';

describe('ChatFilter unit tests', () => {
  it('masks profanity and enforces spam rate limits', () => {
    let now = 10_000;
    const filter = new ChatFilter({
      windowMs: 5_000,
      maxMessagesPerWindow: 2,
      nowEpoch: () => now,
    });

    expect(filter.checkAndSanitize('u1', '   ')).toMatchObject({ ok: false, code: 'INVALID_CHAT' });

    const masked = filter.checkAndSanitize('u1', 'Bu shit çok iyi hamleydi');
    expect(masked).toEqual({ ok: true, text: 'Bu **** çok iyi hamleydi' });

    const second = filter.checkAndSanitize('u1', 'İyi oyun!');
    expect(second).toEqual({ ok: true, text: 'İyi oyun!' });

    const limited = filter.checkAndSanitize('u1', '3. mesaj');
    expect(limited).toMatchObject({ ok: false, code: 'CHAT_RATE_LIMITED' });

    now += 5_100;
    expect(filter.checkAndSanitize('u1', 'Artık gönderebilirim')).toEqual({
      ok: true,
      text: 'Artık gönderebilirim',
    });
  });

  it('censors Turkish, obfuscated, and multilingual profanity without false positives', () => {
    const filter = new ChatFilter({ maxMessagesPerWindow: 20 });

    const safe = 'Veziri e5e götür, klasik açılışta eksik kalma, sık sık oyna! I am 455 elo, you got me.';
    expect(filter.checkAndSanitize('u2', safe)).toEqual({ ok: true, text: safe });

    const trSwear = filter.checkAndSanitize('u2', 'Siktir git piçler, götün ve amına koyim şerefsiz İbne');
    expect(trSwear).toEqual({
      ok: true,
      text: '****** git ******, ***** ve *********** ******** ****',
    });

    const bypass = filter.checkAndSanitize('u2', 'a.m.k f u c k s!kt!r o-r-o-s-p-u siiiiktiiir');
    expect(bypass).toEqual({
      ok: true,
      text: '***** ******* ****** *********** ***********',
    });

    const multi = filter.checkAndSanitize('u2', 'كسمك يا شرموطة иди нахуй сука Hurensohn 傻逼');
    expect(multi).toEqual({
      ok: true,
      text: '**** يا ****** иди ***** **** ********* **',
    });
  });
});

describe('Reconnection, Spectator Mode, Chat & Live Games', () => {
  const SECRET = 'reconnect-spectator-chat-secret-0123456789';
  const W_ID = '11111111-1111-1111-1111-111111111111';
  const B_ID = '22222222-2222-2222-2222-222222222222';
  const S_ID = '33333333-3333-3333-3333-333333333333';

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
      reconnectGraceMs: 180,
      callbacks: {
        onGameEnded: (ended) => {
          socketAttach?.io.to(gameRoom(ended.gameId)).emit('game:ended', ended);
        },
      },
    });
    app = createApp({
      gameManager: gm,
      getSpectatorCount: (gameId) => {
        const size = socketAttach?.io.sockets.adapter.rooms.get(gameRoom(gameId))?.size ?? 0;
        return Math.max(0, size - 2);
      },
    });
    httpServer = createServer(app);
    socketAttach = attachSocketServer(httpServer, {
      gameManager: gm,
      verifyToken: (t) => verifySupabaseJwt(t, SECRET),
      lookupUsername: async (uid) =>
        uid === W_ID ? 'white_p' : uid === B_ID ? 'black_p' : 'spec_p',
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

  it('supports spectator watching, filtered chat, /games/live, reconnect, and abandon timeout', async () => {
    await gm.createGame({
      gameId: 'gm_spec_1',
      timeControl: '3+0',
      white: { userId: W_ID, username: 'white_p', rating: 1450 },
      black: { userId: B_ID, username: 'black_p', rating: 1460 },
    });

    const [wTok, bTok, sTok] = await Promise.all([
      makeToken(W_ID, 'w@chessing.dev'),
      makeToken(B_ID, 'b@chessing.dev'),
      makeToken(S_ID, 's@chessing.dev'),
    ]);

    const connectPlayer = (token: string) =>
      createClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        auth: { token },
      }) as Socket<ServerToClientEvents, ClientToServerEvents>;

    const wSock = connectPlayer(wTok);
    let bSock = connectPlayer(bTok);
    const sSock = connectPlayer(sTok);

    await Promise.all([
      new Promise<void>((r) => wSock.on('session:ready', () => r())),
      new Promise<void>((r) => bSock.on('session:ready', () => r())),
      new Promise<void>((r) => sSock.on('session:ready', () => r())),
    ]);

    await Promise.all([
      wSock.emitWithAck('game:join', { gameId: 'gm_spec_1' }),
      bSock.emitWithAck('game:join', { gameId: 'gm_spec_1' }),
      sSock.emitWithAck('game:join', { gameId: 'gm_spec_1' }),
    ]);

    // /api/v1/games/live shows 1 active game and 1 spectator
    const liveRes = await request(app).get('/api/v1/games/live');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.games).toHaveLength(1);
    expect(liveRes.body.games[0]).toMatchObject({
      gameId: 'gm_spec_1',
      spectatorCount: 1,
    });

    // Spectator cannot make a move
    const specMove = await sSock.emitWithAck('game:move', {
      gameId: 'gm_spec_1',
      from: 'e2',
      to: 'e4',
    });
    expect(specMove).toMatchObject({ ok: false, code: 'NOT_A_PLAYER' });

    // Spectator receives white's confirmed move
    const specMoveP = new Promise<MoveConfirmedDTO>((r) => sSock.once('game:moveConfirmed', r));
    await wSock.emitWithAck('game:move', { gameId: 'gm_spec_1', from: 'e2', to: 'e4' });
    const confirmed = await specMoveP;
    expect(confirmed.san).toBe('e4');

    // Filtered chat from white reaches room
    const chatP = new Promise<ChatMessageDTO>((r) => bSock.once('chat:message', r));
    wSock.emit('chat:send', { gameId: 'gm_spec_1', text: 'Selam, fuck şanslar' });
    const msg = await chatP;
    expect(msg.text).toBe('Selam, **** şanslar');

    // Disconnect black -> white receives opponentDisconnected
    const discP = new Promise<{ gameId: string; reconnectDeadline: number }>((r) =>
      wSock.once('game:opponentDisconnected', r),
    );
    bSock.disconnect();
    const disc = await discP;
    expect(disc.gameId).toBe('gm_spec_1');

    // Reconnect black within 180ms -> white receives opponentReconnected
    const reconP = new Promise<{ gameId: string }>((r) =>
      wSock.once('game:opponentReconnected', r),
    );
    bSock = connectPlayer(bTok);
    await new Promise<void>((r) => bSock.on('session:ready', () => r()));
    const recon = await reconP;
    expect(recon.gameId).toBe('gm_spec_1');

    // Disconnect black and let grace window expire -> game ends ABANDONED
    const endedP = new Promise<GameEndedDTO>((r) => wSock.once('game:ended', r));
    bSock.disconnect();
    const ended = await endedP;
    expect(ended).toMatchObject({
      gameId: 'gm_spec_1',
      result: '1-0',
      termination: 'ABANDONED',
      winner: 'w',
    });

    wSock.disconnect();
    sSock.disconnect();
  });
});
