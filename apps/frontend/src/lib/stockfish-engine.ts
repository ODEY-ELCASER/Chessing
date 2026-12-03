import { Chess } from 'chess.js';
import { evaluateFenPawns } from './bot-ai.ts';

export interface StockfishEvaluation {
  /** Evaluation percentage for White (0..100) for the eval bar width */
  whitePct: number;
  /** Formatted score label from White's perspective, e.g. "+1.4", "-0.3", "+M3" */
  label: string;
  /** Current search depth reached */
  depth: number;
  /** Best move in SAN if available, e.g. "Nf3" */
  bestMoveSan: string | null;
  /** Best continuation line in SAN (up to 4 plies) */
  pvSan: string[];
  /** Whether Stockfish 18 WASM produced this result (vs heuristic fallback) */
  engineReady: boolean;
  /** Whether search is still refining */
  searching: boolean;
}

function uciToSanLine(fen: string, uciMoves: string[], maxPlies = 4): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (const uci of uciMoves.slice(0, maxPlies)) {
      if (uci.length < 4) break;
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as 'q' | 'r' | 'b' | 'n' | undefined,
      });
      if (!move) break;
      result.push(move.san);
    }
  } catch {
    return result;
  }
  return result;
}

function cpToWhitePct(cpFromWhite: number): number {
  const pawns = cpFromWhite / 100;
  // Smooth S-curve like Lichess/Chess.com eval bars
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.42 * pawns)) - 1);
  return Math.max(4, Math.min(96, Math.round(pct)));
}

function formatWhiteScore(cpFromWhite: number | null, mateFromWhite: number | null): {
  whitePct: number;
  label: string;
} {
  if (mateFromWhite !== null) {
    if (mateFromWhite === 0) {
      return { whitePct: 50, label: 'Mat' };
    }
    const isWhiteWinning = mateFromWhite > 0;
    return {
      whitePct: isWhiteWinning ? 100 : 0,
      label: `${isWhiteWinning ? '+' : '-'}M${Math.abs(mateFromWhite)}`,
    };
  }
  const cp = cpFromWhite ?? 0;
  const pawns = cp / 100;
  const sign = pawns > 0.05 ? '+' : pawns < -0.05 ? '' : '';
  return {
    whitePct: cpToWhitePct(cp),
    label: `${sign}${pawns.toFixed(1)}`,
  };
}

/**
 * Browser Web Worker wrapper around single-threaded Stockfish 18 Lite WASM.
 * Uses UCI commands and queues overlapping FEN requests cleanly.
 */
export class StockfishAnalyzer {
  private worker: Worker | null = null;
  private isReady = false;
  private isSearching = false;
  private ignoreUntilBestMove = false;
  private activeFen: string | null = null;
  private pendingFen: string | null = null;
  private activeDepth = 14;
  private pendingDepth = 14;
  private onUpdate: ((evalState: StockfishEvaluation) => void) | null = null;

