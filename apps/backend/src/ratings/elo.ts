import type { GameResult } from '@chessing/shared';

export interface EloPlayerInput {
  rating: number;
  gamesPlayed: number;
}

export interface EloOutcome {
  whiteNewRating: number;
  blackNewRating: number;
  whiteDelta: number;
  blackDelta: number;
}

const MIN_ELO = 100;

export function getKFactor(rating: number, gamesPlayed: number): number {
  if (gamesPlayed < 30) return 32;
  if (rating >= 2400) return 16;
  return 24;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

/**
 * Computes new classic ELO ratings and deltas for both players after a rated game.
 */
export function calculateClassicElo(
  white: EloPlayerInput,
  black: EloPlayerInput,
  result: GameResult,
): EloOutcome {
  const whiteScore = result === '1-0' ? 1 : result === '1/2-1/2' ? 0.5 : 0;
  const blackScore = 1 - whiteScore;

  const expectedWhite = expectedScore(white.rating, black.rating);
  const expectedBlack = 1 - expectedWhite;

  const kWhite = getKFactor(white.rating, white.gamesPlayed);
  const kBlack = getKFactor(black.rating, black.gamesPlayed);

  const whiteNewRating = Math.max(
    MIN_ELO,
    Math.round(white.rating + kWhite * (whiteScore - expectedWhite)),
  );
  const blackNewRating = Math.max(
    MIN_ELO,
    Math.round(black.rating + kBlack * (blackScore - expectedBlack)),
  );

  return {
    whiteNewRating,
    blackNewRating,
    whiteDelta: whiteNewRating - white.rating,
    blackDelta: blackNewRating - black.rating,
  };
}
