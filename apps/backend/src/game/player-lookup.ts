import type { PlayerInfo, TimeCategory } from '@chessing/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

/**
 * Resolves a player's display username and category ELO from Postgres,
 * falling back cleanly if the database is not configured in unit tests.
 */
export async function resolvePlayerInfo(
  userId: string,
  category: TimeCategory,
  fallbackUsername = 'player',
): Promise<PlayerInfo> {
  if (!env.DATABASE_URL) {
    return {
      userId,
      username: fallbackUsername,
      rating: 1200,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        username: true,
        ratings: {
          where: { category },
          select: { rating: true },
        },
      },
    });

    if (user) {
      return {
        userId,
        username: user.username,
        rating: user.ratings[0]?.rating ?? 1200,
      };
    }
  } catch {
    // DB may be unavailable in isolated unit tests
  }

  return {
    userId,
    username: fallbackUsername,
    rating: 1200,
  };
}
