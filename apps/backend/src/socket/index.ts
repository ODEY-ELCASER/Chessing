import type { Server as HttpServer } from 'node:http';
import { Server, type DefaultEventsMap } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { z } from 'zod';
import {
  getTimeControl,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type TimeControlId,
} from '@chessing/shared';
import { env } from '../config/env.js';
import { ChatFilter } from '../chat/chat-filter.js';
import { sendDirectMessage } from '../chat/direct-messages.js';
import { GameManager } from '../game/game-manager.js';
import { resolvePlayerInfo } from '../game/player-lookup.js';
import { PrismaGamePersistence } from '../game/prisma-persistence.js';
import { AppError } from '../lib/AppError.js';
import { verifySupabaseJwt, type VerifiedAuthClaims } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { createRedisClient } from '../lib/redis.js';
import { MatchmakingService } from '../matchmaking/matchmaking-service.js';

export interface SocketData {
  userId: string;
  email: string;
  username: string;
}

export type TypedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

export interface SocketServerOptions {
  verifyToken?: (token: string) => Promise<VerifiedAuthClaims>;
  lookupUsername?: (userId: string, email: string) => Promise<string>;
  lookupRating?: (userId: string, timeControl: TimeControlId) => Promise<number>;
  gameManager?: GameManager;
  matchmaking?: MatchmakingService;
  chatFilter?: ChatFilter;
}

export const userRoom = (userId: string) => `user:${userId}`;
export const gameRoom = (gameId: string) => `game:${gameId}`;

const QueueJoinPayloadSchema = z.object({
  timeControl: z.string().min(1),
});

const MovePayloadSchema = z.object({
  gameId: z.string().min(1),
  from: z.string().regex(/^[a-h][1-8]$/),
  to: z.string().regex(/^[a-h][1-8]$/),
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
});

const GameIdPayloadSchema = z.object({
  gameId: z.string().min(1),
});

const RespondDrawPayloadSchema = z.object({
  gameId: z.string().min(1),
  accept: z.boolean(),
});

const ChatSendPayloadSchema = z.object({
  gameId: z.string().min(1),
  text: z.string(),
});

const DmSendPayloadSchema = z.object({
  recipientUsername: z.string().trim().min(1),
  text: z.string(),
});

async function defaultLookupUsername(userId: string, email: string): Promise<string> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, isBanned: true },
    });
    if (user?.isBanned) {
      throw new Error('ACCOUNT_BANNED');
    }
    if (user?.username) return user.username;
  } catch (err) {
    if (err instanceof Error && err.message === 'ACCOUNT_BANNED') throw err;
  }
  return email.split('@')[0] || 'player';
}

function extractHandshakeToken(auth: unknown, authHeader: string | undefined): string | null {
  if (auth && typeof auth === 'object' && 'token' in auth) {
    const raw = (auth as { token?: unknown }).token;
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
  }
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return token;
  }
  return null;
}

