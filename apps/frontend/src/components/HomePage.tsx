import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { GameSummaryDTO, UserProfileDTO } from '@chessing/shared';
import {
  Bot,
  Clock,
  Flame,
  Microscope,
  Palette,
  RotateCcw,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { fetchUserGames } from '../lib/api.ts';
import { BOARD_THEMES, PIECE_SETS, useBoardStyles } from '../lib/board-styles.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';

interface HomePageProps {
  profile: UserProfileDTO;
  token: string;
  theme: ThemePalette;
  onGoToLobby: () => void;
  onGoToPractice: () => void;
  onReviewGame: (gameId: string) => void;
}

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SHOWCASE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function renderCategoryIcon(category: string) {
  switch (category) {
    case 'BULLET':
      return <Zap className="h-3.5 w-3.5 text-amber-400" />;
    case 'BLITZ':
      return <Flame className="h-3.5 w-3.5 text-[#10b981]" />;
    case 'RAPID':
      return <Clock className="h-3.5 w-3.5 text-sky-400" />;
    default:
      return <Trophy className="h-3.5 w-3.5 text-[#10b981]" />;
  }
}

export function HomePage({
  profile,
  token,
  theme,
  onGoToLobby,
  onGoToPractice,
  onReviewGame,
}: HomePageProps) {
  const { t } = useI18n();
  const { pieceSet, boardTheme, setPieceSet, setBoardTheme } = useBoardStyles();
  const [recentGames, setRecentGames] = useState<GameSummaryDTO[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);

  const [showcaseFen, setShowcaseFen] = useState<string>(SHOWCASE_FEN);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [showStylePicker, setShowStylePicker] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingGames(true);
    fetchUserGames(profile.username, 3, token)
      .then((res) => {
        if (active) {
          setRecentGames(res.games);
          if (res.games[0]?.finalFen) {
            setShowcaseFen(res.games[0].finalFen);
          }
        }
      })
      .catch(() => {
        if (active) setRecentGames([]);
      })
      .finally(() => {
        if (active) setLoadingGames(false);
      });
    return () => {
      active = false;
    };
  }, [profile.username, token]);

  const hasGames = recentGames.length > 0;

  const chess = useMemo(() => {
    try {
      return new Chess(showcaseFen);
    } catch {
      return new Chess(SHOWCASE_FEN);
    }
  }, [showcaseFen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Set<Square>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selectedSquare]);

  const board = chess.board();
  const inCheck = chess.inCheck();
  const turn = chess.turn();

  function handleSquareClick(sq: Square) {
    if (selectedSquare && legalTargets.has(sq)) {
      const next = new Chess(chess.fen());
      try {
        const move = next.move({ from: selectedSquare, to: sq, promotion: 'q' });
        if (move) {
          setShowcaseFen(next.fen());
          setLastMove({ from: selectedSquare, to: sq });
          setSelectedSquare(null);
          return;
        }
      } catch {
        // ignore illegal move
      }
    }

    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare((prev) => (prev === sq ? null : sq));
    } else {
      setSelectedSquare(null);
    }
  }

  function handleResetShowcase() {
    setShowcaseFen(SHOWCASE_FEN);
    setSelectedSquare(null);
    setLastMove(null);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Main Hero: Left Interactive 2D Board Showcase + Right Ratings & Quick Play CTAs */}
      <div className="grid items-center gap-8 lg:grid-cols-[1.02fr_0.98fr]">
        <div
          className={`flex flex-col items-center justify-center rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-5 shadow-2xl sm:p-6`}
        >
          <div className="w-full max-w-[384px] rounded-2xl border border-slate-700 bg-[#0f172a] p-2.5 shadow-inner">
            <div
              dir="ltr"
              className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-slate-700/80 shadow-lg select-none"
              aria-label={t('board2dAria')}
            >
              {board.flatMap((row, r) =>
                row.map((cell, c) => {
                  const sq = `${FILES[c]}${RANKS[r]}` as Square;
                  const isLight = (r + c) % 2 === 0;
                  const isSelected = selectedSquare === sq;
                  const isLegal = legalTargets.has(sq);
                  const isLast = lastMove?.from === sq || lastMove?.to === sq;
                  const isCheckedKing = inCheck && cell?.type === 'k' && cell.color === turn;

                  let bgColor = isLight ? boardTheme.lightHex : boardTheme.darkHex;
                  if (isCheckedKing) bgColor = '#ef4444';
                  else if (isSelected) bgColor = '#10b981';
                  else if (isLast) bgColor = isLight ? '#d9f99d' : '#65a30d';

                  const coordColor = isLight ? boardTheme.coordOnLight : boardTheme.coordOnDark;

                  return (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => handleSquareClick(sq)}
                      className="relative flex h-full w-full min-h-0 min-w-0 items-center justify-center transition-colors focus:outline-none"
                      style={{ backgroundColor: bgColor }}
                      aria-label={sq}
                    >
                      {c === 0 && (
                        <span
                          className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-bold leading-none opacity-80"
                          style={{ color: coordColor }}
                        >
                          {RANKS[r]}
                        </span>
                      )}
                      {r === 7 && (
                        <span
                          className="pointer-events-none absolute right-1 bottom-0.5 text-[9px] font-bold leading-none opacity-80"
                          style={{ color: coordColor }}
                        >
                          {FILES[c]}
                        </span>
                      )}

                      {cell && (
                        <ChessPieceSvg
                          color={cell.color}
                          type={cell.type}
                          pieceSet={pieceSet}
                          className="h-[84%] w-[84%] drop-shadow-sm"
                        />
                      )}

                      {isLegal && !cell && (
                        <span className="pointer-events-none h-3 w-3 rounded-full bg-slate-900/35 ring-2 ring-white/25" />
                      )}
                      {isLegal && cell && (
                        <span className="pointer-events-none absolute inset-1 rounded-full border-[3px] border-slate-900/45" />
                      )}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {/* Showcase Controls & Quick 2D Style Switcher */}
          <div className="mt-4 flex w-full max-w-[384px] flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-1 font-semibold text-[#10b981]">
                {hasGames ? t('latestBadge') : '2D Classic'}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 font-medium text-slate-300">
                {profile.username}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowStylePicker((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-semibold transition ${
                  showStylePicker
                    ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-[#10b981]/60'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                {t('boardStyleBtn')}
              </button>
              <button
                type="button"
                onClick={handleResetShowcase}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/70 px-2.5 py-1.5 font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
                aria-label="Reset"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showStylePicker && (
            <div className="mt-3 w-full max-w-[384px] space-y-3 rounded-2xl border border-slate-700/80 bg-[#0f172a]/90 p-3.5 text-xs">
              <div>
                <div className="mb-1.5 font-semibold text-slate-400">{t('pieceSetLabel')}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PIECE_SETS.map((ps) => (
                    <button
                      key={ps.id}
                      type="button"
                      onClick={() => setPieceSet(ps.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left font-medium transition ${
                        pieceSet === ps.id
                          ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                          : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {t(ps.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 font-semibold text-slate-400">{t('boardThemeLabel')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(BOARD_THEMES).map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => setBoardTheme(bt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-medium transition ${
                        boardTheme.id === bt.id
                          ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                          : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm border border-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${bt.lightHex} 50%, ${bt.darkHex} 50%)`,
                        }}
                      />
                      {t(bt.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <section className="flex flex-col justify-between gap-6">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {hasGames
                ? t('welcomeBackUser', { name: profile.username })
                : t('welcomeUser', { name: profile.username })}
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
              {hasGames ? t('welcomeBackDesc') : t('welcomeEmptyDesc')}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {profile.ratings.map((r) => (
              <div
                key={r.category}
                className={`rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4 transition hover:border-[#10b981]/50`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                  {renderCategoryIcon(r.category)}
                  {r.category}
                </div>
                <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-white">
                  {r.rating}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {t('matchCountUnit', { count: r.gamesPlayed })}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={onGoToLobby}
              className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#10b981] px-8 py-4 text-base font-extrabold text-[#05140A] shadow-lg transition hover:bg-[#34d399]"
            >
              <Swords className="h-5 w-5" />
              {t('playCta')}
            </button>

            <button
              type="button"
              onClick={onGoToPractice}
              className={`flex w-full items-center justify-center gap-2.5 rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} px-6 py-3.5 text-sm font-bold text-[#10b981] transition hover:border-[#10b981]`}
            >
              <Bot className="h-4 w-4" />
              {t('practiceCta')}
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Strip: Recent 3 Matches */}
      <section className={`rounded-3xl border ${theme.borderClass} ${theme.surfaceClass} p-6`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">{t('recent3Title')}</h2>
          {hasGames && (
            <span className="text-xs font-semibold text-[#10b981]">{t('newestFirst')}</span>
          )}
        </div>

        {loadingGames ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`flex animate-pulse items-center gap-3.5 rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} p-3.5`}
              >
                <div className="h-[88px] w-[88px] shrink-0 rounded-lg bg-slate-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-20 rounded bg-slate-800" />
                  <div className="h-4 w-28 rounded bg-slate-700" />
                  <div className="h-3 w-16 rounded bg-slate-800" />
                </div>
              </div>
            ))}
          </div>
        ) : hasGames ? (
          <div className="animate-content-handoff grid gap-4 md:grid-cols-3">
            {recentGames.map((g, idx) => {
              const isWhite = g.white.userId === profile.id;
              const opponent = isWhite ? g.black : g.white;
              const myDelta = isWhite ? g.white.ratingDelta : g.black.ratingDelta;
              const didWin =
                (isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1');

              return (
                <button
                  key={g.gameId}
                  type="button"
                  onClick={() => onReviewGame(g.gameId)}
                  className={`flex items-center gap-3.5 rounded-2xl border ${theme.borderClass} ${theme.elevatedClass} p-3.5 text-left transition hover:border-[#10b981]`}
                >
                  <MiniChessBoard2D fen={g.finalFen ?? DEFAULT_FEN} sizePx={88} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] font-bold text-[#10b981]">
                      #{idx + 1} • {g.category} {g.timeControl}
                    </div>
                    <div className="truncate text-sm font-bold text-white">
                      vs {opponent.username}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{g.result ?? g.status}</span>
                      {myDelta !== null && (
                        <span
                          className={`font-mono-tabular font-bold ${
                            didWin
                              ? 'text-[#10b981]'
                              : g.result === '1/2-1/2'
                                ? 'text-slate-300'
                                : 'text-red-400'
                          }`}
                        >
                          {myDelta >= 0 ? `+${myDelta}` : myDelta}
                        </span>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10b981]">
                      <Microscope className="h-3 w-3" />
                      {t('inspectBtn')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-dashed border-slate-700/80 bg-[#0f172a]/50 px-5 py-6 text-center sm:flex-row sm:text-left">
            <p className="text-sm text-slate-400">{t('welcomeEmptyDesc')}</p>
            <button
              type="button"
              onClick={onGoToLobby}
              className="shrink-0 rounded-xl border border-[#10b981]/40 bg-[#10b981]/10 px-4 py-2 text-xs font-bold text-[#10b981] transition hover:bg-[#10b981]/20"
            >
              {t('playCta')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
