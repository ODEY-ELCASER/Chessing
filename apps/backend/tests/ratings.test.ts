import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { GameManager } from '../src/game/game-manager.js';
import { calculateClassicElo, getKFactor } from '../src/ratings/elo.js';
import { RatingService } from '../src/ratings/rating-service.js';

describe('Classic ELO calculation', () => {
  it('selects K-factor based on games played and rating', () => {
    expect(getKFactor(1200, 0)).toBe(32);
    expect(getKFactor(2200, 29)).toBe(32);
    expect(getKFactor(1800, 30)).toBe(24);
    expect(getKFactor(2400, 50)).toBe(16);
  });

  it('computes symmetric deltas for equal ratings and respects draws', () => {
    const win = calculateClassicElo(
      { rating: 1200, gamesPlayed: 5 },
      { rating: 1200, gamesPlayed: 5 },
      '1-0',
    );
    expect(win).toEqual({
      whiteNewRating: 1216,
      blackNewRating: 1184,
      whiteDelta: 16,
      blackDelta: -16,
    });

    const draw = calculateClassicElo(
      { rating: 1200, gamesPlayed: 5 },
      { rating: 1200, gamesPlayed: 5 },
      '1/2-1/2',
    );
    expect(draw.whiteDelta).toBe(0);
    expect(draw.blackDelta).toBe(0);
  });

  it('rewards upsets and enforces 100 ELO floor', () => {
    const upset = calculateClassicElo(
      { rating: 1200, gamesPlayed: 5 },
      { rating: 1600, gamesPlayed: 5 },
      '1-0',
    );
    expect(upset.whiteDelta).toBeGreaterThan(25);
    expect(upset.blackDelta).toBe(-upset.whiteDelta);

    const floored = calculateClassicElo(
      { rating: 105, gamesPlayed: 5 },
      { rating: 1400, gamesPlayed: 5 },
      '0-1',
    );
    expect(floored.whiteNewRating).toBeGreaterThanOrEqual(100);
  });
});

describe('Game ELO integration, leaderboard & game review endpoint', () => {
  it('propagates rated deltas on game end and serves full move-by-move review', async () => {
    let mono = 1000;
    const gm = new GameManager({
      nowMono: () => mono,
      applyRatings: async ({ result }) => {
        const elo = calculateClassicElo(
          { rating: 1200, gamesPlayed: 0 },
          { rating: 1200, gamesPlayed: 0 },
          result,
        );
        return { whiteDelta: elo.whiteDelta, blackDelta: elo.blackDelta };
      },
    });

    const ratingService = new RatingService();
    const app = createApp({ gameManager: gm, ratingService });

    await gm.createGame({
      gameId: 'gm_review_1',
      timeControl: '3+0',
      isRated: true,
      white: { userId: 'w1', username: 'alice', rating: 1200 },
      black: { userId: 'b1', username: 'bob', rating: 1200 },
    });

    mono += 500;
    await gm.makeMove({ gameId: 'gm_review_1', userId: 'w1', from: 'e2', to: 'e4' });
    mono += 750;
    await gm.makeMove({ gameId: 'gm_review_1', userId: 'b1', from: 'e7', to: 'e5' });

    const resigned = await gm.resign('gm_review_1', 'b1');
    expect(resigned.ok).toBe(true);
    if (resigned.ok) {
      expect(resigned.ended.whiteRatingDelta).toBe(16);
      expect(resigned.ended.blackRatingDelta).toBe(-16);
    }

    const reviewRes = await request(app).get('/api/v1/games/gm_review_1/review');
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.game).toMatchObject({
      gameId: 'gm_review_1',
      result: '1-0',
      termination: 'RESIGNATION',
      white: { username: 'alice', ratingDelta: 16 },
      black: { username: 'bob', ratingDelta: -16 },
      moveCount: 2,
    });
    expect(reviewRes.body.moves).toHaveLength(2);
    expect(reviewRes.body.moves[0]).toMatchObject({
      ply: 1,
      san: 'e4',
      uci: 'e2e4',
      timeSpentMs: 500,
    });
    expect(reviewRes.body.moves[1]).toMatchObject({
      ply: 2,
      san: 'e5',
      uci: 'e7e5',
      timeSpentMs: 750,
    });

    const lbRes = await request(app).get('/api/v1/leaderboard?category=BLITZ');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body).toEqual({ category: 'BLITZ', entries: [] });

    const invalidCat = await request(app).get('/api/v1/leaderboard?category=INVALID');
    expect(invalidCat.status).toBe(400);

    gm.dispose();
  });
});
