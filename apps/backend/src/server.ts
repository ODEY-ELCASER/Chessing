import { createServer } from 'node:http';
import { recordGameAnomalies } from './anticheat/anti-cheat.js';
import { env } from './config/env.js';
import { GameManager } from './game/game-manager.js';
import { PrismaGamePersistence } from './game/prisma-persistence.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { closeRedisClient } from './lib/redis.js';
import { ChallengeService } from './matchmaking/challenge-service.js';
import { InviteService } from './matchmaking/invite-service.js';
import { RatingService } from './ratings/rating-service.js';
import { attachSocketServer, gameRoom, userRoom } from './socket/index.js';
import { createApp } from './app.js';

let socketServer: ReturnType<typeof attachSocketServer>;
const ratingService = new RatingService();

const gameManager = new GameManager({
  persistence: new PrismaGamePersistence(),
  applyRatings: (input) => ratingService.applyRatedGameResult(input),
  callbacks: {
    onGameEnded: (ended) => {
      socketServer?.io.to(gameRoom(ended.gameId)).emit('game:ended', ended);
      void gameManager.getGameReview(ended.gameId).then((review) => {
        if (!review) return;
        return recordGameAnomalies({
          gameId: ended.gameId,
          category: review.game.category,
          whiteUserId: review.game.white.userId,
          blackUserId: review.game.black.userId,
          moves: review.moves,
        });
      });
    },
  },
});

const inviteService = new InviteService({
  gameManager,
  onInviteMatched: ({ gameId, hostUserId, hostColor }) => {
    socketServer?.io.to(userRoom(hostUserId)).emit('queue:matched', { gameId, color: hostColor });
  },
});

const challengeService = new ChallengeService({
  gameManager,
  onChallengeCreated: (challenge) => {
    socketServer?.io.to(userRoom(challenge.to.userId)).emit('challenge:received', {
      id: challenge.id,
      timeControl: challenge.timeControl,
      isRated: challenge.isRated,
      from: challenge.from,
      to: challenge.to,
      createdAt: challenge.createdAt,
    });
  },
  onChallengeAccepted: ({ gameId, challengerId, challengerColor }) => {
    socketServer?.io
      .to(userRoom(challengerId))
      .emit('queue:matched', { gameId, color: challengerColor });
  },
  onChallengeDeclined: ({ challengeId, notifyUserId, byUsername }) => {
    socketServer?.io
      .to(userRoom(notifyUserId))
      .emit('challenge:declined', { challengeId, byUsername });
  },
});

const app = createApp({
  gameManager,
  inviteService,
  challengeService,
  ratingService,
  getSpectatorCount: (gameId) => {
    const roomSize = socketServer?.io.sockets.adapter.rooms.get(gameRoom(gameId))?.size ?? 0;
    return Math.max(0, roomSize - 2);
  },
  isUserOnline: (userId) => socketServer?.isUserOnline(userId) ?? false,
  onDirectMessageSent: (message) => {
    socketServer?.io
      .to(userRoom(message.senderId))
      .to(userRoom(message.recipientId))
      .emit('dm:received', message);
  },
});
const httpServer = createServer(app);
socketServer = attachSocketServer(httpServer, { gameManager });

httpServer.listen(env.PORT, () => {
  logger.info(`🚀 Chessing backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// ---------------------------------------------------------------------------
// Graceful shutdown (Railway sends SIGTERM on redeploy)
// ---------------------------------------------------------------------------
let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down gracefully...');

  httpServer.close(async (err) => {
    if (err) {
      logger.error({ err }, 'Error while closing HTTP server');
      process.exit(1);
    }
    await Promise.allSettled([
      socketServer.close(),
      closeRedisClient(),
      prisma.$disconnect(),
    ]);
    logger.info('Shutdown complete');
    process.exit(0);
  });

  // Force exit if connections don't close in time.
  setTimeout(() => {
    logger.warn('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});
