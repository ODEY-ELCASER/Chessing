import type {
  GameResult,
  LeaderboardCategory,
  LeaderboardEntryDTO,
  TimeCategory,
} from '@chessing/shared';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getUpstashRedis } from '../lib/redis.js';
import { calculateClassicElo } from './elo.js';

const LEADERBOARD_KEY_PREFIX = 'chessing:leaderboard:';

export interface RatingUpdateResult {
  whiteDelta: number;
  blackDelta: number;
}

export class RatingService {
  /**
   * Atomically updates both players' ELO and win/loss/draw stats in Postgres,
   * and syncs their updated scores into the Upstash Redis leaderboard ZSET.
   */
  async applyRatedGameResult(input: {
    category: TimeCategory;
    whiteUserId: string;
    blackUserId: string;
    result: GameResult;
  }): Promise<RatingUpdateResult> {
    if (!env.DATABASE_URL || input.whiteUserId === input.blackUserId) {
      return { whiteDelta: 0, blackDelta: 0 };
    }

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const [whiteRow, blackRow] = await Promise.all([
          tx.userRating.upsert({
            where: { userId_category: { userId: input.whiteUserId, category: input.category } },
            create: { userId: input.whiteUserId, category: input.category, rating: 1200, bestRating: 1200 },
            update: {},
          }),
          tx.userRating.upsert({
            where: { userId_category: { userId: input.blackUserId, category: input.category } },
            create: { userId: input.blackUserId, category: input.category, rating: 1200, bestRating: 1200 },
            update: {},
          }),
        ]);

        const elo = calculateClassicElo(
          { rating: whiteRow.rating, gamesPlayed: whiteRow.gamesPlayed },
          { rating: blackRow.rating, gamesPlayed: blackRow.gamesPlayed },
          input.result,
        );

        const whiteWin = input.result === '1-0' ? 1 : 0;
        const blackWin = input.result === '0-1' ? 1 : 0;
        const draw = input.result === '1/2-1/2' ? 1 : 0;

        await Promise.all([
          tx.userRating.update({
            where: { id: whiteRow.id },
            data: {
              rating: elo.whiteNewRating,
              gamesPlayed: { increment: 1 },
              wins: { increment: whiteWin },
              losses: { increment: blackWin },
              draws: { increment: draw },
              bestRating: Math.max(whiteRow.bestRating, elo.whiteNewRating),
            },
          }),
          tx.userRating.update({
            where: { id: blackRow.id },
            data: {
              rating: elo.blackNewRating,
              gamesPlayed: { increment: 1 },
              wins: { increment: blackWin },
              losses: { increment: whiteWin },
              draws: { increment: draw },
              bestRating: Math.max(blackRow.bestRating, elo.blackNewRating),
            },
          }),
        ]);

        return elo;
      });

      await this.syncLeaderboardScores(input.category, [
        { userId: input.whiteUserId, rating: outcome.whiteNewRating },
        { userId: input.blackUserId, rating: outcome.blackNewRating },
      ]);

      return {
        whiteDelta: outcome.whiteDelta,
        blackDelta: outcome.blackDelta,
      };
    } catch (err) {
      logger.error({ err, input }, 'Failed to apply rated game ELO updates');
      return { whiteDelta: 0, blackDelta: 0 };
    }
  }

  async getLeaderboard(
    category: LeaderboardCategory,
    limit = 50,
  ): Promise<LeaderboardEntryDTO[]> {
    const safeLimit = Math.min(Math.max(1, limit), 100);
    if (!env.DATABASE_URL) {
      return [];
    }

    if (category === 'OVERALL') {
      return this.getOverallLeaderboard(safeLimit);
    }

    const redis = getUpstashRedis();
    const key = `${LEADERBOARD_KEY_PREFIX}${category}`;

    if (redis) {
      try {
        const zMembers = await redis.zrange<string[]>(key, 0, safeLimit - 1, { rev: true });
        if (zMembers.length > 0) {
          const rows = await prisma.userRating.findMany({
            where: { category, userId: { in: zMembers }, user: { isBanned: false } },
            include: { user: { select: { id: true, username: true, avatarUrl: true } } },
          });
          const byId = new Map(rows.map((r) => [r.userId, r]));
          const entries: LeaderboardEntryDTO[] = [];
          for (const uid of zMembers) {
            const row = byId.get(uid);
            if (!row) continue;
            entries.push({
              rank: entries.length + 1,
              userId: row.user.id,
              username: row.user.username,
              avatarUrl: row.user.avatarUrl,
              rating: row.rating,
              gamesPlayed: row.gamesPlayed,
              wins: row.wins,
              losses: row.losses,
              draws: row.draws,
            });
          }
          if (entries.length > 0) return entries;
        }
      } catch (err) {
        logger.warn({ err, category }, 'Redis leaderboard lookup failed, falling back to Postgres');
      }
    }

    const rows = await prisma.userRating.findMany({
      where: { category, user: { isBanned: false } },
      orderBy: [{ rating: 'desc' }, { gamesPlayed: 'desc' }],
      take: safeLimit,
      include: { user: { select: { id: true, username: true, avatarUrl: true } } },
    });

    if (redis && rows.length > 0) {
      void this.syncLeaderboardScores(
        category,
        rows.map((r) => ({ userId: r.userId, rating: r.rating })),
      );
    }

    return rows.map((row, idx) => ({
      rank: idx + 1,
      userId: row.user.id,
      username: row.user.username,
      avatarUrl: row.user.avatarUrl,
      rating: row.rating,
      gamesPlayed: row.gamesPlayed,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
    }));
  }

  private async getOverallLeaderboard(limit: number): Promise<LeaderboardEntryDTO[]> {
    const users = await prisma.user.findMany({
      where: { isBanned: false },
      include: { ratings: true },
    });

    const ranked = users
      .map((u) => {
        const peakRating =
          u.ratings.length > 0 ? Math.max(...u.ratings.map((r) => r.rating)) : 1200;
        const gamesPlayed = u.ratings.reduce((sum, r) => sum + r.gamesPlayed, 0);
        const wins = u.ratings.reduce((sum, r) => sum + r.wins, 0);
        const losses = u.ratings.reduce((sum, r) => sum + r.losses, 0);
        const draws = u.ratings.reduce((sum, r) => sum + r.draws, 0);
        return {
          userId: u.id,
          username: u.username,
          avatarUrl: u.avatarUrl,
          rating: peakRating,
          gamesPlayed,
          wins,
          losses,
          draws,
        };
      })
      .sort((a, b) => b.rating - a.rating || b.gamesPlayed - a.gamesPlayed)
      .slice(0, limit);

    return ranked.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));
  }

  private async syncLeaderboardScores(
    category: TimeCategory,
    updates: Array<{ userId: string; rating: number }>,
  ): Promise<void> {
    const redis = getUpstashRedis();
    if (!redis || updates.length === 0) return;

    const key = `${LEADERBOARD_KEY_PREFIX}${category}`;
    try {
      const members = updates.map((u) => ({ score: u.rating, member: u.userId }));
      await redis.zadd(key, members[0]!, ...members.slice(1));
    } catch (err) {
      logger.warn({ err, category }, 'Failed to sync scores to Redis leaderboard');
    }
  }
}
