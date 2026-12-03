import { Router } from 'express';
import { z } from 'zod';
import { getTimeControl, type TimeControlId } from '@chessing/shared';
import { resolvePlayerInfo } from '../game/player-lookup.js';
import { AppError } from '../lib/AppError.js';
import type { InviteService } from '../matchmaking/invite-service.js';
import { requireAuth } from '../middleware/auth.js';

const CreateInviteSchema = z.object({
  timeControl: z.string().min(1),
  isRated: z.boolean().optional(),
});

export function createInvitesRouter(inviteService: InviteService): Router {
  const router = Router();

  router.post('/', requireAuth, async (req, res, next) => {
    try {
      const body = CreateInviteSchema.parse(req.body ?? {});
      const tc = getTimeControl(body.timeControl);
      if (!tc) {
        return next(AppError.badRequest(`Unsupported time control: ${body.timeControl}`));
      }

      const host = await resolvePlayerInfo(
        req.auth!.userId,
        tc.category,
        req.auth!.email.split('@')[0] || 'player',
      );

      const invite = await inviteService.createInvite({
        host,
        timeControl: tc.id as TimeControlId,
        isRated: body.isRated,
      });

      res.status(201).json(invite);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:code', (req, res, next) => {
    const invite = inviteService.getInvite(req.params.code);
    if (!invite) {
      return next(AppError.notFound('Invite room not found'));
    }
    res.json(invite);
  });

  router.post('/:code/join', requireAuth, async (req, res, next) => {
    try {
      const code = req.params.code;
      if (!code || typeof code !== 'string') {
        return next(AppError.badRequest('Invalid invite code'));
      }
      const existing = inviteService.getInvite(code);
      if (!existing) {
        return next(AppError.notFound('Invite room not found'));
      }

      const tc = getTimeControl(existing.timeControl)!;
      const joiner = await resolvePlayerInfo(
        req.auth!.userId,
        tc.category,
        req.auth!.email.split('@')[0] || 'player',
      );

      const joined = await inviteService.joinInvite(code, joiner);
      res.json(joined);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
