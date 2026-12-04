import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import type { GameReviewDTO } from '@chessing/shared';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Cpu,
  Download,
  Microscope,
} from 'lucide-react';
import { fetchGameReview } from '../lib/api.ts';
import { evaluateFenPawns } from '../lib/bot-ai.ts';
import { useI18n } from '../lib/i18n.tsx';
import { StockfishAnalyzer, type StockfishEvaluation } from '../lib/stockfish-engine.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';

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
  const { t } = useI18n();
  const [review, setReview] = useState<GameReviewDTO | null>(initialReview ?? null);
  const [loading, setLoading] = useState(!initialReview && Boolean(gameId));
  const [error, setError] = useState<string | null>(null);
  const [plyIndex, setPlyIndex] = useState(initialReview?.moves.length ?? 0);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const analyzerRef = useRef<StockfishAnalyzer | null>(null);
  const [sfEval, setSfEval] = useState<StockfishEvaluation | null>(null);

  useEffect(() => {
    const analyzer = new StockfishAnalyzer();
    analyzerRef.current = analyzer;
    return () => {
      analyzer.dispose();
      analyzerRef.current = null;
    };
  }, []);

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
    if (!currentFen || !analyzerRef.current) return;
    analyzerRef.current.analyze(currentFen, setSfEval, 14);
  }, [currentFen]);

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

        <ChessBoardInteractive
          fen={resolvedFen}
          playerColor="w"
          interactive={false}
          lastMove={lastMove}
          onMove={() => {}}
        />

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
              aria-label="Başa Dön"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.max(0, p - 1))}
              disabled={plyIndex === 0}
              className={`rounded-lg border ${theme.borderClass} ${theme.elevatedClass} p-2 text-zinc-200 disabled:opacity-40`}
              aria-label="Önceki Hamle"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.min(totalMoves, p + 1))}
              disabled={plyIndex === totalMoves}
              className="rounded-lg bg-[#4ADE80] p-2 text-[#05140A] disabled:opacity-40"
              aria-label="Sonraki Hamle"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex(totalMoves)}
              disabled={plyIndex === totalMoves}
              className={`rounded-lg border ${theme.borderClass} ${theme.elevatedClass} p-2 text-zinc-200 disabled:opacity-40`}
              aria-label="Sona Git"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Right Sidebar: Match Summary + Clickable Moves + PGN Export */}
      <aside className="flex flex-col gap-4">
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="text-xs font-bold uppercase tracking-wider text-[#4ADE80]">
            {review.game.termination ?? review.game.status} • {review.game.result ?? '*'}
          </div>
          <div className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="font-bold text-white">♔ {review.game.white.username}</span>
              <span className="font-mono-tabular text-xs text-zinc-400">
                {review.game.white.ratingBefore ?? 1200}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-bold text-zinc-300">♚ {review.game.black.username}</span>
              <span className="font-mono-tabular text-xs text-zinc-400">
                {review.game.black.ratingBefore ?? 1200}
              </span>
            </div>
          </div>

          {activeMove && (
            <div className="mt-3 rounded-xl bg-zinc-900/70 px-3 py-2 text-xs text-zinc-300">
              {t('selectedMoveLabel')} <strong dir="ltr" className="text-white">{activeMove.san}</strong> •{' '}
              {t('durationLabel')}{' '}
              <span className="font-mono-tabular text-[#4ADE80]">
                {(activeMove.timeSpentMs / 1000).toFixed(1)} {t('secShort')}
              </span>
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
                        className={`font-mono-tabular rounded px-2 py-0.5 text-left font-semibold ${
                          plyIndex === wMove.ply
                            ? 'bg-[#4ADE80] text-[#05140A]'
                            : 'text-white hover:text-[#4ADE80]'
                        }`}
                      >
                        {wMove.san}
                      </button>
                    )}
                    {bMove ? (
                      <button
                        type="button"
                        onClick={() => setPlyIndex(bMove.ply)}
                        className={`font-mono-tabular rounded px-2 py-0.5 text-left font-semibold ${
                          plyIndex === bMove.ply
                            ? 'bg-[#4ADE80] text-[#05140A]'
                            : 'text-zinc-300 hover:text-[#4ADE80]'
                        }`}
                      >
                        {bMove.san}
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
