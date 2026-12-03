import { Router } from 'express';
import { z } from 'zod';
import type { ReportDTO } from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export const reportsRouter = Router();

const CreateReportSchema = z.object({
  suspectId: z.string().uuid(),
  gameId: z.string().min(1).max(32).optional(),
  category: z.enum(['ENGINE_CHEAT', 'SANDBAGGING', 'VERBAL_ABUSE', 'STALLING']),
  description: z.string().trim().max(500).optional(),
});

reportsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = CreateReportSchema.parse(req.body ?? {});
    const reporterId = req.auth!.userId;

    if (body.suspectId === reporterId) {
      return next(AppError.badRequest('You cannot report yourself'));
    }

    const report = await prisma.fairPlayReport.create({
      data: {
        reporterId,
        suspectId: body.suspectId,
        gameId: body.gameId ?? null,
        category: body.category,
        description: body.description ?? null,
      },
    });

    const dto: ReportDTO = {
      id: report.id,
      suspectId: report.suspectId,
      gameId: report.gameId,
      category: report.category,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };

    res.status(201).json(dto);
  } catch (err) {
    next(err);
  }
});
