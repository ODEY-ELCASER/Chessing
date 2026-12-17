import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { GameReviewDTO, GameReviewMoveDTO, PromotionPiece } from '@chessing/shared';
import { ArrowLeft, Bot, Lock, Microscope, Play, RotateCcw, Shuffle, Trophy } from 'lucide-react';
import { useBoardStyles } from '../lib/board-styles.ts';
import { pickBotMove, type BotDifficulty } from '../lib/bot-ai.ts';
import { computeMaterialAndCaptures } from '../lib/chess-material.ts';
import { useI18n } from '../lib/i18n.tsx';
import { playChessSound, playSoundForSan } from '../lib/sound.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';
import { MatchResultModal } from './MatchResultModal.tsx';

interface PracticePageProps {
  username: string;
  theme: ThemePalette;
  onExit: () => void;
  onReviewPractice: (review: GameReviewDTO) => void;
}

type SideChoice = 'w' | 'b' | 'random';

export function PracticePage({
  username,
  theme,
  onExit,
  onReviewPractice,
}: PracticePageProps) {
  const { t } = useI18n();
  const { pieceSet } = useBoardStyles();
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [matchStarted, setMatchStarted] = useState(false);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moves, setMoves] = useState<GameReviewMoveDTO[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const lastMoveAtRef = useRef(Date.now());
  const fenRef = useRef(fen);
  fenRef.current = fen;
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  const botColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
  const chess = useMemo(() => new Chess(fen), [fen]);
  const gameOver = chess.isGameOver();

  const statusText = chess.isCheckmate()
    ? chess.turn() === playerColor
      ? t('aiMateLost')
      : t('aiMateWon')
    : chess.isDraw()
      ? t('drawText')
      : thinking
        ? t('aiThinking')
        : chess.turn() === playerColor
          ? playerColor === 'w'
            ? t('yourTurnWhite')
            : `${t('yourTurnWhite').replace(/\(.*\)/, '').trim()} (${t('blackSideLabel')})`
          : t('aiTurnBlack');

  // Keep a reusable Web Worker for PvE minimax so the main UI thread never freezes.
  useEffect(() => {
    try {
      const worker = new Worker(new URL('../lib/bot-worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      return undefined;
    }
  }, []);

  const applyBotMove = useCallback(
    (sourceFen: string, botMove: { from: Square; to: Square; promotion?: string } | null) => {
      if (botMove) {
        const next = new Chess(sourceFen);
        const applied = next.move(botMove);
        const now = Date.now();
        const spent = Math.max(50, now - lastMoveAtRef.current);
        lastMoveAtRef.current = now;

        setFen(next.fen());
        setMoves((prev) => {
          const ply = prev.length + 1;
          return [
            ...prev,
            {
              ply,
              moveNumber: Math.ceil(ply / 2),
              san: applied.san,
              uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
              fenAfter: next.fen(),
              timeSpentMs: spent,
              whiteRemainingMs: 0,
              blackRemainingMs: 0,
            },
          ];
        });
        setLastMove({ from: applied.from, to: applied.to });
        if (next.isGameOver()) {
          playChessSound(next.isCheckmate() ? 'checkmate' : 'draw');
          setShowResultModal(true);
        } else {
          playSoundForSan(applied.san);
        }
      }
      setThinking(false);
    },
    [],
  );

  useEffect(() => {
    if (!matchStarted) return;
    const cur = new Chess(fen);
    if (cur.isGameOver() || cur.turn() !== botColor) return;

    setThinking(true);
    const requestId = ++reqIdRef.current;
    let cancelled = false;
    const worker = workerRef.current;

    const handleWorkerMessage = (
      event: MessageEvent<{
        id: number;
        move: { from: Square; to: Square; promotion?: PromotionPiece } | null;
      }>,
    ) => {
      if (cancelled || event.data.id !== requestId) return;
      applyBotMove(fen, event.data.move);
    };

    const handleWorkerError = () => {
      if (cancelled || reqIdRef.current !== requestId) return;
      applyBotMove(fen, pickBotMove(fen, difficulty));
    };

    if (worker) {
      worker.addEventListener('message', handleWorkerMessage);
      worker.addEventListener('error', handleWorkerError);
    }

    const timer = setTimeout(() => {
      if (cancelled) return;
      if (worker) {
        worker.postMessage({ id: requestId, fen, difficulty });
      } else {
        applyBotMove(fen, pickBotMove(fen, difficulty));
      }
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (worker) {
        worker.removeEventListener('message', handleWorkerMessage);
        worker.removeEventListener('error', handleWorkerError);
      }
    };
  }, [fen, difficulty, matchStarted, botColor, applyBotMove]);

  const handlePlayerMove = useCallback(
    (move: { from: Square; to: Square; promotion?: PromotionPiece }) => {
      const next = new Chess(fenRef.current);
      if (next.turn() !== playerColor || next.isGameOver()) return;
      try {
        const applied = next.move(move);
        const now = Date.now();
        const spent = Math.max(50, now - lastMoveAtRef.current);
        lastMoveAtRef.current = now;

        setFen(next.fen());
        setMoves((prev) => {
          const ply = prev.length + 1;
          return [
            ...prev,
            {
              ply,
              moveNumber: Math.ceil(ply / 2),
              san: applied.san,
              uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
              fenAfter: next.fen(),
              timeSpentMs: spent,
              whiteRemainingMs: 0,
              blackRemainingMs: 0,
            },
          ];
        });
        setLastMove({ from: applied.from, to: applied.to });
        if (next.isGameOver()) {
          playChessSound(next.isCheckmate() ? 'checkmate' : 'draw');
          setShowResultModal(true);
        } else {
          playSoundForSan(applied.san);
        }
      } catch {
        // Ignore illegal move
      }
    },
    [playerColor],
  );

  function handleStartMatch() {
    const resolvedSide: 'w' | 'b' =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    setPlayerColor(resolvedSide);
    setFen(new Chess().fen());
    setMoves([]);
    setLastMove(null);
    setThinking(false);
    setShowResultModal(false);
    lastMoveAtRef.current = Date.now();
    setMatchStarted(true);
  }

  function handleReset() {
    const resolvedSide: 'w' | 'b' =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    setPlayerColor(resolvedSide);
    setFen(new Chess().fen());
    setMoves([]);
    setLastMove(null);
    setThinking(false);
    setShowResultModal(false);
    lastMoveAtRef.current = Date.now();
  }

  function handleReturnToSetup() {
    handleReset();
    setMatchStarted(false);
  }

  function handleOpenReview() {
    const replay = new Chess();
    for (const m of moves) {
      try {
        replay.move(m.san);
      } catch {
        break;
      }
    }
    const result = replay.isCheckmate()
      ? replay.turn() === 'b'
        ? '1-0'
        : '0-1'
      : replay.isDraw()
        ? '1/2-1/2'
        : null;

    const whiteInfo =
      playerColor === 'w'
        ? { userId: 'local', username, ratingBefore: 1200, ratingDelta: 0 }
        : { userId: 'bot', username: `Chessing AI (${difficulty})`, ratingBefore: 1200, ratingDelta: 0 };
    const blackInfo =
      playerColor === 'b'
        ? { userId: 'local', username, ratingBefore: 1200, ratingDelta: 0 }
        : { userId: 'bot', username: `Chessing AI (${difficulty})`, ratingBefore: 1200, ratingDelta: 0 };

    onReviewPractice({
      game: {
        gameId: 'practice_pve',
        category: 'RAPID',
        timeControl: '10+0',
        isRated: false,
        status: gameOver ? 'FINISHED' : 'ACTIVE',
        result,
        termination: replay.isCheckmate() ? 'CHECKMATE' : replay.isDraw() ? 'STALEMATE' : null,
        white: whiteInfo,
        black: blackInfo,
        moveCount: moves.length,
        startedAt: null,
        endedAt: null,
      },
      initialFen: new Chess().fen(),
      finalFen: fen,
      pgn: replay.pgn(),
      moves,
    });
  }

  const difficultyLabel =
    difficulty === 'easy'
      ? t('diffEasy')
      : difficulty === 'medium'
        ? t('diffMedium')
        : t('diffHard');

  if (!matchStarted) {
    const difficultyOptions: Array<{ id: BotDifficulty; label: string; desc: string }> = [
      { id: 'easy', label: t('diffEasy'), desc: t('aiEasyDesc') },
      { id: 'medium', label: t('diffMedium'), desc: t('aiMediumDesc') },
      { id: 'hard', label: t('diffHard'), desc: t('aiHardDesc') },
    ];

    const sideOptions: Array<{ id: SideChoice; label: string }> = [
      { id: 'w', label: t('whiteSideLabel') },
      { id: 'random', label: t('colorRandom') },
      { id: 'b', label: t('blackSideLabel') },
    ];

    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <button
          type="button"
          onClick={onExit}
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('backToLobby')}
        </button>

        <div className={`rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-7 shadow-xl`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#10b981]/15 text-[#10b981]">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white">{t('aiSetupTitle')}</h1>
              <p className="mt-0.5 text-xs text-slate-400">{t('aiSetupSubtitle')}</p>
            </div>
          </div>

          <div className="mt-6 space-y-2.5" role="radiogroup" aria-label={t('difficultyLabel')}>
            {difficultyOptions.map((opt) => {
              const selected = difficulty === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setDifficulty(opt.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#10b981] bg-[#10b981]/15'
                      : `${theme.borderClass} ${theme.elevatedClass} hover:border-slate-500`
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{opt.desc}</div>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected ? 'border-[#10b981]' : 'border-slate-600'
                    }`}
                  >
                    {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Side Selection: White / Random / Black */}
          <div className="mt-5">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('chooseColorLabel')}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {sideOptions.map((s) => {
                const active = sideChoice === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSideChoice(s.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                      active
                        ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                        : `${theme.borderClass} ${theme.elevatedClass} text-slate-300 hover:border-slate-500`
                    }`}
                  >
                    {s.id === 'random' ? (
                      <Shuffle className="h-3.5 w-3.5" />
                    ) : (
                      <span
                        className={`h-3.5 w-3.5 rounded-full border ${
                          s.id === 'w'
                            ? 'border-slate-400 bg-white'
                            : 'border-slate-500 bg-slate-900'
                        }`}
                      />
                    )}
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartMatch}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#10b981] py-3.5 text-sm font-extrabold text-[#05140A] transition hover:bg-[#34d399]"
          >
            <Play className="h-4 w-4 fill-current" />
            {t('startAiMatchBtn')}
          </button>
        </div>
      </div>
    );
  }

  const { whiteLead, blackLead, capturedByWhite, capturedByBlack } =
    computeMaterialAndCaptures(fen);
  const topCaptured = playerColor === 'w' ? capturedByBlack : capturedByWhite;
  const bottomCaptured = playerColor === 'w' ? capturedByWhite : capturedByBlack;
  const topCapturedColor: 'w' | 'b' = playerColor === 'w' ? 'w' : 'b';
  const bottomCapturedColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';
  const topLead = playerColor === 'w' ? blackLead : whiteLead;
  const bottomLead = playerColor === 'w' ? whiteLead : blackLead;

  const whiteDisplayName = playerColor === 'w' ? username : `Chessing AI (${difficultyLabel})`;
  const blackDisplayName = playerColor === 'b' ? username : `Chessing AI (${difficultyLabel})`;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('backToLobby')}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10b981]/15 px-3 py-1 text-xs font-bold text-[#10b981]">
            <Bot className="h-3.5 w-3.5" />
            {t('aiModeBadge')}
          </span>
        </div>

        {/* Top AI Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-white">Chessing AI ({difficultyLabel})</span>
            {topCaptured.length > 0 && (
              <div className="flex items-center -space-x-1">
                {topCaptured.map((pt, i) => (
                  <ChessPieceSvg
                    key={`${pt}-${i}`}
                    color={topCapturedColor}
                    type={pt}
                    pieceSet={pieceSet}
                    className="h-4 w-4"
                  />
                ))}
              </div>
            )}
            {topLead > 0 && (
              <span className="font-mono-tabular rounded bg-[#10b981]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#10b981]">
                +{topLead}
              </span>
            )}
          </div>
        </div>

        <ChessBoardInteractive
          fen={fen}
          playerColor={playerColor}
          interactive={!gameOver}
          allowPremove={!gameOver}
          lastMove={lastMove}
          onMove={handlePlayerMove}
        />

        {/* Bottom Player Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${theme.borderClass} ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-white">{username}</span>
            {bottomCaptured.length > 0 && (
              <div className="flex items-center -space-x-1">
                {bottomCaptured.map((pt, i) => (
                  <ChessPieceSvg
                    key={`${pt}-${i}`}
                    color={bottomCapturedColor}
                    type={pt}
                    pieceSet={pieceSet}
                    className="h-4 w-4"
                  />
                ))}
              </div>
            )}
            {bottomLead > 0 && (
              <span className="font-mono-tabular rounded bg-[#10b981]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#10b981]">
                +{bottomLead}
              </span>
            )}
          </div>
        </div>
      </section>

      <aside className="space-y-4">
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('statusLabel')}
          </div>
          <div className="mt-1 text-lg font-bold text-white">{statusText}</div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800/90 bg-[#0f172a]/70 px-3.5 py-2.5">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t('difficultyLabel')}
              </div>
              <div className="text-sm font-bold text-white">{difficultyLabel}</div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#10b981]/10 px-2.5 py-1 text-[11px] font-semibold text-[#10b981]">
              <Lock className="h-3 w-3" />
              {t('aiLevelLockedHint')}
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10b981] py-2.5 text-xs font-bold text-[#05140A] transition hover:bg-[#34d399]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('startNewPractice')}
            </button>

            <button
              type="button"
              onClick={handleReturnToSetup}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} py-2.5 text-xs font-bold text-slate-200 hover:border-slate-500`}
            >
              {t('aiChangeLevelNewMatch')}
            </button>

            <button
              type="button"
              disabled={moves.length === 0}
              onClick={handleOpenReview}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} py-2.5 text-xs font-bold text-[#10b981] hover:border-[#10b981] disabled:opacity-40`}
            >
              <Microscope className="h-3.5 w-3.5" />
              {t('reviewMatchBtn')}
            </button>

            {gameOver && (
              <button
                type="button"
                onClick={() => setShowResultModal(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#10b981]/50 bg-[#10b981]/15 py-2.5 text-xs font-bold text-[#10b981] hover:bg-[#10b981]/25"
              >
                <Trophy className="h-3.5 w-3.5" />
                {t('showMatchResult')}
              </button>
            )}
          </div>
        </div>

        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('movesTitle')}
          </div>
          <div dir="ltr" className="max-h-64 space-y-1 overflow-y-auto text-xs">
            {moves.length === 0 ? (
              <p className="text-slate-500">{t('makeFirstMoveWhite')}</p>
            ) : (
              Array.from({ length: Math.ceil(moves.length / 2) }).map((_, idx) => (
                <div
                  key={idx}
                  className={`grid grid-cols-[36px_1fr_1fr] rounded px-2 py-1 ${
                    idx % 2 === 0 ? theme.elevatedClass : ''
                  }`}
                >
                  <span className="font-mono-tabular text-slate-500">{idx + 1}.</span>
                  <span className="font-mono-tabular font-semibold text-white">
                    {moves[idx * 2]?.san}
                  </span>
                  <span className="font-mono-tabular font-semibold text-slate-300">
                    {moves[idx * 2 + 1]?.san ?? ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>

      {gameOver && (
        <MatchResultModal
          open={showResultModal}
          result={
            chess.isCheckmate() ? (chess.turn() === 'b' ? '1-0' : '0-1') : '1/2-1/2'
          }
          termination={
            chess.isCheckmate()
              ? 'CHECKMATE'
              : chess.isStalemate()
                ? 'STALEMATE'
                : chess.isThreefoldRepetition()
                  ? 'THREEFOLD_REPETITION'
                  : chess.isInsufficientMaterial()
                    ? 'INSUFFICIENT_MATERIAL'
                    : 'FIFTY_MOVE_RULE'
          }
          viewerColor={playerColor}
          whiteName={whiteDisplayName}
          blackName={blackDisplayName}
          finalFen={fen}
          onReview={() => {
            setShowResultModal(false);
            handleOpenReview();
          }}
          onPlayAgain={handleReset}
          onExit={() => {
            setShowResultModal(false);
            onExit();
          }}
          onClose={() => setShowResultModal(false)}
        />
      )}
    </div>
  );
}
