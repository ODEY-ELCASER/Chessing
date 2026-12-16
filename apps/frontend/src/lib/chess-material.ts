import { useEffect, useState } from 'react';

export type CapturedPieceType = 'q' | 'r' | 'b' | 'n' | 'p';

const STARTING_COUNTS: Record<CapturedPieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_VALUES: Record<CapturedPieceType, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const PIECE_ORDER: CapturedPieceType[] = ['q', 'r', 'b', 'n', 'p'];

export interface MaterialSummary {
  whiteLead: number;
  blackLead: number;
  capturedByWhite: CapturedPieceType[];
  capturedByBlack: CapturedPieceType[];
}

/**
 * Computes material advantage and captured pieces for both sides from a FEN string.
 */
export function computeMaterialAndCaptures(fen: string): MaterialSummary {
  const boardPart = fen.split(' ')[0] ?? '';
  const whiteCounts: Record<CapturedPieceType, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const blackCounts: Record<CapturedPieceType, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };

  let wScore = 0;
  let bScore = 0;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase() as CapturedPieceType;
    if (!(lower in PIECE_VALUES)) continue;
    if (ch >= 'A' && ch <= 'Z') {
      whiteCounts[lower] += 1;
      wScore += PIECE_VALUES[lower];
    } else {
      blackCounts[lower] += 1;
      bScore += PIECE_VALUES[lower];
    }
  }

  const capturedByWhite: CapturedPieceType[] = [];
  const capturedByBlack: CapturedPieceType[] = [];

  for (const piece of PIECE_ORDER) {
    const lostBlack = Math.max(0, STARTING_COUNTS[piece] - blackCounts[piece]);
    for (let i = 0; i < lostBlack; i += 1) capturedByWhite.push(piece);

    const lostWhite = Math.max(0, STARTING_COUNTS[piece] - whiteCounts[piece]);
    for (let i = 0; i < lostWhite; i += 1) capturedByBlack.push(piece);
  }

  return {
    whiteLead: Math.max(0, wScore - bScore),
    blackLead: Math.max(0, bScore - wScore),
    capturedByWhite,
    capturedByBlack,
  };
}

const FOCUS_MODE_KEY = 'chessing_focus_mode';
const FOCUS_MODE_EVENT = 'chessing:focus-mode-changed';

function readFocusMode(): boolean {
  try {
    return localStorage.getItem(FOCUS_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setFocusModeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(FOCUS_MODE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new Event(FOCUS_MODE_EVENT));
  } catch {
    // ignore storage errors
  }
}

/**
 * Persisted Focus Mode toggle hiding opponent identity and ELO before/during matches.
 */
export function useFocusMode(): [boolean, (enabled: boolean) => void] {
  const [focusMode, setFocusMode] = useState<boolean>(readFocusMode);

  useEffect(() => {
    const sync = () => setFocusMode(readFocusMode());
    window.addEventListener(FOCUS_MODE_EVENT, sync);
    return () => window.removeEventListener(FOCUS_MODE_EVENT, sync);
  }, []);

  return [focusMode, setFocusModeEnabled];
}
