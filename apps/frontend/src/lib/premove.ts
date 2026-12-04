import { Chess, type Square } from 'chess.js';

function toCoord(sq: Square): { file: number; rank: number } {
  return {
    file: sq.charCodeAt(0) - 97,
    rank: Number(sq[1]) - 1,
  };
}

function toSquare(file: number, rank: number): Square {
  return `${String.fromCharCode(97 + file)}${rank + 1}` as Square;
}

/**
 * Returns pseudo-legal premove target squares for a player's piece regardless of whose turn it is
 * and regardless of intermediate blocking pieces (matching Chess.com / Lichess premove behavior).
 */
export function getPremoveTargets(fen: string, from: Square, playerColor: 'w' | 'b'): Set<Square> {
  const targets = new Set<Square>();
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return targets;
  }

  const piece = chess.get(from);
  if (!piece || piece.color !== playerColor) return targets;

  const { file: f0, rank: r0 } = toCoord(from);

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      if (f === f0 && r === r0) continue;
      const df = f - f0;
      const dr = r - r0;
      const af = Math.abs(df);
      const ar = Math.abs(dr);
      let ok = false;

      switch (piece.type) {
        case 'p': {
          const dir = playerColor === 'w' ? 1 : -1;
          const startRank = playerColor === 'w' ? 1 : 6;
          if (df === 0 && dr === dir) ok = true;
          else if (df === 0 && r0 === startRank && dr === dir * 2) ok = true;
          else if (af === 1 && dr === dir) ok = true;
          break;
        }
        case 'n':
          ok = (af === 1 && ar === 2) || (af === 2 && ar === 1);
          break;
        case 'b':
          ok = af === ar;
          break;
        case 'r':
          ok = df === 0 || dr === 0;
          break;
        case 'q':
          ok = df === 0 || dr === 0 || af === ar;
          break;
        case 'k':
          ok = (af <= 1 && ar <= 1) || (dr === 0 && af === 2 && (r0 === 0 || r0 === 7));
          break;
      }

      if (ok) targets.add(toSquare(f, r));
    }
  }

  return targets;
}