export function attachSocketServer(
  httpServer: HttpServer,
  options: SocketServerOptions = {},
): {
  io: TypedSocketServer;
  gameManager: GameManager;
  matchmaking: MatchmakingService;
  isUserOnline: (userId: string) => boolean;
  close: () => Promise<void>;
} {
  const io: TypedSocketServer = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: true,
    },
    pingInterval: 20_000,
    pingTimeout: 15_000,
  });

  const gameManager =
    options.gameManager ??
    new GameManager({
      persistence: new PrismaGamePersistence(),
      callbacks: {
        onGameEnded: (ended) => {
          io.to(gameRoom(ended.gameId)).emit('game:ended', ended);
        },
      },
    });

  const matchmaking =
    options.matchmaking ??
    new MatchmakingService({
      gameManager,
      onMatched: ({ gameId, white, black }) => {
        logger.info(
          { gameId, white: white.username, black: black.username },
          'Matchmaking paired players',
        );
        io.to(userRoom(white.userId)).emit('queue:matched', { gameId, color: 'w' });
        io.to(userRoom(black.userId)).emit('queue:matched', { gameId, color: 'b' });
      },
    });

  const pubClient = createRedisClient('socket-pub');
  const subClient = pubClient ? pubClient.duplicate() : null;

  if (pubClient && subClient) {
    subClient.on('error', (err) => {
      logger.error({ err, label: 'socket-sub' }, 'Redis subscriber error');
    });
    io.adapter(createAdapter(pubClient, subClient));
    logger.info('Socket.IO configured with Upstash Redis adapter');
  }

  const verifyToken = options.verifyToken ?? ((token) => verifySupabaseJwt(token));
  const lookupUsername = options.lookupUsername ?? defaultLookupUsername;
  const chatFilter = options.chatFilter ?? new ChatFilter();

  io.use(async (socket, next) => {
    const token = extractHandshakeToken(
      socket.handshake.auth,
      socket.handshake.headers.authorization,
    );

    if (!token) {
      return next(new Error('UNAUTHORIZED: Missing access token'));
    }

    try {
      const claims = await verifyToken(token);
      const username = await lookupUsername(claims.userId, claims.email);
      socket.data.userId = claims.userId;
      socket.data.email = claims.email;
      socket.data.username = username;
      return next();
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'ACCOUNT_BANNED'
          ? 'FORBIDDEN: Account is banned'
          : 'UNAUTHORIZED: Invalid or expired access token';
      return next(new Error(msg));
    }
  });

  io.on('connection', (socket) => {
    const { userId, username } = socket.data;
    socket.join(userRoom(userId));

    const { activeGameIds, reconnectedGameIds } = gameManager.handleUserReconnected(userId);
    for (const gid of activeGameIds) {
      socket.join(gameRoom(gid));
    }
    for (const gid of reconnectedGameIds) {
      io.to(gameRoom(gid)).emit('game:opponentReconnected', { gameId: gid });
    }

    logger.debug({ socketId: socket.id, userId, username }, 'Socket connected');
    socket.emit('session:ready', { userId, username });

    socket.on('queue:join', async (payload, ack) => {
      const parsed = QueueJoinPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'BAD_REQUEST', message: 'Invalid timeControl' });
        return;
      }

      const tc = getTimeControl(parsed.data.timeControl);
      if (!tc) {
        ack?.({ ok: false, code: 'BAD_REQUEST', message: 'Unsupported timeControl' });
        return;
      }

      try {
        const rating = options.lookupRating
          ? await options.lookupRating(userId, tc.id as TimeControlId)
          : (await resolvePlayerInfo(userId, tc.category, username)).rating;

        await matchmaking.joinQueue({
          userId,
          username,
          rating,
          timeControl: tc.id as TimeControlId,
        });
        logger.info(
          { userId, username, timeControl: tc.id, queueSize: matchmaking.getQueueSize(tc.id as TimeControlId) },
          'Player joined matchmaking queue',
        );
        ack?.({ ok: true });
      } catch (err) {
        logger.error({ err, userId }, 'Failed to join matchmaking queue');
        ack?.({ ok: false, code: 'INTERNAL_ERROR', message: 'Failed to join queue' });
      }
    });

    socket.on('queue:leave', async (ack) => {
      await matchmaking.leaveQueue(userId);
      ack?.({ ok: true });
    });

    socket.on('game:join', async (payload, ack) => {
      const parsed = GameIdPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, code: 'BAD_REQUEST', message: 'Invalid gameId' });
        return;
      }

      const state = await gameManager.getGameState(parsed.data.gameId);
      if (!state) {
        ack?.({ ok: false, code: 'GAME_NOT_FOUND', message: 'Game not found' });
        return;
      }

      socket.join(gameRoom(parsed.data.gameId));
      ack?.({ ok: true, data: state });
    });

    socket.on('game:move', async (payload, ack) => {
      const parsed = MovePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        const msg = 'Invalid move payload';
        ack?.({ ok: false, code: 'VALIDATION_ERROR', message: msg });
        if (payload && typeof payload.gameId === 'string') {
          socket.emit('game:moveRejected', {
            gameId: payload.gameId,
            code: 'VALIDATION_ERROR',
            message: msg,
          });
        }
        return;
      }

      const outcome = await gameManager.makeMove({
        gameId: parsed.data.gameId,
        userId,
        from: parsed.data.from,
        to: parsed.data.to,
        promotion: parsed.data.promotion,
      });

      if (!outcome.ok) {
        ack?.({ ok: false, code: outcome.code, message: outcome.message });
        socket.emit('game:moveRejected', {
          gameId: parsed.data.gameId,
          code: outcome.code,
          message: outcome.message,
        });
        return;
      }

      ack?.({ ok: true });
      io.to(gameRoom(parsed.data.gameId)).emit('game:moveConfirmed', outcome.confirmed);
    });

    socket.on('game:resign', async (payload) => {
      const parsed = GameIdPayloadSchema.safeParse(payload);
      if (!parsed.success) return;

      const res = await gameManager.resign(parsed.data.gameId, userId);
      if (!res.ok) {
        socket.emit('error', { code: res.code, message: res.message });
      }
    });

    socket.on('game:offerDraw', (payload) => {
      const parsed = GameIdPayloadSchema.safeParse(payload);
      if (!parsed.success) return;

      const res = gameManager.offerDraw(parsed.data.gameId, userId);
      if (!res.ok) {
        socket.emit('error', { code: res.code, message: res.message });
        return;
      }
      io.to(gameRoom(parsed.data.gameId)).emit('game:drawOffered', {
        gameId: parsed.data.gameId,
        by: res.by,
      });
    });

    socket.on('game:respondDraw', async (payload) => {
      const parsed = RespondDrawPayloadSchema.safeParse(payload);
      if (!parsed.success) return;

      const res = await gameManager.respondDraw(parsed.data.gameId, userId, parsed.data.accept);
      if (!res.ok) {
        socket.emit('error', { code: res.code, message: res.message });
        return;
      }
      if (!res.accepted) {
        io.to(gameRoom(parsed.data.gameId)).emit('game:drawDeclined', {
          gameId: parsed.data.gameId,
        });
      }
    });

    socket.on('chat:send', async (payload) => {
      const parsed = ChatSendPayloadSchema.safeParse(payload);
      if (!parsed.success) return;

      const { gameId, text } = parsed.data;
      const state = await gameManager.getGameState(gameId);
      if (!state) {
        socket.emit('error', { code: 'GAME_NOT_FOUND', message: 'Game not found' });
        return;
      }

      const isPlayer = state.white.userId === userId || state.black.userId === userId;
      if (!isPlayer) {
        socket.emit('error', {
          code: 'NOT_A_PLAYER',
          message: 'Spectators cannot send player chat messages',
        });
        return;
      }

      const checked = chatFilter.checkAndSanitize(userId, text);
      if (!checked.ok) {
        socket.emit('error', { code: checked.code, message: checked.message });
        return;
      }

      io.to(gameRoom(gameId)).emit('chat:message', {
        gameId,
        userId,
        username,
        text: checked.text,
        sentAt: Date.now(),
      });
    });

    socket.on('dm:send', async (payload, ack) => {
      const parsed = DmSendPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        const err = { code: 'INVALID_DM', message: 'Invalid direct message payload' };
        ack?.({ ok: false, ...err });
        socket.emit('error', err);
        return;
      }

      try {
        const msg = await sendDirectMessage({
          senderId: userId,
          recipientUsername: parsed.data.recipientUsername,
          rawText: parsed.data.text,
          emitMessage: (sent) => {
            io.to(userRoom(sent.senderId)).to(userRoom(sent.recipientId)).emit('dm:received', sent);
          },
        });
        ack?.({ ok: true, data: msg });
      } catch (err) {
        if (err instanceof AppError) {
          ack?.({ ok: false, code: err.code, message: err.message });
          socket.emit('error', { code: err.code, message: err.message });
        } else {
          logger.error({ err, userId }, 'Failed to send direct message');
          ack?.({ ok: false, code: 'DM_FAILED', message: 'Failed to send message' });
          socket.emit('error', { code: 'DM_FAILED', message: 'Failed to send message' });
        }
      }
    });

    socket.on('disconnect', (reason) => {
      const hasOtherTabs = Array.from(io.sockets.sockets.values()).some(
        (s) => s.id !== socket.id && s.data.userId === userId,
      );
      if (!hasOtherTabs) {
        void matchmaking.leaveQueue(userId);
        const disconnects = gameManager.handleUserDisconnected(userId);
        for (const d of disconnects) {
          io.to(gameRoom(d.gameId)).emit('game:opponentDisconnected', d);
        }
      }
      logger.debug({ socketId: socket.id, userId, reason }, 'Socket disconnected');
    });
  });

  function isUserOnline(targetUserId: string): boolean {
    return (io.sockets.adapter.rooms.get(userRoom(targetUserId))?.size ?? 0) > 0;
  }

  async function close(): Promise<void> {
    matchmaking.dispose();
    gameManager.dispose();
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    await Promise.allSettled([pubClient?.quit(), subClient?.quit()]);
  }

  return { io, gameManager, matchmaking, isUserOnline, close };
}
