import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  ChatMessageDTO,
  GameEndedDTO,
  GameStateDTO,
  MoveConfirmedDTO,
  PromotionPiece,
  UserProfileDTO,
} from '@chessing/shared';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Flag,
  Handshake,
  MessageSquare,
  Microscope,
  Send,
  WifiOff,
} from 'lucide-react';
import { useBoardStyles } from '../lib/board-styles.ts';
import { computeMaterialAndCaptures, useFocusMode } from '../lib/chess-material.ts';
import { useI18n } from '../lib/i18n.tsx';
import { detectChessOpeningFromSan } from '../lib/openings.ts';
import type { TypedClientSocket } from '../lib/socket.ts';
import { playChessSound, playSoundForSan } from '../lib/sound.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';
import { MatchResultModal } from './MatchResultModal.tsx';

interface GameRoomPageProps {
  gameId: string;
  profile: UserProfileDTO;
  socket: TypedClientSocket | null;
  theme: ThemePalette;
  onExit: () => void;
  onReviewGame: (gameId: string) => void;
}

function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (safe < 10_000) {
    const tenths = Math.floor((safe % 1000) / 100);
    return `${min}:${String(sec).padStart(2, '0')}.${tenths}`;
  }
  return `${min}:${String(sec).padStart(2, '0')}`;
}

/**
 * Isolated ticking clock component so 100ms updates NEVER re-render the chessboard or GameRoomPage.
 */
function MatchClock({
  baseRemainingMs,
  lastSyncAt,
  isRunning,
  playLowTimeAlert,
}: {
  baseRemainingMs: number;
  lastSyncAt: number;
  isRunning: boolean;
  playLowTimeAlert: boolean;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastLowSecRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(timer);
  }, [isRunning, lastSyncAt]);

  const remaining = isRunning
    ? Math.max(0, baseRemainingMs - Math.max(0, nowMs - lastSyncAt))
    : Math.max(0, baseRemainingMs);

  useEffect(() => {
    if (!playLowTimeAlert || !isRunning || remaining <= 0 || remaining >= 10_000) {
      lastLowSecRef.current = null;
      return;
    }
    const sec = Math.floor(remaining / 1000);
    if (lastLowSecRef.current !== sec) {
      lastLowSecRef.current = sec;
      playChessSound('lowTime');
    }
  }, [playLowTimeAlert, isRunning, remaining]);

  return (
    <div
      className={`font-mono-tabular rounded-lg px-3 py-1 text-lg font-bold ${
        isRunning
          ? remaining < 10_000
            ? 'bg-red-500 text-white'
            : 'bg-[#10b981] text-[#05140A]'
          : 'bg-slate-900 text-slate-300'
      }`}
    >
      {formatClock(remaining)}
    </div>
  );
}

