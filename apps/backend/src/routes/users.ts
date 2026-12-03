import { Router } from 'express';
import { z } from 'zod';
import type {
  GameResult,
  GameSummaryDTO,
  GameTermination,
  PublicProfileDTO,
  StatsVisibility,
  TimeCategory,
  TimeControlId,
} from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import { optionalAuth } from '../middleware/auth.js';

export const usersRouter = Router();

const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(32),
});

function paramString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Pure helper evaluating whether `viewerId` is allowed to see a profile's stats.
 * - `PUBLIC`: visible to everyone
 * - `HIDE_ALL`: hidden from everyone except the profile owner
 * - `HIDE_NON_FOLLOWING`: visible only if the profile owner follows the viewer
 */
export function evaluateStatsHidden(
  targetUserId: string,
  visibility: StatsVisibility,
  viewerId: string | undefined,
  targetFollowsViewer: boolean,
): boolean {
  if (viewerId && viewerId === targetUserId) return false;
  if (visibility === 'HIDE_ALL') return true;
  if (visibility === 'HIDE_NON_FOLLOWING') return !targetFollowsViewer;
  return false;
}

usersRouter.get('/search', optionalAuth, async (req, res, next) => {
  try {
    const { q } = SearchQuerySchema.parse(req.query);
    const users = await prisma.user.findMany({
      where: {
        isBanned: false,
        username: { contains: q, mode: 'insensitive' },
      },
      take: 15,
      select: {
        id: true,
        username: true,
        avatarUrl: true,
      },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/:username', optionalAuth, async (req, res, next) => {
  try {
    const username = paramString(req.params.username);
    if (!username) return next(AppError.badRequest('Username is required'));

    const user = await prisma.user.findUnique({
      where: { username },
      include: { ratings: true },
    });

    if (!user || user.isBanned) {
      return next(AppError.notFound('User not found'));
    }

    const viewerId = req.auth?.userId;
    const [followerCount, followingCount, v2t, t2v] = await Promise.all([
      prisma.userFollow.count({ where: { followingId: user.id } }),
      prisma.userFollow.count({ where: { followerId: user.id } }),
      viewerId && viewerId !== user.id
        ? prisma.userFollow.findUnique({
            where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
          })
        : Promise.resolve(null),
      viewerId && viewerId !== user.id
        ? prisma.userFollow.findUnique({
            where: { followerId_followingId: { followerId: user.id, followingId: viewerId } },
          })
        : Promise.resolve(null),
    ]);

    const viewerFollowsTarget = Boolean(v2t);
    const targetFollowsViewer = Boolean(t2v);

    const statsHidden = evaluateStatsHidden(
      user.id,
      user.statsVisibility,
      viewerId,
      targetFollowsViewer,
    );

    const dto: PublicProfileDTO = {
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      statsVisibility: user.statsVisibility,
      statsHidden,
      isFollowing: viewerFollowsTarget,
      isMutualFriend: viewerFollowsTarget && targetFollowsViewer,
      followerCount,
      followingCount,
      ratings: statsHidden
        ? []
        : user.ratings.map((r) => ({
            category: r.category,
            rating: r.rating,
            gamesPlayed: r.gamesPlayed,
            wins: r.wins,
            losses: r.losses,
            draws: r.draws,
            bestRating: r.bestRating,
          })),
      createdAt: user.createdAt.toISOString(),
    };

    res.json(dto);
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/:username/games', optionalAuth, async (req, res, next) => {
  try {
    const { limit, offset } = PaginationQuerySchema.parse(req.query);
    const username = paramString(req.params.username);
    if (!username) return next(AppError.badRequest('Username is required'));

    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, isBanned: true, statsVisibility: true },
    });

    if (!user || user.isBanned) {
      return next(AppError.notFound('User not found'));
    }

    const viewerId = req.auth?.userId;
    let targetFollowsViewer = false;
    if (viewerId && viewerId !== user.id && user.statsVisibility === 'HIDE_NON_FOLLOWING') {
      const follow = await prisma.userFollow.findUnique({
        where: { followerId_followingId: { followerId: user.id, followingId: viewerId } },
      });
      targetFollowsViewer = Boolean(follow);
    }

    const statsHidden = evaluateStatsHidden(
      user.id,
      user.statsVisibility,
      viewerId,
      targetFollowsViewer,
    );
    if (statsHidden) {
      res.json({ games: [], total: 0, statsHidden: true });
      return;
    }

    const where = {
      OR: [{ whiteUserId: user.id }, { blackUserId: user.id }],
    };

    const [rows, total] = await Promise.all([
      prisma.game.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          whiteUser: { select: { id: true, username: true } },
          blackUser: { select: { id: true, username: true } },
          _count: { select: { moves: true } },
        },
      }),
      prisma.game.count({ where }),
    ]);

    const games: GameSummaryDTO[] = rows
      .filter((r) => r.whiteUser && r.blackUser)
      .map((r) => ({
        gameId: r.id,
        category: r.category as TimeCategory,
        timeControl: r.timeControl as TimeControlId,
        isRated: r.isRated,
        status: r.status,
        result: (r.result as GameResult | null) ?? null,
        termination: (r.termination as GameTermination | null) ?? null,
        white: {
          userId: r.whiteUser!.id,
          username: r.whiteUser!.username,
          ratingBefore: r.whiteRatingBefore,
          ratingDelta: r.whiteRatingDelta,
        },
        black: {
          userId: r.blackUser!.id,
          username: r.blackUser!.username,
          ratingBefore: r.blackRatingBefore,
          ratingDelta: r.blackRatingDelta,
        },
        moveCount: r._count.moves,
        finalFen: r.finalFen,
        startedAt: r.startedAt?.toISOString() ?? null,
        endedAt: r.endedAt?.toISOString() ?? null,
      }));

    res.json({ games, total, statsHidden: false });
  } catch (err) {
    next(err);
  }
});
