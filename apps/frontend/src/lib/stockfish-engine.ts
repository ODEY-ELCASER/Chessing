import { Chess } from 'chess.js';
import { evaluateFenPawns } from './bot-ai.ts';
import { detectChessOpening } from './openings.ts';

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

  private handleLine(rawLine: string): void {
    const line = rawLine.trim();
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

export type MoveClassification =
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface AnalyzedMoveResult {
  ply: number;
  evalBeforeCp: number;
  evalAfterCp: number;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  classification: MoveClassification;
  accuracy: number;
}

export interface FullGameAnalysis {
  moves: Record<number, AnalyzedMoveResult>;
  whiteAccuracy: number;
  blackAccuracy: number;
  usedEngine: boolean;
  summary: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
}

interface RawPosEval {
  cpFromWhite: number;
  bestMoveUci: string | null;
}

function emptyCounts(): Record<MoveClassification, number> {
  return {
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

function cpToWinProbability(cpFromWhite: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cpFromWhite));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function classifyMove(
  playedUci: string,
  bestMoveUci: string | null,
  evalBeforeCp: number,
  evalAfterCp: number,
  moverIsWhite: boolean,
): { classification: MoveClassification; accuracy: number } {
  const winBeforeRaw = cpToWinProbability(evalBeforeCp);
  const winAfterRaw = cpToWinProbability(evalAfterCp);

  const winBefore = moverIsWhite ? winBeforeRaw : 100 - winBeforeRaw;
  const winAfter = moverIsWhite ? winAfterRaw : 100 - winAfterRaw;
  const winLoss = Math.max(0, winBefore - winAfter);

  const accuracy = Math.max(
    0,
    Math.min(100, Math.round((103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669) * 10) / 10),
  );

  const isExactBest =
    bestMoveUci !== null &&
    playedUci.slice(0, 4).toLowerCase() === bestMoveUci.slice(0, 4).toLowerCase() &&
    (playedUci.length <= 4 ||
      bestMoveUci.length <= 4 ||
      playedUci[4]?.toLowerCase() === bestMoveUci[4]?.toLowerCase());

  let classification: MoveClassification;
  if (isExactBest || winLoss <= 0.3) classification = 'best';
  else if (winLoss <= 2.0) classification = 'excellent';
  else if (winLoss <= 5.0) classification = 'good';
  else if (winLoss <= 11.0) classification = 'inaccuracy';
  else if (winLoss <= 22.0) classification = 'mistake';
  else classification = 'blunder';

  return { classification, accuracy };
}

function evaluateTerminalSync(fen: string): RawPosEval | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      const whiteWon = chess.turn() === 'b';
      return { cpFromWhite: whiteWon ? 2000 : -2000, bestMoveUci: null };
    }
    if (chess.isDraw()) {
      return { cpFromWhite: 0, bestMoveUci: null };
    }
  } catch {
    return { cpFromWhite: 0, bestMoveUci: null };
  }
  return null;
}

/**
 * Runs sequential Stockfish 18 WASM evaluation over every ply of a game to compute
 * per-move classifications (Best / Excellent / Good / Inaccuracy / Mistake / Blunder)
 * and White / Black overall accuracy percentages.
 */
