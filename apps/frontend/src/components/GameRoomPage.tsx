import { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import type {
  ChatMessageDTO,
  GameEndedDTO,
  GameStateDTO,
  MoveConfirmedDTO,
  PromotionPiece,
  UserProfileDTO,
} from '@chessing/shared';
import { ArrowLeft, Eye, Flag, Handshake, MessageSquare, Microscope, Send, WifiOff } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import type { TypedClientSocket } from '../lib/socket.ts';
import { playChessSound, playSoundForSan } from '../lib/sound.ts';
import type { ThemePalette } from '../lib/theme.ts';
import { ChessBoardInteractive } from './ChessBoardInteractive.tsx';
import { MatchResultModal } from './MatchResultModal.tsx';

interface GameRoomPageProps {
  gameId: string;
  profile: UserProfileDTO;
  socket: TypedClientSocket | null;
  theme: ThemePalette;
  onExit: () => void;
  onReviewGame: (gameId: string) => void;
}

const PIECE_SCORE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

function computeMaterialLead(fen: string): { whiteLead: number; blackLead: number } {
  const boardPart = fen.split(' ')[0] ?? '';
  let w = 0;
  let b = 0;
  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = PIECE_SCORE[lower];
    if (!val) continue;
    if (ch >= 'A' && ch <= 'Z') w += val;
    else b += val;
  }
  return {
    whiteLead: Math.max(0, w - b),
    blackLead: Math.max(0, b - w),
  };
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

export function GameRoomPage({
  gameId,
  profile,
  socket,
  theme,
  onExit,
  onReviewGame,
}: GameRoomPageProps) {
  const { t } = useI18n();
  const [game, setGame] = useState<GameStateDTO | null>(null);
  const [ended, setEnded] = useState<GameEndedDTO | null>(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [incomingDrawFrom, setIncomingDrawFrom] = useState<'w' | 'b' | null>(null);
  const [disconnectDeadline, setDisconnectDeadline] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastSyncAt, setLastSyncAt] = useState(() => Date.now());
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [rightTab, setRightTab] = useState<'moves' | 'chat'>('moves');
  const [unreadChat, setUnreadChat] = useState(0);
  const lastLowTimeSecRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);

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
      setLastSyncAt(Date.now());
      setIncomingDrawFrom(null);
      setErrorMsg(null);
      playSoundForSan(m.san);
    };

    const onMoveRejected = (err: { gameId: string; code: string; message: string }) => {
      if (err.gameId === gameId) setErrorMsg(err.message);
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
  const elapsedSinceSync =
    game && game.status === 'ACTIVE' && !ended ? Math.max(0, nowMs - lastSyncAt) : 0;
  const whiteClock = game
    ? game.turn === 'w'
      ? Math.max(0, game.whiteRemainingMs - elapsedSinceSync)
      : game.whiteRemainingMs
    : 0;
  const blackClock = game
    ? game.turn === 'b'
      ? Math.max(0, game.blackRemainingMs - elapsedSinceSync)
      : game.blackRemainingMs
    : 0;

  const myRemainingClock = myColor === 'w' ? whiteClock : myColor === 'b' ? blackClock : null;
  const isMyLowTime =
    Boolean(game) &&
    !isSpectator &&
    game?.status === 'ACTIVE' &&
    !ended &&
    game?.turn === myColor &&
    myRemainingClock !== null &&
    myRemainingClock > 0 &&
    myRemainingClock < 10_000;

  useEffect(() => {
    if (!isMyLowTime || myRemainingClock === null) {
      lastLowTimeSecRef.current = null;
      return;
    }
    const sec = Math.floor(myRemainingClock / 1000);
    if (lastLowTimeSecRef.current !== sec) {
      lastLowTimeSecRef.current = sec;
      playChessSound('lowTime');
    }
  }, [isMyLowTime, myRemainingClock]);

  if (!game) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-12 text-center">
        <p className="text-sm text-zinc-300">{errorMsg ?? t('connectingRoom')}</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-xl bg-[#4ADE80] px-5 py-2 text-xs font-bold text-[#05140A]"
        >
          {t('backToLobby')}
        </button>
      </div>
    );
  }

  const reconnectRemainingSec = disconnectDeadline
    ? Math.max(0, Math.ceil((disconnectDeadline - nowMs) / 1000))
    : null;

  function handleMove(move: { from: Square; to: Square; promotion?: PromotionPiece }) {
    if (!socket || isSpectator || ended) return;
    socket.emit('game:move', { gameId, ...move }, (ack) => {
      if (!ack.ok) setErrorMsg(ack.message);
    });
  }

  function handleSendChat() {
    if (!socket || !chatInput.trim() || isSpectator) return;
    socket.emit('chat:send', { gameId, text: chatInput.trim() });
    setChatInput('');
  }

  const topPlayer = myColor === 'b' ? game.white : game.black;
  const bottomPlayer = myColor === 'b' ? game.black : game.white;
  const topClock = myColor === 'b' ? whiteClock : blackClock;
  const bottomClock = myColor === 'b' ? blackClock : whiteClock;
  const topActive = game.status === 'ACTIVE' && game.turn === (myColor === 'b' ? 'w' : 'b');
  const bottomActive = game.status === 'ACTIVE' && game.turn === (myColor === 'b' ? 'b' : 'w');
  const { whiteLead, blackLead } = computeMaterialLead(game.fen);
  const topLead = myColor === 'b' ? whiteLead : blackLead;
  const bottomLead = myColor === 'b' ? blackLead : whiteLead;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left: 3D Chessboard + Clocks */}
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

          {isSpectator && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4ADE80]/15 px-3 py-1 text-xs font-bold text-[#4ADE80]">
              <Eye className="h-3.5 w-3.5" />
              {t('spectatorMode')}
            </span>
          )}
        </div>

        {reconnectRemainingSec !== null && (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300">
            <WifiOff className="h-4 w-4" />
            {t('opponentDisconnected', { sec: reconnectRemainingSec })}
          </div>
        )}

        {/* Top Player Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${
            topActive ? 'border-[#4ADE80]' : theme.borderClass
          } ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div>
            <span className="text-sm font-bold text-white">{topPlayer.username}</span>
            <span className="ml-2 text-xs text-slate-400">({topPlayer.rating})</span>
            {topLead > 0 && (
              <span className="font-mono-tabular ml-2 rounded bg-[#10b981]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#10b981]">
                +{topLead}
              </span>
            )}
          </div>
          <div
            className={`font-mono-tabular rounded-lg px-3 py-1 text-lg font-bold ${
              topActive
                ? topClock < 10_000
                  ? 'bg-red-500 text-white'
                  : 'bg-[#4ADE80] text-[#05140A]'
                : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            {formatClock(topClock)}
          </div>
        </div>

        <ChessBoardInteractive
          fen={game.fen}
          playerColor={myColor}
          interactive={!isSpectator && game.status === 'ACTIVE' && !ended}
          allowPremove={!isSpectator && game.status === 'ACTIVE' && !ended}
          lastMove={lastMove}
          onMove={handleMove}
        />

        {/* Bottom Player Bar */}
        <div
          className={`flex items-center justify-between rounded-xl border ${
            bottomActive ? 'border-[#4ADE80]' : theme.borderClass
          } ${theme.surfaceClass} px-4 py-2.5`}
        >
          <div>
            <span className="text-sm font-bold text-white">{bottomPlayer.username}</span>
            <span className="ml-2 text-xs text-slate-400">({bottomPlayer.rating})</span>
            {bottomLead > 0 && (
              <span className="font-mono-tabular ml-2 rounded bg-[#10b981]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#10b981]">
                +{bottomLead}
              </span>
            )}
          </div>
          <div
            className={`font-mono-tabular rounded-lg px-3 py-1 text-lg font-bold ${
              bottomActive
                ? bottomClock < 10_000
                  ? 'bg-red-500 text-white'
                  : 'bg-[#4ADE80] text-[#05140A]'
                : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            {formatClock(bottomClock)}
          </div>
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
          <div className="rounded-2xl border border-[#4ADE80] bg-[#1B3B28]/50 p-5 text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-[#4ADE80]">
              {t('matchEnded')} • {ended.termination}
            </div>
            <div dir="ltr" className="mt-1 text-2xl font-extrabold text-white">{ended.result}</div>
            <div className="mt-2 text-xs text-zinc-300">
              {t('whiteSideLabel')}{' '}
              {ended.whiteRatingDelta >= 0 ? `+${ended.whiteRatingDelta}` : ended.whiteRatingDelta}{' '}
              • {t('blackSideLabel')}{' '}
              {ended.blackRatingDelta >= 0 ? `+${ended.blackRatingDelta}` : ended.blackRatingDelta}{' '}
              ELO
            </div>
            <button
              type="button"
              onClick={() => onReviewGame(gameId)}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4ADE80] py-2.5 text-xs font-bold text-[#05140A] hover:bg-[#86EFAC]"
            >
              <Microscope className="h-4 w-4" />
              {t('reviewMatchBtn')}
            </button>
            <button
              type="button"
              onClick={() => setShowResultModal(true)}
              className="mt-2 w-full rounded-xl border border-[#4ADE80]/40 py-2 text-xs font-semibold text-[#4ADE80] hover:bg-[#4ADE80]/10"
            >
              {t('showResultBtn')}
            </button>
          </div>
        )}

        {/* Draw Offer Prompt */}
        {!ended && !isSpectator && incomingDrawFrom && incomingDrawFrom !== myColor && (
          <div className="rounded-2xl border border-[#4ADE80]/50 bg-[#1B3B28]/40 p-4">
            <p className="text-xs font-semibold text-white">{t('drawOfferedPrompt')}</p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => socket?.emit('game:respondDraw', { gameId, accept: true })}
                className="flex-1 rounded-lg bg-[#4ADE80] py-1.5 text-xs font-bold text-[#05140A]"
              >
                {t('accept')}
              </button>
              <button
                type="button"
                onClick={() => socket?.emit('game:respondDraw', { gameId, accept: false })}
                className="flex-1 rounded-lg bg-zinc-800 py-1.5 text-xs font-semibold text-zinc-200"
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
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border ${theme.borderClass} ${theme.surfaceClass} py-2.5 text-xs font-bold text-zinc-200 hover:border-[#4ADE80]`}
            >
              <Handshake className="h-4 w-4 text-[#4ADE80]" />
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
            <div dir="ltr" className="max-h-72 flex-1 space-y-1 overflow-y-auto text-xs">
              {game.moves.length === 0 ? (
                <p className="py-6 text-center text-slate-500">{t('noMovesYet')}</p>
              ) : (
                Array.from({ length: Math.ceil(game.moves.length / 2) }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`grid grid-cols-[36px_1fr_1fr] rounded px-2 py-1 ${
                      idx % 2 === 0 ? theme.elevatedClass : ''
                    }`}
                  >
                    <span className="font-mono-tabular text-slate-500">{idx + 1}.</span>
                    <span className="font-mono-tabular font-semibold text-white">
                      {game.moves[idx * 2]}
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-300">
                      {game.moves[idx * 2 + 1] ?? ''}
                    </span>
                  </div>
                ))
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
          whiteRating={game.white.rating}
          blackRating={game.black.rating}
          whiteRatingDelta={ended.whiteRatingDelta}
          blackRatingDelta={ended.blackRatingDelta}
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
