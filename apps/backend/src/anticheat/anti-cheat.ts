import type { GameReviewMoveDTO, TimeCategory } from '@chessing/shared';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';

export interface TimingAnomaly {
  suspectId: string;
  gameId: string;
  reason: 'CONSTANT_BOT_TIMING' | 'INHUMAN_FAST_BURST';
  confidenceScore: number;
  meanMs: number;
  stdDevMs: number;
  sampleMoves: number;
}

const MIN_MOVES_TO_ANALYZE = 8;
const OPENING_SKIP_MOVES = 4;

function computeStats(values: number[]): { mean: number; stdDev: number } {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * Analyzes per-move thinking times for one side of a game.
 * Detects bot-like constant move intervals or inhumanly fast non-bullet bursts (NFR-02).
 */
export function analyzePlayerTiming(input: {
  gameId: string;
  userId: string;
  category: TimeCategory;
  moveTimesMs: number[];
}): TimingAnomaly | null {
  const sample = input.moveTimesMs.slice(OPENING_SKIP_MOVES);
  if (sample.length < MIN_MOVES_TO_ANALYZE) return null;

  const { mean, stdDev } = computeStats(sample);

  // Constant non-trivial delay (e.g. engine wrapper sleeping ~1200ms ± 30ms every move)
  if (mean >= 300 && stdDev <= 60) {
    const score = Math.min(0.98, Number((0.75 + (60 - stdDev) / 240).toFixed(2)));
    return {
      suspectId: input.userId,
      gameId: input.gameId,
      reason: 'CONSTANT_BOT_TIMING',
      confidenceScore: score,
      meanMs: Math.round(mean),
      stdDevMs: Math.round(stdDev),
      sampleMoves: sample.length,
    };
  }

  // Sustained <150ms middlegame moves in non-bullet controls
  if (input.category !== 'BULLET') {
    const ultraFastCount = sample.filter((ms) => ms < 150).length;
    if (ultraFastCount >= MIN_MOVES_TO_ANALYZE && ultraFastCount / sample.length >= 0.8) {
      return {
        suspectId: input.userId,
        gameId: input.gameId,
        reason: 'INHUMAN_FAST_BURST',
        confidenceScore: 0.72,
        meanMs: Math.round(mean),
        stdDevMs: Math.round(stdDev),
        sampleMoves: sample.length,
      };
    }
  }

  return null;
}

export async function recordGameAnomalies(input: {
  gameId: string;
  category: TimeCategory;
  whiteUserId: string;
  blackUserId: string;
  moves: GameReviewMoveDTO[];
}): Promise<TimingAnomaly[]> {
  const whiteTimes = input.moves.filter((m) => m.ply % 2 === 1).map((m) => m.timeSpentMs);
  const blackTimes = input.moves.filter((m) => m.ply % 2 === 0).map((m) => m.timeSpentMs);

  const candidates = [
    analyzePlayerTiming({
      gameId: input.gameId,
      userId: input.whiteUserId,
      category: input.category,
      moveTimesMs: whiteTimes,
    }),
    analyzePlayerTiming({
      gameId: input.gameId,
      userId: input.blackUserId,
      category: input.category,
      moveTimesMs: blackTimes,
    }),
  ].filter((a): a is TimingAnomaly => a !== null);

  for (const anomaly of candidates) {
    logger.warn({ anomaly }, 'Anti-cheat timing anomaly flagged');
    if (env.DATABASE_URL) {
      try {
        await prisma.fairPlayReport.create({
          data: {
            reporterId: null,
            suspectId: anomaly.suspectId,
            gameId: anomaly.gameId,
            category: 'ENGINE_CHEAT',
            description: `Automated ${anomaly.reason}: mean=${anomaly.meanMs}ms, stdDev=${anomaly.stdDevMs}ms over ${anomaly.sampleMoves} moves`,
            confidenceScore: anomaly.confidenceScore,
          },
        });
      } catch (err) {
        logger.error({ err, anomaly }, 'Failed to persist anti-cheat anomaly report');
      }
    }
  }

  return candidates;
}
