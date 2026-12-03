import { Router } from 'express';
import { AppError } from '../lib/AppError.js';
import type { GameManager } from '../game/game-manager.js';

export interface GamesRouterOptions {
  getSpectatorCount?: (gameId: string) => number;
}

export function createGamesRouter(
  gameManager: GameManager,
  options: GamesRouterOptions = {},
): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    const games = gameManager.listActiveGames(options.getSpectatorCount);
    res.json({ games });
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const state = await gameManager.getGameState(req.params.id);
      if (!state) {
        return next(AppError.notFound('Game not found'));
      }
      res.json(state);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/pgn', async (req, res, next) => {
    try {
      const pgn = await gameManager.getGamePgn(req.params.id);
      if (pgn === null) {
        return next(AppError.notFound('Game PGN not found'));
      }
      res.type('application/x-chess-pgn; charset=utf-8').send(pgn);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/review', async (req, res, next) => {
    try {
      const review = await gameManager.getGameReview(req.params.id);
      if (!review) {
        return next(AppError.notFound('Game review not found'));
      }
      res.json(review);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
