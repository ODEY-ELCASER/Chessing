import { Router } from 'express';
import { z } from 'zod';
import { getTimeControl, type PlayerInfo, type TimeControlId } from '@chessing/shared';
import { resolvePlayerInfo } from '../game/player-lookup.js';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import type { ChallengeService } from '../matchmaking/challenge-service.js';
import { requireAuth } from '../middleware/auth.js';

const CreateChallengeSchema = z.object({
  targetUsername: z.string().trim().min(1).max(32),
  timeControl: z.string().min(1),
  isRated: z.boolean().optional(),
});

export interface ChallengesRouterOptions {
  resolveTargetByUsername?: (
    username: string,
    timeControl: TimeControlId,
  ) => Promise<PlayerInfo | null>;
}

export function createChallengesRouter(
  challengeService: ChallengeService,
  options: ChallengesRouterOptions = {},
): Router {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const list = challengeService.listForUser(req.auth!.userId);
    res.json(list);
  });

  router.post('/', requireAuth, async (req, res, next) => {
    try {
      const body = CreateChallengeSchema.parse(req.body ?? {});
      const tc = getTimeControl(body.timeControl);
      if (!tc) {
        return next(AppError.badRequest(`Unsupported time control: ${body.timeControl}`));
      }

      let targetInfo: PlayerInfo | null = null;
      if (options.resolveTargetByUsername) {
        targetInfo = await options.resolveTargetByUsername(
          body.targetUsername,
          tc.id as TimeControlId,
        );
      } else {
        const target = await prisma.user.findUnique({
          where: { username: body.targetUsername },
          select: {
            id: true,
            username: true,
            isBanned: true,
            ratings: { where: { category: tc.category }, select: { rating: true } },
          },
        });
        if (target && !target.isBanned) {
          targetInfo = {
            userId: target.id,
            username: target.username,
            rating: target.ratings[0]?.rating ?? 1200,
          };
        }
      }

      if (!targetInfo) {
        return next(AppError.notFound('Target player not found'));
      }

      const from = await resolvePlayerInfo(
        req.auth!.userId,
        tc.category,
        req.auth!.email.split('@')[0] || 'player',
      );

      const challenge = challengeService.createChallenge({
        from,
        to: targetInfo,
        timeControl: tc.id as TimeControlId,
        isRated: body.isRated,
      });

      res.status(201).json(challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/accept', requireAuth, async (req, res, next) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id) return next(AppError.badRequest('Challenge id is required'));
      const joined = await challengeService.acceptChallenge(id, req.auth!.userId);
      res.json(joined);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/decline', requireAuth, (req, res, next) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id) return next(AppError.badRequest('Challenge id is required'));
      const updated = challengeService.declineChallenge(id, req.auth!.userId);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
