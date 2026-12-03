import { Router } from 'express';
import { z } from 'zod';
import { TIME_CATEGORIES, type LeaderboardResponse } from '@chessing/shared';
import type { RatingService } from '../ratings/rating-service.js';

const LeaderboardQuerySchema = z.object({
  category: z.enum([...TIME_CATEGORIES, 'OVERALL']).default('OVERALL'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function createLeaderboardRouter(ratingService: RatingService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const { category, limit } = LeaderboardQuerySchema.parse(req.query);
      const entries = await ratingService.getLeaderboard(category, limit);
      const body: LeaderboardResponse = { category, entries };
      res.json(body);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
