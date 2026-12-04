import { useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { GameReviewDTO, GameReviewMoveDTO, PromotionPiece } from '@chessing/shared';
import { ArrowLeft, Bot, Microscope, RotateCcw, Trophy } from 'lucide-react';
import { pickBotMove, type BotDifficulty } from '../lib/bot-ai.ts';
import { useI18n } from '../lib/i18n.tsx';
import { playChessSound, playSoundForSan } from '../lib/sound.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';
import { MatchResultModal } from './MatchResultModal.tsx';

interface PracticePageProps {
  username: string;
  theme: ThemePalette;
  onExit: () => void;
  onReviewPractice: (review: GameReviewDTO) => void;
}

export function PracticePage({
  username,
  theme,
  onExit,
  onReviewPractice,
}: PracticePageProps) {
  const { t } = useI18n();
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moves, setMoves] = useState<GameReviewMoveDTO[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const lastMoveAtRef = useRef(Date.now());

  const chess = new Chess(fen);
  const gameOver = chess.isGameOver();
  const statusText = chess.isCheckmate()
    ? chess.turn() === 'w'
      ? t('aiMateLost')
      : t('aiMateWon')
    : chess.isDraw()
      ? t('drawText')
      : thinking
        ? t('aiThinking')
        : chess.turn() === 'w'
          ? t('yourTurnWhite')
          : t('aiTurnBlack');

  useEffect(() => {
    const cur = new Chess(fen);
    if (cur.isGameOver() || cur.turn() !== 'b') return;

    setThinking(true);
    const t = setTimeout(() => {
      const botMove = pickBotMove(fen, difficulty);
      if (botMove) {
        const next = new Chess(fen);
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
    }, 320);

    return () => clearTimeout(t);
  }, [fen, difficulty]);

  function handlePlayerMove(move: { from: Square; to: Square; promotion?: PromotionPiece }) {
    const next = new Chess(fen);
    if (next.turn() !== 'w' || next.isGameOver()) return;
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
  }

  function handleReset() {
    setFen(new Chess().fen());
    setMoves([]);
    setLastMove(null);
    setThinking(false);
    setShowResultModal(false);
    lastMoveAtRef.current = Date.now();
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

    onReviewPractice({
      game: {
        gameId: 'practice_pve',
        category: 'RAPID',
        timeControl: '10+0',
        isRated: false,
        status: gameOver ? 'FINISHED' : 'ACTIVE',
        result,
        termination: replay.isCheckmate() ? 'CHECKMATE' : replay.isDraw() ? 'STALEMATE' : null,
        white: { userId: 'local', username, ratingBefore: 1200, ratingDelta: 0 },
        black: { userId: 'bot', username: `Chessing AI (${difficulty})`, ratingBefore: 1200, ratingDelta: 0 },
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

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[1.35fr_0.65fr]">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('backToLobby')}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4ADE80]/15 px-3 py-1 text-xs font-bold text-[#4ADE80]">
            <Bot className="h-3.5 w-3.5" />
            {t('aiModeBadge')}
          </span>
        </div>

        <ChessBoardInteractive
          fen={fen}
          playerColor="w"
          interactive={!gameOver}
          allowPremove={!gameOver}
          lastMove={lastMove}
          onMove={handlePlayerMove}
        />
      </section>

      <aside className="space-y-4">
        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            {t('statusLabel')}
          </div>
          <div className="mt-1 text-lg font-bold text-white">{statusText}</div>

          <div className="mt-4 text-xs font-bold uppercase tracking-wider text-zinc-400">
            {t('difficultyLabel')}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['easy', t('diffEasy')],
                ['medium', t('diffMedium')],
                ['hard', t('diffHard')],
              ] as const
            ).map(([lvl, label]) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficulty(lvl)}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  difficulty === lvl
                    ? 'bg-[#4ADE80] text-[#05140A]'
                    : `${theme.elevatedClass} text-zinc-300`
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] hover:bg-[#86EFAC]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('startNewPractice')}
            </button>

            <button
              type="button"
              disabled={moves.length === 0}
              onClick={handleOpenReview}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} py-2.5 text-xs font-bold text-[#4ADE80] hover:border-[#4ADE80] disabled:opacity-40`}
            >
              <Microscope className="h-3.5 w-3.5" />
              {t('reviewMatchBtn')}
            </button>

            {gameOver && (
              <button
                type="button"
                onClick={() => setShowResultModal(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#4ADE80]/50 bg-[#1B3B28]/40 py-2.5 text-xs font-bold text-[#4ADE80] hover:bg-[#1B3B28]/70"
              >
                <Trophy className="h-3.5 w-3.5" />
                {t('showMatchResult')}
              </button>
            )}
          </div>
        </div>

        <div className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-5`}>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            {t('movesTitle')}
          </div>
          <div dir="ltr" className="max-h-64 space-y-1 overflow-y-auto text-xs">
            {moves.length === 0 ? (
              <p className="text-zinc-500">{t('makeFirstMoveWhite')}</p>
            ) : (
              Array.from({ length: Math.ceil(moves.length / 2) }).map((_, idx) => (
                <div
                  key={idx}
                  className={`grid grid-cols-[36px_1fr_1fr] rounded px-2 py-1 ${
                    idx % 2 === 0 ? theme.elevatedClass : ''
                  }`}
                >
                  <span className="font-mono-tabular text-zinc-500">{idx + 1}.</span>
                  <span className="font-mono-tabular font-semibold text-white">
                    {moves[idx * 2]?.san}
                  </span>
                  <span className="font-mono-tabular font-semibold text-zinc-300">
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
          viewerColor="w"
          whiteName={username}
          blackName={`Chessing AI (${difficulty})`}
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
