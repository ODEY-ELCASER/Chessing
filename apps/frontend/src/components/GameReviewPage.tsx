import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import type { GameReviewDTO } from '@chessing/shared';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Cpu,
  Download,
  Microscope,
  Sparkles,
} from 'lucide-react';
import { fetchGameReview } from '../lib/api.ts';
import { evaluateFenPawns } from '../lib/bot-ai.ts';
import { useI18n, type TranslationKey } from '../lib/i18n.tsx';
import { detectChessOpening } from '../lib/openings.ts';
import {
  runFullGameAnalysis,
  StockfishAnalyzer,
  type FullGameAnalysis,
  type MoveClassification,
  type StockfishEvaluation,
} from '../lib/stockfish-engine.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';

const CLASSIFICATION_META: Record<
  MoveClassification,
  { badge: string; labelKey: TranslationKey; pillClass: string; textClass: string }
> = {
  best: {
    badge: '★',
    labelKey: 'clsBest',
    pillClass: 'bg-[#4ADE80]/20 text-[#4ADE80] border-[#4ADE80]/40',
    textClass: 'text-[#4ADE80]',
  },
  excellent: {
    badge: '!',
    labelKey: 'clsExcellent',
    pillClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    textClass: 'text-sky-300',
  },
  good: {
    badge: '✓',
    labelKey: 'clsGood',
    pillClass: 'bg-zinc-700/40 text-zinc-200 border-zinc-600/50',
    textClass: 'text-zinc-300',
  },
  inaccuracy: {
    badge: '?!',
    labelKey: 'clsInaccuracy',
    pillClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    textClass: 'text-amber-300',
  },
  mistake: {
    badge: '?',
    labelKey: 'clsMistake',
    pillClass: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    textClass: 'text-orange-300',
  },
  blunder: {
    badge: '??',
    labelKey: 'clsBlunder',
    pillClass: 'bg-red-500/20 text-red-400 border-red-500/40',
    textClass: 'text-red-400',
  },
};

interface GameReviewPageProps {
  gameId?: string;
  initialReview?: GameReviewDTO;
  theme: ThemePalette;
  onExit: () => void;
}

