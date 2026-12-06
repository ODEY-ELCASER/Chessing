import { Router } from 'express';
import { z } from 'zod';
import {
  isProfaneUsername,
  TIME_CATEGORIES,
  type StatsVisibility,
  type ThemeId,
  type UserProfileDTO,
} from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const AvatarUrlSchema = z
  .string()
  .max(65_536, 'Avatar image is too large')
  .refine(
    (val) =>
      /^https?:\/\/.+/.test(val) ||
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
    'Avatar must be an http(s) URL or compressed PNG/JPEG/WebP data URI',
  )
  .nullable()
  .optional();

const UsernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be at most 24 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores');

const SyncBodySchema = z.object({
  username: UsernameSchema.optional(),
  avatarUrl: AvatarUrlSchema,
});

const SettingsBodySchema = z.object({
  username: UsernameSchema.optional(),
  statsVisibility: z.enum(['PUBLIC', 'HIDE_ALL', 'HIDE_NON_FOLLOWING']).optional(),
  theme: z.enum(['grayish-black', 'pure-black', 'dark-emerald', 'slate-navy']).optional(),
  avatarUrl: AvatarUrlSchema,
});

function buildDefaultUsername(email: string, userId: string): string {
  const prefix = email
    .split('@')[0]
    ?.replace(/[^a-zA-Z0-9_]/g, '')
    .slice(0, 14);
  const suffix = userId.replace(/-/g, '').slice(0, 6);
  const base = prefix && prefix.length >= 3 ? prefix : 'player';
  const candidate = `${base}_${suffix}`;
  return isProfaneUsername(candidate) ? `player_${suffix}` : candidate;
}

function toProfileDto(user: {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  statsVisibility: StatsVisibility;
  theme: string;
  createdAt: Date;
  ratings: Array<{
    category: 'BULLET' | 'BLITZ' | 'RAPID';
    rating: number;
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    bestRating: number;
  }>;
}): UserProfileDTO {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    role: user.role,
    statsVisibility: user.statsVisibility,
    theme: (user.theme as ThemeId) ?? 'grayish-black',
    ratings: user.ratings.map((r) => ({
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
}

/**
 * GET /api/v1/auth/me
 * Returns the authenticated user's profile and ELO ratings.
 */
authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { ratings: true },
    });

    if (!user) {
      return next(AppError.notFound('User profile not initialized. Call POST /api/v1/auth/sync first.'));
    }
    if (user.isBanned) {
      return next(AppError.forbidden(user.banReason ?? 'Account is banned'));
    }

    res.json(toProfileDto(user));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/auth/sync
 * Ensures a User row + default 1200 ELO ratings exist for the authenticated Supabase user.
 */
authRouter.post('/sync', requireAuth, async (req, res, next) => {
  try {
    const body = SyncBodySchema.parse(req.body ?? {});
    if (body.username !== undefined && isProfaneUsername(body.username)) {
      throw new AppError(400, 'USERNAME_PROFANE', 'Username contains inappropriate language');
    }
    const { userId, email } = req.auth!;

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: { ratings: true },
    });

    if (existing) {
      if (existing.isBanned) {
        return next(AppError.forbidden(existing.banReason ?? 'Account is banned'));
      }

      const avatarToSet = !existing.avatarUrl && body.avatarUrl ? body.avatarUrl : undefined;
      const needsUpdate =
        (body.username !== undefined && body.username !== existing.username) ||
        avatarToSet !== undefined;

      if (!needsUpdate) {
        res.json(toProfileDto(existing));
        return;
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          ...(body.username !== undefined ? { username: body.username } : {}),
          ...(avatarToSet !== undefined ? { avatarUrl: avatarToSet } : {}),
        },
        include: { ratings: true },
      });

      res.json(toProfileDto(updated));
      return;
    }

    if (!email) {
      return next(AppError.badRequest('Authenticated token is missing an email claim'));
    }

    const username = body.username ?? buildDefaultUsername(email, userId);

    const created = await prisma.user.create({
      data: {
        id: userId,
        email,
        username,
        avatarUrl: body.avatarUrl ?? null,
        ratings: {
          create: TIME_CATEGORIES.map((category) => ({
            category,
            rating: 1200,
            bestRating: 1200,
          })),
        },
      },
      include: { ratings: true },
    });

    res.status(201).json(toProfileDto(created));
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: string }).code === 'P2002'
    ) {
      return next(AppError.conflict('Username or email is already taken'));
    }
    next(err);
  }
});

/**
 * PATCH /api/v1/auth/settings
 * Updates username, profile privacy (statsVisibility), theme, or avatarUrl.
 */
authRouter.patch('/settings', requireAuth, async (req, res, next) => {
  try {
    const body = SettingsBodySchema.parse(req.body ?? {});
    const userId = req.auth!.userId;

    if (body.username !== undefined) {
      if (isProfaneUsername(body.username)) {
        throw new AppError(400, 'USERNAME_PROFANE', 'Username contains inappropriate language');
      }
      const existing = await prisma.user.findFirst({
        where: {
          username: { equals: body.username, mode: 'insensitive' },
          id: { not: userId },
        },
        select: { id: true },
      });
      if (existing) {
        throw new AppError(409, 'USERNAME_TAKEN', 'Username is already taken');
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.username !== undefined ? { username: body.username } : {}),
        ...(body.statsVisibility !== undefined ? { statsVisibility: body.statsVisibility } : {}),
        ...(body.theme !== undefined ? { theme: body.theme } : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
      },
      include: { ratings: true },
    });

    res.json(toProfileDto(updated));
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002'
    ) {
      return next(new AppError(409, 'USERNAME_TAKEN', 'Username is already taken'));
    }
    next(err);
  }
});