  constructor() {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker('/stockfish/stockfish-18-lite-single.js');
      this.worker.onmessage = (ev: MessageEvent<string>) => {
        if (typeof ev.data === 'string') {
          this.handleLine(ev.data);
        }
      };
      this.worker.onerror = () => {
        this.dispose();
      };
      this.worker.postMessage('uci');
      this.worker.postMessage('isready');
    } catch {
      this.worker = null;
    }
  }

  public analyze(
    fen: string,
    onUpdate: (evalState: StockfishEvaluation) => void,
    depth = 14,
  ): void {
    this.onUpdate = onUpdate;

    // Handle terminal positions synchronously without spinning the engine
    try {
      const chess = new Chess(fen);
      if (chess.isCheckmate()) {
        const whiteWon = chess.turn() === 'b';
        onUpdate({
          whitePct: whiteWon ? 100 : 0,
          label: whiteWon ? '1-0 Mat' : '0-1 Mat',
          depth: 0,
          bestMoveSan: null,
          pvSan: [],
          engineReady: true,
          searching: false,
        });
        return;
      }
      if (chess.isDraw()) {
        onUpdate({
          whitePct: 50,
          label: '0.0',
          depth: 0,
          bestMoveSan: null,
          pvSan: [],
          engineReady: true,
          searching: false,
        });
        return;
      }
    } catch {
      // Fall through
    }

    const fallback = evaluateFenPawns(fen);
    onUpdate({
      whitePct: fallback.whitePct,
      label: fallback.label,
      depth: 0,
      bestMoveSan: null,
      pvSan: [],
      engineReady: Boolean(this.worker),
      searching: Boolean(this.worker),
    });

    if (!this.worker) return;

    this.pendingFen = fen;
    this.pendingDepth = depth;

    if (!this.isReady) {
      return;
    }

    if (this.isSearching) {
      this.ignoreUntilBestMove = true;
      this.worker.postMessage('stop');
    } else {
      this.startPendingSearch();
    }
  }

  public dispose(): void {
    if (this.worker) {
      try {
        this.worker.postMessage('quit');
        this.worker.terminate();
      } catch {
        // Ignore terminate errors
      }
      this.worker = null;
    }
    this.isReady = false;
    this.isSearching = false;
    this.onUpdate = null;
  }

  private startPendingSearch(): void {
    if (!this.worker || !this.isReady || !this.pendingFen) return;
    const fen = this.pendingFen;
    const depth = this.pendingDepth;
    this.pendingFen = null;
    this.activeFen = fen;
    this.activeDepth = depth;
    this.lastEval = null;
    this.ignoreUntilBestMove = false;
    this.isSearching = true;

    this.worker.postMessage(`position fen ${fen}`);
    this.worker.postMessage(`go depth ${this.activeDepth}`);
  }

  private handleLine(line: string): void {
    if (line === 'readyok') {
      this.isReady = true;
      if (!this.isSearching && this.pendingFen) {
        this.startPendingSearch();
      }
      return;
    }

    if (line.startsWith('bestmove')) {
      const wasIgnored = this.ignoreUntilBestMove;
      this.isSearching = false;
      this.ignoreUntilBestMove = false;

      if (!wasIgnored && this.activeFen && this.onUpdate) {
        const bestUci = line.split(/\s+/)[1];
        const bestSan =
          bestUci && bestUci !== '(none)' ? uciToSanLine(this.activeFen, [bestUci], 1)[0] ?? null : null;
        this.emitFinal(bestSan);
      }

      if (this.pendingFen) {
        this.startPendingSearch();
      }
      return;
    }

    if (this.ignoreUntilBestMove || !this.activeFen || !this.onUpdate) return;

    if (line.startsWith('info ') && line.includes(' score ')) {
      const depthMatch = /\bdepth\s+(\d+)/.exec(line);
      const cpMatch = /\bscore\s+cp\s+(-?\d+)/.exec(line);
      const mateMatch = /\bscore\s+mate\s+(-?\d+)/.exec(line);
      const pvMatch = /\bpv\s+(.+)$/.exec(line);
      if (!depthMatch || (!cpMatch && !mateMatch)) return;

      const depth = Number(depthMatch[1]);
      // Ignore noisy upperbound/lowerbound shallow updates unless needed
      if ((line.includes(' upperbound') || line.includes(' lowerbound')) && depth > 2) {
        return;
      }

      const turn = this.activeFen.split(' ')[1] === 'b' ? 'b' : 'w';
      const sign = turn === 'w' ? 1 : -1;

      const cpFromWhite = cpMatch ? Number(cpMatch[1]) * sign : null;
      const mateFromWhite = mateMatch ? Number(mateMatch[1]) * sign : null;
      const { whitePct, label } = formatWhiteScore(cpFromWhite, mateFromWhite);

      const uciMoves = pvMatch ? pvMatch[1]!.trim().split(/\s+/) : [];
      const pvSan = uciToSanLine(this.activeFen, uciMoves, 4);

      this.lastEval = {
        whitePct,
        label,
        depth,
        bestMoveSan: pvSan[0] ?? null,
        pvSan,
        engineReady: true,
        searching: true,
      };
      this.onUpdate(this.lastEval);
    }
  }

  private lastEval: StockfishEvaluation | null = null;

  private emitFinal(bestMoveSan: string | null): void {
    if (!this.onUpdate) return;
    if (this.lastEval) {
      this.onUpdate({
        ...this.lastEval,
        bestMoveSan: bestMoveSan ?? this.lastEval.bestMoveSan,
        searching: false,
      });
    } else if (this.activeFen) {
      const fallback = evaluateFenPawns(this.activeFen);
      this.onUpdate({
        whitePct: fallback.whitePct,
        label: fallback.label,
        depth: 0,
        bestMoveSan,
        pvSan: bestMoveSan ? [bestMoveSan] : [],
        engineReady: true,
        searching: false,
      });
    }
  }
}