export function GameReviewPage({
  gameId,
  initialReview,
  theme,
  onExit,
}: GameReviewPageProps) {
  const { lang, t } = useI18n();
  const [review, setReview] = useState<GameReviewDTO | null>(initialReview ?? null);
  const [loading, setLoading] = useState(!initialReview && Boolean(gameId));
  const [error, setError] = useState<string | null>(null);
  const [plyIndex, setPlyIndex] = useState(initialReview?.moves.length ?? 0);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const analyzerRef = useRef<StockfishAnalyzer | null>(null);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);
  const [fullAnalysis, setFullAnalysis] = useState<FullGameAnalysis | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState<{
    running: boolean;
    done: number;
    total: number;
  }>({ running: false, done: 0, total: 0 });
  const analysisAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const analyzer = new StockfishAnalyzer();
    analyzerRef.current = analyzer;
    return () => {
      analyzer.dispose();
      analyzerRef.current = null;
    };
  }, []);

  function startFullAnalysis(targetReview: GameReviewDTO) {
    if (targetReview.moves.length === 0) return;
    analysisAbortRef.current?.abort();
    const ac = new AbortController();
    analysisAbortRef.current = ac;
    setAnalysisProgress({ running: true, done: 0, total: targetReview.moves.length + 1 });

    void runFullGameAnalysis(
      targetReview.initialFen,
      targetReview.moves,
      ({ done, total, analysis }) => {
        if (ac.signal.aborted) return;
        setFullAnalysis(analysis);
        setAnalysisProgress({ running: done < total, done, total });
      },
      ac.signal,
    ).finally(() => {
      if (!ac.signal.aborted) {
        setAnalysisProgress((prev) => ({ ...prev, running: false }));
      }
    });
  }

  useEffect(() => {
    if (!review || review.moves.length === 0) return;
    startFullAnalysis(review);
    return () => {
      analysisAbortRef.current?.abort();
    };
  }, [review?.game.gameId, review?.moves.length]);

  useEffect(() => {
    if (initialReview || !gameId) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchGameReview(gameId)
      .then((data) => {
        if (active) {
          setReview(data);
          setPlyIndex(data.moves.length);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : t('reviewLoadError'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameId, initialReview]);

  const totalMoves = review?.moves.length ?? 0;

  const activeMove = review && plyIndex > 0 ? review.moves[plyIndex - 1] : undefined;
  const currentFen = review ? (activeMove?.fenAfter ?? review.initialFen) : null;

  useEffect(() => {
    if (!currentFen || !analyzerRef.current || analysisProgress.running) return;
    analyzerRef.current.analyze(currentFen, setSfEval, 14);
  }, [currentFen, analysisProgress.running]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPlyIndex((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPlyIndex((p) => Math.min(totalMoves, p + 1));
      else if (e.key === 'Home') setPlyIndex(0);
      else if (e.key === 'End') setPlyIndex(totalMoves);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [totalMoves]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12 text-center text-sm text-zinc-400">
        {t('reviewLoading')}
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12 text-center">
        <p className="text-sm text-red-400">{error ?? t('reviewNotFound')}</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#4ADE80] px-5 py-2 text-xs font-bold text-[#05140A]"
        >
          {t('goBack')}
        </button>
      </div>
    );
  }

  const resolvedFen = currentFen ?? review.initialFen;
  const lastMove = activeMove
    ? {
        from: activeMove.uci.slice(0, 2) as Square,
        to: activeMove.uci.slice(2, 4) as Square,
      }
    : null;
  const fallbackEval = evaluateFenPawns(resolvedFen);
  const whitePct = sfEval?.whitePct ?? fallbackEval.whitePct;
  const evalLabel = sfEval?.label ?? fallbackEval.label;

  function handleCopyPgn() {
    if (!review?.pgn) return;
    void navigator.clipboard.writeText(review.pgn);
    setCopiedPgn(true);
    setTimeout(() => setCopiedPgn(false), 1500);
  }

  function handleDownloadPgn() {
    if (!review?.pgn) return;
    const blob = new Blob([review.pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chessing-${review.game.gameId}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[1.35fr_0.65fr]">
      {/* Left: 3D/2D Replay Board & Eval Bar */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('goBack')}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4ADE80]/15 px-3 py-1 text-xs font-bold text-[#4ADE80]">
            <Microscope className="h-3.5 w-3.5" />
            {t('matchReviewBadge', { tc: review.game.timeControl })}
          </span>
        </div>

        {/* Stockfish 18 Evaluation Bar */}
        <div
          className={`space-y-2 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} px-4 py-3`}
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300">
              <Cpu className="h-3.5 w-3.5 text-[#4ADE80]" />
              Stockfish 18
            </span>
            <div dir="ltr" className="h-3.5 flex-1 overflow-hidden rounded-full border border-zinc-700 bg-zinc-950">
              <div
                className="h-full bg-zinc-100 transition-all duration-300"
                style={{ width: `${whitePct}%` }}
              />
            </div>
            <span dir="ltr" className="font-mono-tabular w-16 text-right text-xs font-extrabold text-[#4ADE80]">
              {evalLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span>
              {sfEval?.bestMoveSan ? (
                <>
                  {t('bestMoveLabel')}{' '}
                  <strong dir="ltr" className="font-mono-tabular text-[#4ADE80]">{sfEval.bestMoveSan}</strong>
                  {sfEval.pvSan.length > 1 && (
                    <span dir="ltr" className="font-mono-tabular ml-2 text-zinc-500">
                      ({sfEval.pvSan.join(' ')})
                    </span>
                  )}
                </>
              ) : sfEval?.searching ? (
                t('analyzingPosition')
              ) : (
                t('readyLabel')
              )}
            </span>
            <span className="font-mono-tabular text-zinc-500">
              {sfEval?.depth ? t('depthLabel', { depth: sfEval.depth }) : t('startLabel')}
              {sfEval?.searching ? t('calculatingDot') : ''}
            </span>
          </div>
        </div>

        <div className="flex items-stretch gap-3">
          {/* Vertical Eval Bar (Desktop) */}
          <div
            dir="ltr"
            title={evalLabel}
            className="hidden w-7 shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-700 bg-slate-950 lg:flex"
          >
            <div className="relative flex-1 w-full bg-slate-950">
              <div
                className="absolute right-0 bottom-0 left-0 bg-slate-100 transition-all duration-300"
                style={{ height: `${whitePct}%` }}
              />
            </div>
            <div className="font-mono-tabular border-t border-slate-800 bg-slate-900 py-1 text-center text-[10px] font-extrabold text-[#10b981]">
              {evalLabel}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <ChessBoardInteractive
              fen={resolvedFen}
              playerColor="w"
              interactive={false}
              lastMove={lastMove}
              onMove={() => {}}
            />
          </div>
        </div>

        {/* Replay Controls */}
        <div
          className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.surfaceClass} px-4 py-2.5`}
        >
          <span className="font-mono-tabular text-xs text-zinc-400">
            {t('moveCounter', { ply: plyIndex, total: totalMoves })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlyIndex(0)}
              disabled={plyIndex === 0}
              className={`rounded-lg border ${theme.borderClass} ${theme.elevatedClass} p-2 text-zinc-200 disabled:opacity-40`}
              aria-label={t('reviewFirstMove')}
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.max(0, p - 1))}
              disabled={plyIndex === 0}
              className={`rounded-lg border ${theme.borderClass} ${theme.elevatedClass} p-2 text-zinc-200 disabled:opacity-40`}
              aria-label={t('reviewPrevMove')}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.min(totalMoves, p + 1))}
              disabled={plyIndex === totalMoves}
              className="rounded-lg bg-[#4ADE80] p-2 text-[#05140A] disabled:opacity-40"
              aria-label={t('reviewNextMove')}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex(totalMoves)}
              disabled={plyIndex === totalMoves}
              className={`rounded-lg border ${theme.borderClass} ${theme.elevatedClass} p-2 text-zinc-200 disabled:opacity-40`}
              aria-label={t('reviewLastMove')}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Right Sidebar: Match Summary + Clickable Moves + PGN Export */}
      <aside className="flex flex-col gap-4">
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#4ADE80]">
              {review.game.termination ?? review.game.status} • {review.game.result ?? '*'}
            </div>
            {review.moves.length > 0 && (
              <button
                type="button"
                disabled={analysisProgress.running}
                onClick={() => startFullAnalysis(review)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#4ADE80]/40 bg-[#1B3B28]/40 px-2.5 py-1 text-[11px] font-bold text-[#4ADE80] hover:bg-[#1B3B28]/70 disabled:opacity-60"
              >
                <Sparkles className="h-3 w-3" />
                {analysisProgress.running
                  ? t('analyzingProgress', {
                      done: analysisProgress.done,
                      total: analysisProgress.total,
                    })
                  : t('fullAnalysisBtn')}
              </button>
            )}
          </div>

          {(() => {
            const opening = detectChessOpening(review.moves, lang);
            if (!opening) return null;
            return (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-200">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                <span className="text-zinc-400">{t('openingLabel')}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-[#4ADE80]">
                  {opening.eco}
                </span>
                <span className="font-medium">{opening.name}</span>
              </div>
            );
          })()}

          <div className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">♔ {review.game.white.username}</span>
              <div className="flex items-center gap-2">
                {fullAnalysis?.usedEngine && (
                  <span
                    dir="ltr"
                    className="font-mono-tabular rounded-md bg-zinc-100/10 px-2 py-0.5 text-[11px] font-bold text-[#4ADE80]"
                  >
                    {t('accuracyLabel')}: {fullAnalysis.whiteAccuracy.toFixed(1)}%
                  </span>
                )}
                <span className="font-mono-tabular text-xs text-zinc-400">
                  {review.game.white.ratingBefore ?? 1200}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-zinc-300">♚ {review.game.black.username}</span>
              <div className="flex items-center gap-2">
                {fullAnalysis?.usedEngine && (
                  <span
                    dir="ltr"
                    className="font-mono-tabular rounded-md bg-zinc-100/10 px-2 py-0.5 text-[11px] font-bold text-[#4ADE80]"
                  >
                    {t('accuracyLabel')}: {fullAnalysis.blackAccuracy.toFixed(1)}%
                  </span>
                )}
                <span className="font-mono-tabular text-xs text-zinc-400">
                  {review.game.black.ratingBefore ?? 1200}
                </span>
              </div>
            </div>
          </div>

          {fullAnalysis && !fullAnalysis.usedEngine && !analysisProgress.running && (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
              {t('stockfishOfflineWarning')}
            </div>
          )}

          {fullAnalysis?.usedEngine && (
            <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-slate-800 pt-3 text-[11px]">
              {(['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const).map(
                (cls) => {
                  const meta = CLASSIFICATION_META[cls];
                  const wCount = fullAnalysis.summary.w[cls];
                  const bCount = fullAnalysis.summary.b[cls];
                  return (
                    <div
                      key={cls}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1 ${meta.pillClass}`}
                    >
                      <span className="truncate font-bold">
                        {meta.badge} {t(meta.labelKey)}
                      </span>
                      <span dir="ltr" className="font-mono-tabular ml-1 font-extrabold">
                        {wCount}/{bCount}
                      </span>
                    </div>
                  );
                },
              )}
            </div>
          )}

          {activeMove && (
            <div className="mt-3 space-y-1.5 rounded-xl bg-zinc-900/70 px-3 py-2 text-xs text-zinc-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t('selectedMoveLabel')}{' '}
                  <strong dir="ltr" className="text-white">
                    {activeMove.san}
                  </strong>{' '}
                  • {t('durationLabel')}{' '}
                  <span className="font-mono-tabular text-[#4ADE80]">
                    {(activeMove.timeSpentMs / 1000).toFixed(1)} {t('secShort')}
                  </span>
                </span>
                {fullAnalysis?.usedEngine && fullAnalysis.moves[activeMove.ply] && (() => {
                  const info = fullAnalysis.moves[activeMove.ply]!;
                  const meta = CLASSIFICATION_META[info.classification];
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.pillClass}`}
                    >
                      <span>{meta.badge}</span>
                      <span>{t(meta.labelKey)}</span>
                    </span>
                  );
                })()}
              </div>
              {fullAnalysis?.moves[activeMove.ply]?.bestMoveSan &&
                fullAnalysis.moves[activeMove.ply]!.classification !== 'best' && (
                  <div className="text-[11px] text-zinc-400">
                    {t('engineSuggestion')}{' '}
                    <strong dir="ltr" className="font-mono-tabular text-[#4ADE80]">
                      {fullAnalysis.moves[activeMove.ply]!.bestMoveSan}
                    </strong>
                  </div>
                )}
            </div>
          )}
        </div>

        <div
          className={`flex-1 rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}
        >
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            {t('clickableMoveList')}
          </div>
          <div dir="ltr" className="max-h-72 space-y-1 overflow-y-auto text-xs">
            {totalMoves === 0 ? (
              <p className="text-zinc-500">{t('noRecordedMoves')}</p>
            ) : (
              Array.from({ length: Math.ceil(totalMoves / 2) }).map((_, rowIdx) => {
                const wMove = review.moves[rowIdx * 2];
                const bMove = review.moves[rowIdx * 2 + 1];
                const wCls =
                  wMove && fullAnalysis?.usedEngine
                    ? fullAnalysis.moves[wMove.ply]?.classification
                    : undefined;
                const bCls =
                  bMove && fullAnalysis?.usedEngine
                    ? fullAnalysis.moves[bMove.ply]?.classification
                    : undefined;
                return (
                  <div
                    key={rowIdx}
                    className={`grid grid-cols-[34px_1fr_1fr] items-center rounded px-2 py-1 ${
                      rowIdx % 2 === 0 ? theme.elevatedClass : ''
                    }`}
                  >
                    <span className="font-mono-tabular text-zinc-500">{rowIdx + 1}.</span>
                    {wMove && (
                      <button
                        type="button"
                        onClick={() => setPlyIndex(wMove.ply)}
                        className={`font-mono-tabular flex items-center justify-between rounded px-2 py-0.5 text-left font-semibold ${
                          plyIndex === wMove.ply
                            ? 'bg-[#4ADE80] text-[#05140A]'
                            : 'text-white hover:text-[#4ADE80]'
                        }`}
                      >
                        <span>{wMove.san}</span>
                        {wCls && (
                          <span
                            className={`text-[10px] font-extrabold ${
                              plyIndex === wMove.ply
                                ? 'text-[#05140A]'
                                : CLASSIFICATION_META[wCls].textClass
                            }`}
                          >
                            {CLASSIFICATION_META[wCls].badge}
                          </span>
                        )}
                      </button>
                    )}
                    {bMove ? (
                      <button
                        type="button"
                        onClick={() => setPlyIndex(bMove.ply)}
                        className={`font-mono-tabular flex items-center justify-between rounded px-2 py-0.5 text-left font-semibold ${
                          plyIndex === bMove.ply
                            ? 'bg-[#4ADE80] text-[#05140A]'
                            : 'text-zinc-300 hover:text-[#4ADE80]'
                        }`}
                      >
                        <span>{bMove.san}</span>
                        {bCls && (
                          <span
                            className={`text-[10px] font-extrabold ${
                              plyIndex === bMove.ply
                                ? 'text-[#05140A]'
                                : CLASSIFICATION_META[bCls].textClass
                            }`}
                          >
                            {CLASSIFICATION_META[bCls].badge}
                          </span>
                        )}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}>
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
            {t('pgnExport')}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyPgn}
              disabled={!review.pgn}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] disabled:opacity-40"
            >
              {copiedPgn ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedPgn ? t('copied') : t('copyPgn')}
            </button>
            <button
              type="button"
              onClick={handleDownloadPgn}
              disabled={!review.pgn}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} py-2.5 text-xs font-bold text-white hover:border-[#4ADE80] disabled:opacity-40`}
            >
              <Download className="h-3.5 w-3.5 text-[#4ADE80]" />
              {t('downloadPgn')}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