export async function runFullGameAnalysis(
  initialFen: string,
  moves: Array<{ ply: number; uci: string; fenAfter: string }>,
  onProgress: (state: { done: number; total: number; analysis: FullGameAnalysis }) => void,
  signal?: AbortSignal,
  movetimeMs = 150,
): Promise<FullGameAnalysis> {
  const fens = [initialFen, ...moves.map((m) => m.fenAfter)];
  const total = fens.length;

  const isStandardStart = initialFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
  const bookPlyCount = isStandardStart
    ? (detectChessOpening(moves, 'en')?.bookPlyCount ?? 0)
    : 0;

  let worker: Worker | null = null;
  let usedEngine = false;
  const evals: RawPosEval[] = [];

  const buildAnalysisSnapshot = (): FullGameAnalysis => {
    const analyzedMoves: Record<number, AnalyzedMoveResult> = {};
    const summary = { w: emptyCounts(), b: emptyCounts() };
    let wSum = 0;
    let wCount = 0;
    let bSum = 0;
    let bCount = 0;

    for (let i = 0; i < moves.length; i++) {
      const prev = evals[i];
      const next = evals[i + 1];
      if (!prev || !next) break;
      const move = moves[i]!;
      const moverIsWhite = move.ply % 2 === 1;
      const isBook = move.ply <= bookPlyCount;
      const { classification, accuracy } = isBook
        ? { classification: 'book' as const, accuracy: 100 }
        : classifyMove(
            move.uci,
            prev.bestMoveUci,
            prev.cpFromWhite,
            next.cpFromWhite,
            moverIsWhite,
          );
      const bestMoveSan =
        prev.bestMoveUci && prev.bestMoveUci !== '(none)'
          ? uciToSanLine(fens[i]!, [prev.bestMoveUci], 1)[0] ?? null
          : null;

      analyzedMoves[move.ply] = {
        ply: move.ply,
        evalBeforeCp: prev.cpFromWhite,
        evalAfterCp: next.cpFromWhite,
        bestMoveUci: prev.bestMoveUci,
        bestMoveSan,
        classification,
        accuracy,
      };

      if (moverIsWhite) {
        summary.w[classification]++;
        wSum += accuracy;
        wCount++;
      } else {
        summary.b[classification]++;
        bSum += accuracy;
        bCount++;
      }
    }

    return {
      moves: analyzedMoves,
      whiteAccuracy: wCount > 0 ? Math.round((wSum / wCount) * 10) / 10 : 100,
      blackAccuracy: bCount > 0 ? Math.round((bSum / bCount) * 10) / 10 : 100,
      usedEngine,
      summary,
    };
  };

  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker('/stockfish/stockfish-18-lite-single.js');
      await new Promise<void>((resolve, reject) => {
        if (!worker) return reject(new Error('No worker'));
        const timeout = setTimeout(() => reject(new Error('Stockfish init timeout')), 25_000);
        const onMsg = (ev: MessageEvent<string>) => {
          const msg = typeof ev.data === 'string' ? ev.data.trim() : '';
          if (msg === 'uciok') {
            worker?.postMessage('isready');
          } else if (msg === 'readyok') {
            clearTimeout(timeout);
            worker?.removeEventListener('message', onMsg);
            resolve();
          }
        };
        worker.addEventListener('message', onMsg);
        worker.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('Worker failed'));
        };
        worker.postMessage('uci');
      });
      worker.postMessage('ucinewgame');
      usedEngine = true;
    } catch {
      worker?.terminate();
      worker = null;
      usedEngine = false;
    }
  }

  try {
    for (let i = 0; i < fens.length; i++) {
      if (signal?.aborted) break;
      const fen = fens[i]!;
      const terminal = evaluateTerminalSync(fen);

      if (terminal) {
        evals.push(terminal);
      } else if (worker) {
        const res = await new Promise<RawPosEval>((resolve) => {
          let latestCp = 0;
          const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
          const sign = turn === 'w' ? 1 : -1;

          const finish = (bestMoveUci: string | null) => {
            clearTimeout(timer);
            worker?.removeEventListener('message', onLine);
            resolve({ cpFromWhite: latestCp, bestMoveUci });
          };

          const timer = setTimeout(() => finish(null), movetimeMs + 2500);

          const onLine = (ev: MessageEvent<string>) => {
            const line = typeof ev.data === 'string' ? ev.data.trim() : '';
            if (!line) return;
            if (line.startsWith('info ') && line.includes(' score ')) {
              const depthMatch = /\bdepth\s+(\d+)/.exec(line);
              const depth = depthMatch ? Number(depthMatch[1]) : 1;
              if ((line.includes(' upperbound') || line.includes(' lowerbound')) && depth > 2) {
                return;
              }
              const cpMatch = /\bscore\s+cp\s+(-?\d+)/.exec(line);
              const mateMatch = /\bscore\s+mate\s+(-?\d+)/.exec(line);
              if (mateMatch) {
                const matePlies = Number(mateMatch[1]);
                const mateFromWhite = matePlies * sign;
                const scoreMag = Math.max(1400, 2000 - Math.abs(matePlies) * 20);
                latestCp = mateFromWhite >= 0 ? scoreMag : -scoreMag;
              } else if (cpMatch) {
                latestCp = Number(cpMatch[1]) * sign;
              }
            } else if (line.startsWith('bestmove')) {
              const best = line.split(/\s+/)[1] ?? null;
              finish(best && best !== '(none)' ? best : null);
            }
          };

          worker?.addEventListener('message', onLine);
          worker?.postMessage(`position fen ${fen}`);
          worker?.postMessage(`go movetime ${movetimeMs}`);
        });
        evals.push(res);
      } else {
        const heur = evaluateFenPawns(fen);
        const cp = Math.round(((heur.whitePct - 50) / 50) * 600);
        evals.push({ cpFromWhite: cp, bestMoveUci: null });
      }

      if (!signal?.aborted) {
        onProgress({
          done: i + 1,
          total,
          analysis: buildAnalysisSnapshot(),
        });
      }
    }
  } finally {
    if (worker) {
      try {
        worker.postMessage('quit');
        worker.terminate();
      } catch {
        // Ignore terminate errors
      }
    }
  }

  return buildAnalysisSnapshot();
}
