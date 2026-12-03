import { Chess, type Move } from 'chess.js';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20_000,
};

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99_999 : 99_999;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r]?.[c];
      if (!piece) continue;
      const centerBonus = (3.5 - Math.abs(3.5 - r)) * 4 + (3.5 - Math.abs(3.5 - c)) * 4;
      const val = (PIECE_VALUES[piece.type] ?? 0) + (piece.type !== 'k' ? centerBonus : 0);
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = chess.moves({ verbose: true });
  if (maximizing) {
    let maxEval = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const ev = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      maxEval = Math.max(maxEval, ev);
      alpha = Math.max(alpha, ev);
      if (beta <= alpha) break;
    }
    return maxEval;
  }

  let minEval = Infinity;
  for (const m of moves) {
    chess.move(m);
    const ev = minimax(chess, depth - 1, alpha, beta, true);
    chess.undo();
    minEval = Math.min(minEval, ev);
    beta = Math.min(beta, ev);
    if (beta <= alpha) break;
  }
  return minEval;
}

/**
 * Picks a move for the AI opponent at the requested difficulty level.
 */
export function pickBotMove(fen: string, difficulty: BotDifficulty): Move | null {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  if (difficulty === 'easy') {
    const captures = moves.filter((m) => m.captured);
    if (captures.length > 0 && Math.random() < 0.65) {
      return captures[Math.floor(Math.random() * captures.length)]!;
    }
    return moves[Math.floor(Math.random() * moves.length)]!;
  }

  const depth = difficulty === 'hard' ? 2 : 1;
  const maximizing = chess.turn() === 'w';
  let bestMove = moves[0]!;
  let bestScore = maximizing ? -Infinity : Infinity;

  // Lightly shuffle to avoid identical games every time
  const shuffled = [...moves].sort(() => Math.random() - 0.5);

  for (const m of shuffled) {
    chess.move(m);
    const score = minimax(chess, depth, -Infinity, Infinity, !maximizing);
    chess.undo();

    if ((maximizing && score > bestScore) || (!maximizing && score < bestScore)) {
      bestScore = score;
      bestMove = m;
    }
  }

  return bestMove;
}

/**
 * Returns positional score in pawns from White's perspective (e.g. +1.50 = White +1.5 pawns).
 */
export function evaluateFenPawns(fen: string): { label: string; whitePct: number } {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      const whiteWins = chess.turn() === 'b';
      return { label: whiteWins ? '#M (B)' : '#M (S)', whitePct: whiteWins ? 100 : 0 };
    }
    if (chess.isDraw()) return { label: '0.0', whitePct: 50 };

    const cp = evaluateBoard(chess);
    const pawns = cp / 100;
    const clamped = Math.max(-10, Math.min(10, pawns));
    const whitePct = Math.round(50 + clamped * 4.5);
    const label = pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
    return { label, whitePct };
  } catch {
    return { label: '0.0', whitePct: 50 };
  }
}
