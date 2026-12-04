import { Router } from 'express';
import type { FollowOverviewResponse, FollowUserDTO } from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export interface FollowsRouterOptions {
  isUserOnline?: (userId: string) => boolean;
}

function bestRatingOf(ratings: Array<{ rating: number }>): number {
  return ratings.length > 0 ? Math.max(...ratings.map((r) => r.rating)) : 1200;
}

export function createFollowsRouter(options: FollowsRouterOptions = {}): Router {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const userId = req.auth!.userId;

      const [followingRows, followerRows, unreadGroups] = await Promise.all([
        prisma.userFollow.findMany({
          where: { followerId: userId },
          orderBy: { createdAt: 'desc' },
          include: {
            following: {
              select: {
                id: true,
                username: true,
                avatarUrl: true,
                isBanned: true,
                ratings: { select: { rating: true } },
              },
            },
          },
        }),
        prisma.userFollow.findMany({
          where: { followingId: userId },
          orderBy: { createdAt: 'desc' },
          include: {
            follower: {
              select: {
                id: true,
                username: true,
                avatarUrl: true,
                isBanned: true,
                ratings: { select: { rating: true } },
              },
            },
          },
        }),
        prisma.directMessage.groupBy({
          by: ['senderId'],
          where: { recipientId: userId, readAt: null },
          _count: { _all: true },
        }),
      ]);

      const followerIds = new Set(followerRows.map((r) => r.follower.id));
      const followingIds = new Set(followingRows.map((r) => r.following.id));
      const unreadBySender = new Map<string, number>(
        unreadGroups.map((g) => [g.senderId, g._count._all]),
      );

      const following: FollowUserDTO[] = followingRows
        .filter((r) => !r.following.isBanned)
        .map((r) => ({
          userId: r.following.id,
          username: r.following.username,
          avatarUrl: r.following.avatarUrl,
          bestRating: bestRatingOf(r.following.ratings),
          isMutualFriend: followerIds.has(r.following.id),
          followedAt: r.createdAt.toISOString(),
          isOnline: options.isUserOnline ? options.isUserOnline(r.following.id) : false,
          unreadCount: unreadBySender.get(r.following.id) ?? 0,
        }));

      const followers: FollowUserDTO[] = followerRows
        .filter((r) => !r.follower.isBanned)
        .map((r) => ({
          userId: r.follower.id,
          username: r.follower.username,
          avatarUrl: r.follower.avatarUrl,
          bestRating: bestRatingOf(r.follower.ratings),
          isMutualFriend: followingIds.has(r.follower.id),
          followedAt: r.createdAt.toISOString(),
          isOnline: options.isUserOnline ? options.isUserOnline(r.follower.id) : false,
          unreadCount: unreadBySender.get(r.follower.id) ?? 0,
        }));

      const friends = following.filter((u) => u.isMutualFriend);

      const body: FollowOverviewResponse = { following, followers, friends };
      res.json(body);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:username', requireAuth, async (req, res, next) => {
  try {
    const followerId = req.auth!.userId;
    const rawUsername = req.params.username;
    const targetUsername = Array.isArray(rawUsername) ? rawUsername[0] : rawUsername;
    if (!targetUsername) return next(AppError.badRequest('Username is required'));

    const target = await prisma.user.findUnique({
      where: { username: targetUsername },
      select: { id: true, isBanned: true },
    });

    if (!target || target.isBanned) {
      return next(AppError.notFound('User not found'));
    }
    if (target.id === followerId) {
      return next(AppError.badRequest('You cannot follow yourself'));
    }

    await prisma.userFollow.upsert({
      where: { followerId_followingId: { followerId, followingId: target.id } },
      create: { followerId, followingId: target.id },
      update: {},
    });

    const reverse = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId: target.id, followingId: followerId } },
    });

    res.status(201).json({ ok: true, isMutualFriend: Boolean(reverse) });
  } catch (err) {
    next(err);
  }
});

  router.delete('/:username', requireAuth, async (req, res, next) => {
  try {
    const followerId = req.auth!.userId;
    const rawUsername = req.params.username;
    const targetUsername = Array.isArray(rawUsername) ? rawUsername[0] : rawUsername;
    if (!targetUsername) return next(AppError.badRequest('Username is required'));

    const target = await prisma.user.findUnique({
      where: { username: targetUsername },
      select: { id: true },
    });

    if (!target) {
      return next(AppError.notFound('User not found'));
    }

    await prisma.userFollow.deleteMany({
      where: { followerId, followingId: target.id },
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

  return router;
}

export const followsRouter = createFollowsRouter();
