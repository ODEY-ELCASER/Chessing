import type { GameResult, GameReviewDTO, GameStateDTO, GameTermination, TimeCategory, TimeControlId } from '@chessing/shared';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import type {
  GamePersistence,
  PersistedGameEnd,
  PersistedGameStart,
  PersistedMoveInput,
} from './types.js';

export class PrismaGamePersistence implements GamePersistence {
  async onGameCreated(game: PersistedGameStart): Promise<void> {
    try {
      await prisma.game.create({
        data: {
          id: game.id,
          whiteUserId: game.whiteUserId,
          blackUserId: game.blackUserId,
          category: game.category,
          timeControl: game.timeControl,
          isRated: game.isRated,
          status: 'ACTIVE',
          startedAt: game.startedAt,
          whiteRatingBefore: game.whiteRatingBefore,
          blackRatingBefore: game.blackRatingBefore,
          initialFen: game.initialFen,
        },
      });
    } catch (err) {
      logger.error({ err, gameId: game.id }, 'Failed to persist created game');
    }
  }

  async onMoveRecorded(move: PersistedMoveInput): Promise<void> {
    try {
      await prisma.gameMove.create({
        data: {
          gameId: move.gameId,
          ply: move.ply,
          moveNumber: move.moveNumber,
          san: move.san,
          uci: move.uci,
          fenAfter: move.fenAfter,
          timeSpentMs: move.timeSpentMs,
          whiteRemainingMs: move.whiteRemainingMs,
          blackRemainingMs: move.blackRemainingMs,
        },
      });
    } catch (err) {
      logger.error({ err, gameId: move.gameId, ply: move.ply }, 'Failed to persist game move');
    }
  }

  async onGameEnded(end: PersistedGameEnd): Promise<void> {
    try {
      await prisma.game.update({
        where: { id: end.id },
        data: {
          status: 'FINISHED',
          result: end.result,
          termination: end.termination,
          endedAt: end.endedAt,
          finalFen: end.finalFen,
          pgn: end.pgn,
          whiteRatingDelta: end.whiteRatingDelta,
          blackRatingDelta: end.blackRatingDelta,
        },
      });
    } catch (err) {
      logger.error({ err, gameId: end.id }, 'Failed to persist ended game');
    }
  }

  async getGameState(gameId: string): Promise<GameStateDTO | null> {
    const row = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        whiteUser: { select: { id: true, username: true } },
        blackUser: { select: { id: true, username: true } },
        moves: { orderBy: { ply: 'asc' }, select: { san: true, whiteRemainingMs: true, blackRemainingMs: true, fenAfter: true } },
      },
    });
    if (!row || !row.whiteUser || !row.blackUser) return null;

    const lastMove = row.moves[row.moves.length - 1];
    return {
      gameId: row.id,
      timeControl: row.timeControl as TimeControlId,
      white: {
        userId: row.whiteUser.id,
        username: row.whiteUser.username,
        rating: row.whiteRatingBefore ?? 1200,
      },
      black: {
        userId: row.blackUser.id,
        username: row.blackUser.username,
        rating: row.blackRatingBefore ?? 1200,
      },
      fen: row.finalFen ?? lastMove?.fenAfter ?? row.initialFen,
      moves: row.moves.map((m) => m.san),
      turn: row.moves.length % 2 === 0 ? 'w' : 'b',
      whiteRemainingMs: lastMove?.whiteRemainingMs ?? 0,
      blackRemainingMs: lastMove?.blackRemainingMs ?? 0,
      serverTime: Date.now(),
      status: row.status === 'ACTIVE' ? 'ACTIVE' : 'FINISHED',
    };
  }

  async getGamePgn(gameId: string): Promise<string | null> {
    const row = await prisma.game.findUnique({
      where: { id: gameId },
      select: { pgn: true },
    });
    return row?.pgn ?? null;
  }

  async getGameReview(gameId: string): Promise<GameReviewDTO | null> {
    const row = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        whiteUser: { select: { id: true, username: true } },
        blackUser: { select: { id: true, username: true } },
        moves: { orderBy: { ply: 'asc' } },
      },
    });
    if (!row || !row.whiteUser || !row.blackUser) return null;

    return {
      game: {
        gameId: row.id,
        category: row.category as TimeCategory,
        timeControl: row.timeControl as TimeControlId,
        isRated: row.isRated,
        status: row.status,
        result: (row.result as GameResult | null) ?? null,
        termination: (row.termination as GameTermination | null) ?? null,
        white: {
          userId: row.whiteUser.id,
          username: row.whiteUser.username,
          ratingBefore: row.whiteRatingBefore,
          ratingDelta: row.whiteRatingDelta,
        },
        black: {
          userId: row.blackUser.id,
          username: row.blackUser.username,
          ratingBefore: row.blackRatingBefore,
          ratingDelta: row.blackRatingDelta,
        },
        moveCount: row.moves.length,
        startedAt: row.startedAt?.toISOString() ?? null,
        endedAt: row.endedAt?.toISOString() ?? null,
      },
      initialFen: row.initialFen,
      finalFen: row.finalFen,
      pgn: row.pgn,
      moves: row.moves.map((m) => ({
        ply: m.ply,
        moveNumber: m.moveNumber,
        san: m.san,
        uci: m.uci,
        fenAfter: m.fenAfter,
        timeSpentMs: m.timeSpentMs,
        whiteRemainingMs: m.whiteRemainingMs,
        blackRemainingMs: m.blackRemainingMs,
      })),
    };
  }
}

export const noopGamePersistence: GamePersistence = {
  async onGameCreated() {},
  async onMoveRecorded() {},
  async onGameEnded() {},
  async getGameState() {
    return null;
  },
  async getGamePgn() {
    return null;
  },
  async getGameReview() {
    return null;
  },
};