function ReconnectBanner({
  deadline,
  formatLabel,
}: {
  deadline: number;
  formatLabel: (sec: number) => string;
}) {
  const [sec, setSec] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  useEffect(() => {
    setSec(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const timer = setInterval(() => {
      setSec(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 500);
    return () => clearInterval(timer);
  }, [deadline]);

  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300">
      <WifiOff className="h-4 w-4" />
      {formatLabel(sec)}
    </div>
  );
}

export function GameRoomPage({
  gameId,
  profile,
  socket,
  theme,
  onExit,
  onReviewGame,
}: GameRoomPageProps) {
  const { lang, t } = useI18n();
  const { pieceSet } = useBoardStyles();
  const [focusMode] = useFocusMode();
  const [game, setGame] = useState<GameStateDTO | null>(null);
  const [ended, setEnded] = useState<GameEndedDTO | null>(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [incomingDrawFrom, setIncomingDrawFrom] = useState<'w' | 'b' | null>(null);
  const [disconnectDeadline, setDisconnectDeadline] = useState<number | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState(() => Date.now());
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [rightTab, setRightTab] = useState<'moves' | 'chat'>('moves');
  const [unreadChat, setUnreadChat] = useState(0);
  const [optimistic, setOptimistic] = useState<{
    fen: string;
    turn: 'w' | 'b';
    lastMove: { from: Square; to: Square };
    san: string;
  } | null>(null);
  const optimisticSanRef = useRef<string | null>(null);
  const gameFenRef = useRef<string | null>(null);
  gameFenRef.current = game?.fen ?? null;

  useEffect(() => {
    if (!socket) return;

    socket.emit('game:join', { gameId }, (ack) => {
      if (ack.ok) {
        setGame(ack.data);
        setLastSyncAt(Date.now());
        setErrorMsg(null);
      } else {
        setErrorMsg(ack.message);
      }
    });

    const onMoveConfirmed = (m: MoveConfirmedDTO) => {
      if (m.gameId !== gameId) return;
      setGame((prev) =>
        prev
          ? {
              ...prev,
              fen: m.fen,
              turn: m.turn,
              moves: [...prev.moves, m.san],
              whiteRemainingMs: m.whiteRemainingMs,
              blackRemainingMs: m.blackRemainingMs,
              serverTime: m.serverTime,
            }
          : prev,
      );
      setLastMove({ from: m.uci.slice(0, 2) as Square, to: m.uci.slice(2, 4) as Square });
      setViewPly(null);
      setLastSyncAt(Date.now());
      setIncomingDrawFrom(null);
      setErrorMsg(null);
      const alreadyPlayed = optimisticSanRef.current === m.san;
      optimisticSanRef.current = null;
      setOptimistic(null);
      if (!alreadyPlayed) {
        playSoundForSan(m.san);
      }
    };

    const onMoveRejected = (err: { gameId: string; code: string; message: string }) => {
      if (err.gameId === gameId) {
        optimisticSanRef.current = null;
        setOptimistic(null);
        setErrorMsg(err.message);
      }
    };

    const onDrawOffered = ({ gameId: gid, by }: { gameId: string; by: 'w' | 'b' }) => {
      if (gid === gameId) setIncomingDrawFrom(by);
    };

    const onDrawDeclined = ({ gameId: gid }: { gameId: string }) => {
      if (gid === gameId) setIncomingDrawFrom(null);
    };

    const onOppDisc = ({
      gameId: gid,
      reconnectDeadline,
    }: {
      gameId: string;
      reconnectDeadline: number;
    }) => {
      if (gid === gameId) setDisconnectDeadline(reconnectDeadline);
    };

    const onOppRecon = ({ gameId: gid }: { gameId: string }) => {
      if (gid === gameId) setDisconnectDeadline(null);
    };

    const onEnded = (e: GameEndedDTO) => {
      if (e.gameId !== gameId) return;
      setEnded(e);
      setShowResultModal(true);
      setDisconnectDeadline(null);
      setGame((prev) => (prev ? { ...prev, status: 'FINISHED', fen: e.finalFen } : prev));
      playChessSound(e.result === '1/2-1/2' || e.termination === 'ABORTED' ? 'draw' : 'checkmate');
    };

    const onChat = (msg: ChatMessageDTO) => {
      if (msg.gameId === gameId) {
        setMessages((prev) => [...prev, msg]);
        setRightTab((cur) => {
          if (cur !== 'chat') setUnreadChat((u) => u + 1);
          return cur;
        });
      }
    };

    socket.on('game:moveConfirmed', onMoveConfirmed);
    socket.on('game:moveRejected', onMoveRejected);
    socket.on('game:drawOffered', onDrawOffered);
    socket.on('game:drawDeclined', onDrawDeclined);
    socket.on('game:opponentDisconnected', onOppDisc);
    socket.on('game:opponentReconnected', onOppRecon);
    socket.on('game:ended', onEnded);
    socket.on('chat:message', onChat);

    return () => {
      socket.off('game:moveConfirmed', onMoveConfirmed);
      socket.off('game:moveRejected', onMoveRejected);
      socket.off('game:drawOffered', onDrawOffered);
      socket.off('game:drawDeclined', onDrawDeclined);
      socket.off('game:opponentDisconnected', onOppDisc);
      socket.off('game:opponentReconnected', onOppRecon);
      socket.off('game:ended', onEnded);
      socket.off('chat:message', onChat);
    };
  }, [socket, gameId]);

  const myColor: 'w' | 'b' | null = game
    ? game.white.userId === profile.id
      ? 'w'
      : game.black.userId === profile.id
        ? 'b'
        : null
    : null;
  const isSpectator = myColor === null;

  const handleMove = useCallback(
    (move: { from: Square; to: Square; promotion?: PromotionPiece }) => {
      const currentFen = gameFenRef.current;
      if (!socket || !currentFen || isSpectator || ended) return;
      try {
        const localChess = new Chess(currentFen);
        const applied = localChess.move(move);
        if (applied) {
          optimisticSanRef.current = applied.san;
          setOptimistic({
            fen: localChess.fen(),
            turn: localChess.turn(),
            lastMove: { from: move.from, to: move.to },
            san: applied.san,
          });
          playSoundForSan(applied.san);
        }
      } catch {
        // Fall back to server validation
      }
      socket.emit('game:move', { gameId, ...move }, (ack) => {
        if (!ack.ok) {
          optimisticSanRef.current = null;
          setOptimistic(null);
          setErrorMsg(ack.message);
        }
      });
    },
    [socket, gameId, isSpectator, ended],
  );

  const historySnapshot = useMemo(() => {
    if (!game || viewPly === null) return null;
    const clamped = Math.max(0, Math.min(viewPly, game.moves.length));
    const replay = new Chess();
    let histLastMove: { from: Square; to: Square } | null = null;
    for (let i = 0; i < clamped; i += 1) {
      const san = game.moves[i];
      if (!san) break;
      try {
        const applied = replay.move(san);
        if (i === clamped - 1 && applied) {
          histLastMove = { from: applied.from, to: applied.to };
        }
      } catch {
        break;
      }
    }
    return { fen: replay.fen(), lastMove: histLastMove, ply: clamped };
  }, [game, viewPly]);

  const liveOpening = useMemo(
    () => detectChessOpeningFromSan(game?.moves ?? [], lang),
    [game?.moves, lang],
  );

  if (!game) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12 text-center">
        <p className="text-sm text-slate-300">{errorMsg ?? t('connectingRoom')}</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#10b981] px-5 py-2 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
        >
          {t('backToLobby')}
        </button>
      </div>
    );
  }

  function handleSendChat() {
    if (!socket || !chatInput.trim() || isSpectator) return;
    socket.emit('chat:send', { gameId, text: chatInput.trim() });
    setChatInput('');
  }

  const displayFen = historySnapshot ? historySnapshot.fen : (optimistic?.fen ?? game.fen);
  const displayLastMove = historySnapshot
    ? historySnapshot.lastMove
    : (optimistic?.lastMove ?? lastMove);
  const effectiveTurn = optimistic?.turn ?? game.turn;
  const isViewingHistory = historySnapshot !== null && historySnapshot.ply < game.moves.length;

  const topPlayer = myColor === 'b' ? game.white : game.black;
  const bottomPlayer = myColor === 'b' ? game.black : game.white;
  const topBaseMs = myColor === 'b' ? game.whiteRemainingMs : game.blackRemainingMs;
  const bottomBaseMs = myColor === 'b' ? game.blackRemainingMs : game.whiteRemainingMs;
  const topActive = game.status === 'ACTIVE' && !ended && effectiveTurn === (myColor === 'b' ? 'w' : 'b');
  const bottomActive = game.status === 'ACTIVE' && !ended && effectiveTurn === (myColor === 'b' ? 'b' : 'w');

  const { whiteLead, blackLead, capturedByWhite, capturedByBlack } =
    computeMaterialAndCaptures(displayFen);
  const topLead = myColor === 'b' ? whiteLead : blackLead;
  const bottomLead = myColor === 'b' ? blackLead : whiteLead;
  const topCaptured = myColor === 'b' ? capturedByWhite : capturedByBlack;
  const bottomCaptured = myColor === 'b' ? capturedByBlack : capturedByWhite;
  const topCapturedColor: 'w' | 'b' = myColor === 'b' ? 'b' : 'w';
  const bottomCapturedColor: 'w' | 'b' = myColor === 'b' ? 'w' : 'b';

  const hideOpponentIdentity = focusMode && !isSpectator;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left: Chessboard + Clocks */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('backToLobby')}
          </button>

          {isSpectator && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10b981]/15 px-3 py-1 text-xs font-bold text-[#10b981]">
              <Eye className="h-3.5 w-3.5" />
              {t('spectatorMode')}
            </span>
          )}
        </div>

        {disconnectDeadline !== null && (
          <ReconnectBanner
            deadline={disconnectDeadline}
            formatLabel={(sec) => t('opponentDisconnected', { sec })}
          />
        )}

        {/* Top Player Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${
            topActive ? 'border-[#10b981]' : theme.borderClass
          } ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-white">
              {hideOpponentIdentity ? t('focusModeOpponent') : topPlayer.username}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400">
              ({hideOpponentIdentity ? '••••' : topPlayer.rating})
            </span>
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
          <MatchClock
            baseRemainingMs={topBaseMs}
            lastSyncAt={lastSyncAt}
            isRunning={topActive}
            playLowTimeAlert={false}
          />
        </div>

        <ChessBoardInteractive
          fen={displayFen}
          playerColor={myColor}
          interactive={!isSpectator && !isViewingHistory && game.status === 'ACTIVE' && !ended}
          allowPremove={!isSpectator && !isViewingHistory && game.status === 'ACTIVE' && !ended}
          lastMove={displayLastMove}
          onMove={handleMove}
          showFocusModeToggle={!isSpectator}
        />

        {/* Bottom Player Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${
            bottomActive ? 'border-[#10b981]' : theme.borderClass
          } ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-white">{bottomPlayer.username}</span>
            <span className="font-mono-tabular text-xs text-slate-400">({bottomPlayer.rating})</span>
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
          <MatchClock
            baseRemainingMs={bottomBaseMs}
            lastSyncAt={lastSyncAt}
            isRunning={bottomActive}
            playLowTimeAlert={!isSpectator}
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Right Sidebar: Controls + Moves + Chat */}
      <aside className="flex flex-col gap-4">
        {/* Game Result Card */}
        {ended && (
          <div className="rounded-2xl border border-[#10b981] bg-[#10b981]/10 p-5 text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-[#10b981]">
              {t('matchEnded')} • {ended.termination}
            </div>
            <div dir="ltr" className="mt-1 text-2xl font-extrabold text-white">{ended.result}</div>
            <div className="mt-2 text-xs text-slate-300">
              {t('whiteSideLabel')}{' '}
              {ended.whiteRatingDelta >= 0 ? `+${ended.whiteRatingDelta}` : ended.whiteRatingDelta}{' '}
              • {t('blackSideLabel')}{' '}
              {ended.blackRatingDelta >= 0 ? `+${ended.blackRatingDelta}` : ended.blackRatingDelta}{' '}
              ELO
            </div>
            <button
              type="button"
              onClick={() => onReviewGame(gameId)}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10b981] py-2.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
            >
              <Microscope className="h-4 w-4" />
              {t('reviewMatchBtn')}
            </button>
            <button
              type="button"
              onClick={() => setShowResultModal(true)}
              className="mt-2 w-full rounded-xl border border-[#10b981]/40 py-2 text-xs font-semibold text-[#10b981] hover:bg-[#10b981]/10"
            >
              {t('showResultBtn')}
            </button>
          </div>
        )}

        {/* Draw Offer Prompt */}
        {!ended && !isSpectator && incomingDrawFrom && incomingDrawFrom !== myColor && (
          <div className="rounded-2xl border border-[#10b981]/50 bg-[#10b981]/10 p-4">
            <p className="text-xs font-semibold text-white">{t('drawOfferedPrompt')}</p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => socket?.emit('game:respondDraw', { gameId, accept: true })}
                className="flex-1 rounded-lg bg-[#10b981] py-1.5 text-xs font-bold text-[#05140A] hover:bg-[#34d399]"
              >
                {t('accept')}
              </button>
              <button
                type="button"
                onClick={() => socket?.emit('game:respondDraw', { gameId, accept: false })}
                className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                {t('decline')}
              </button>
            </div>
          </div>
        )}

        {/* Match Actions */}
        {!isSpectator && !ended && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => socket?.emit('game:offerDraw', { gameId })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} py-2.5 text-xs font-bold text-slate-200 hover:border-[#10b981]`}
            >
              <Handshake className="h-4 w-4 text-[#10b981]" />
              {t('offerDraw')}
            </button>
            <button
              type="button"
              onClick={() => socket?.emit('game:resign', { gameId })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} py-2.5 text-xs font-bold text-red-400 hover:border-red-500`}
            >
              <Flag className="h-4 w-4" />
              {t('resign')}
            </button>
          </div>
        )}

        {/* Desktop-Only Live Opening & Variation Banner (hidden on mobile & in Focus Mode) */}
        {!focusMode && liveOpening && (
          <div
            className={`hidden items-center gap-2 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} px-4 py-2.5 text-xs lg:flex`}
          >
            <BookOpen className="h-4 w-4 shrink-0 text-[#10b981]" />
            <span dir="ltr" className="font-mono-tabular font-extrabold text-[#10b981]">
              {liveOpening.eco}
            </span>
            <span className="truncate font-semibold text-slate-200">{liveOpening.name}</span>
          </div>
        )}

        {/* Tabbed Moves (PGN) + Live Chat Panel */}
        <div
          className={`flex flex-1 flex-col rounded-2xl border ${theme.borderClass} ${theme.surfaceClass} p-4`}
        >
          <div className={`mb-3 grid grid-cols-2 gap-1.5 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-1`}>
            <button
              type="button"
              onClick={() => setRightTab('moves')}
              className={`rounded-lg py-1.5 text-xs font-bold transition ${
                rightTab === 'moves'
                  ? 'bg-[#10b981] text-[#05140A]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('movesTitle')} ({game.timeControl})
            </button>
            <button
              type="button"
              onClick={() => {
                setRightTab('chat');
                setUnreadChat(0);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                rightTab === 'chat'
                  ? 'bg-[#10b981] text-[#05140A]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t('matchChat')}</span>
              {unreadChat > 0 && rightTab !== 'chat' && (
                <span className="rounded-full bg-white px-1.5 text-[10px] font-extrabold text-slate-950">
                  {unreadChat}
                </span>
              )}
            </button>
          </div>

          {rightTab === 'moves' ? (
            <div className="flex flex-1 flex-col justify-between gap-3">
              {isViewingHistory && (
                <button
                  type="button"
                  onClick={() => setViewPly(null)}
                  className="w-full rounded-xl border border-[#10b981]/50 bg-[#10b981]/15 py-1.5 text-xs font-bold text-[#10b981] hover:bg-[#10b981]/25"
                >
                  {t('backToLiveBtn')}
                </button>
              )}

              <div dir="ltr" className="max-h-64 flex-1 space-y-1 overflow-y-auto text-xs">
                {game.moves.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">{t('noMovesYet')}</p>
                ) : (
                  Array.from({ length: Math.ceil(game.moves.length / 2) }).map((_, idx) => {
                    const whitePly = idx * 2 + 1;
                    const blackPly = idx * 2 + 2;
                    const activePly = viewPly ?? game.moves.length;
                    return (
                      <div
                        key={idx}
                        className={`grid grid-cols-[36px_1fr_1fr] items-center rounded px-2 py-1 ${
                          idx % 2 === 0 ? theme.elevatedClass : ''
                        }`}
                      >
                        <span className="font-mono-tabular text-slate-500">{idx + 1}.</span>
                        <button
                          type="button"
                          onClick={() =>
                            setViewPly(whitePly === game.moves.length ? null : whitePly)
                          }
                          className={`font-mono-tabular rounded px-1.5 py-0.5 text-left font-semibold transition ${
                            activePly === whitePly
                              ? 'bg-[#10b981]/25 text-[#10b981]'
                              : 'text-white hover:bg-slate-700/60'
                          }`}
                        >
                          {game.moves[idx * 2]}
                        </button>
                        {game.moves[idx * 2 + 1] ? (
                          <button
                            type="button"
                            onClick={() =>
                              setViewPly(blackPly === game.moves.length ? null : blackPly)
                            }
                            className={`font-mono-tabular rounded px-1.5 py-0.5 text-left font-semibold transition ${
                              activePly === blackPly
                                ? 'bg-[#10b981]/25 text-[#10b981]'
                                : 'text-slate-300 hover:bg-slate-700/60'
                            }`}
                          >
                            {game.moves[idx * 2 + 1]}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Move History Navigation Controls */}
              {game.moves.length > 0 && (
                <div
                  dir="ltr"
                  className={`grid grid-cols-4 gap-1.5 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} p-1`}
                >
                  <button
                    type="button"
                    onClick={() => setViewPly(0)}
                    disabled={(viewPly ?? game.moves.length) === 0}
                    className="flex items-center justify-center rounded-lg py-1.5 text-slate-300 hover:bg-slate-700/60 hover:text-white disabled:opacity-35"
                    aria-label="First move"
                  >
                    <ChevronsLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewPly(Math.max(0, (viewPly ?? game.moves.length) - 1))
                    }
                    disabled={(viewPly ?? game.moves.length) === 0}
                    className="flex items-center justify-center rounded-lg py-1.5 text-slate-300 hover:bg-slate-700/60 hover:text-white disabled:opacity-35"
                    aria-label="Previous move"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(game.moves.length, (viewPly ?? game.moves.length) + 1);
                      setViewPly(next >= game.moves.length ? null : next);
                    }}
                    disabled={viewPly === null || viewPly >= game.moves.length}
                    className="flex items-center justify-center rounded-lg py-1.5 text-slate-300 hover:bg-slate-700/60 hover:text-white disabled:opacity-35"
                    aria-label="Next move"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewPly(null)}
                    disabled={viewPly === null || viewPly >= game.moves.length}
                    className="flex items-center justify-center rounded-lg py-1.5 text-slate-300 hover:bg-slate-700/60 hover:text-white disabled:opacity-35"
                    aria-label="Latest move"
                  >
                    <ChevronsRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-2.5">
              <div className="max-h-64 flex-1 space-y-1.5 overflow-y-auto text-xs">
                {messages.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">{t('chatEmpty')}</p>
                ) : (
                  messages.map((m, i) => (
                    <div key={i}>
                      <span className="font-bold text-[#10b981]">{m.username}: </span>
                      <span className="text-slate-200">{m.text}</span>
                    </div>
                  ))
                )}
              </div>

              {!isSpectator && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                    placeholder={t('chatPlaceholder')}
                    className={`min-w-0 flex-1 rounded-xl border ${theme.borderClass} ${theme.elevatedClass} px-3 py-2 text-xs text-white outline-none focus:border-[#10b981]`}
                  />
                  <button
                    type="button"
                    onClick={handleSendChat}
                    className="rounded-xl bg-[#10b981] px-3 py-2 text-[#05140A]"
                    aria-label={t('friendsChatSend')}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {ended && (
        <MatchResultModal
          open={showResultModal}
          result={ended.result}
          termination={ended.termination}
          viewerColor={myColor}
          whiteName={game.white.username}
          blackName={game.black.username}
          whiteAvatarUrl={myColor === 'w' ? profile.avatarUrl : null}
          blackAvatarUrl={myColor === 'b' ? profile.avatarUrl : null}
          whiteRating={game.white.rating}
          blackRating={game.black.rating}
          whiteRatingDelta={ended.whiteRatingDelta}
          blackRatingDelta={ended.blackRatingDelta}
          finalFen={ended.finalFen ?? game.fen}
          onReview={() => {
            setShowResultModal(false);
            onReviewGame(gameId);
          }}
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
