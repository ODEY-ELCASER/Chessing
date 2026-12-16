import { Crown, Handshake, Microscope, RotateCcw, Trophy, X } from 'lucide-react';
import { useI18n, type TranslationKey } from '../lib/i18n.tsx';
import { MiniChessBoard2D } from './MiniChessBoard2D.tsx';

interface MatchResultModalProps {
  open: boolean;
  result: string | null;
  termination: string | null;
  viewerColor: 'w' | 'b' | null;
  whiteName: string;
  blackName: string;
  whiteAvatarUrl?: string | null;
  blackAvatarUrl?: string | null;
  whiteRating?: number;
  blackRating?: number;
  whiteRatingDelta?: number;
  blackRatingDelta?: number;
  finalFen?: string;
  onReview: () => void;
  onPlayAgain?: () => void;
  onExit: () => void;
  onClose: () => void;
}

function terminationKey(termination: string | null): TranslationKey | null {
  switch (termination) {
    case 'CHECKMATE':
      return 'termCheckmate';
    case 'RESIGNATION':
      return 'termResignation';
    case 'TIMEOUT':
      return 'termTimeout';
    case 'STALEMATE':
      return 'termStalemate';
    case 'DRAW_AGREED':
      return 'termDrawAgreed';
    case 'THREEFOLD_REPETITION':
      return 'termThreefold';
    case 'FIFTY_MOVE_RULE':
      return 'termFiftyMove';
    case 'INSUFFICIENT_MATERIAL':
      return 'termInsufficient';
    case 'ABANDONED':
      return 'termAbandoned';
    case 'ABORTED':
      return 'termAborted';
    default:
      return null;
  }
}

function PlayerAvatar({
  name,
  avatarUrl,
  isWhite,
  isWinner,
}: {
  name: string;
  avatarUrl?: string | null;
  isWhite: boolean;
  isWinner: boolean;
}) {
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <div
      className={`relative mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 ${
        isWinner
          ? 'border-[#10b981] shadow-[0_0_16px_rgba(16,185,129,0.35)]'
          : isWhite
            ? 'border-slate-300/60'
            : 'border-slate-600'
      } ${isWhite ? 'bg-slate-100 text-slate-900' : 'bg-slate-800 text-slate-100'}`}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span className="text-lg font-extrabold">{initial}</span>
      )}
    </div>
  );
}

export function MatchResultModal({
  open,
  result,
  termination,
  viewerColor,
  whiteName,
  blackName,
  whiteAvatarUrl,
  blackAvatarUrl,
  whiteRating,
  blackRating,
  whiteRatingDelta,
  blackRatingDelta,
  finalFen,
  onReview,
  onPlayAgain,
  onExit,
  onClose,
}: MatchResultModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  const isDraw = result === '1/2-1/2' || termination === 'ABORTED';
  const whiteWon = result === '1-0';
  const blackWon = result === '0-1';
  const viewerWon =
    (viewerColor === 'w' && whiteWon) || (viewerColor === 'b' && blackWon);
  const viewerLost =
    (viewerColor === 'w' && blackWon) || (viewerColor === 'b' && whiteWon);

  const headline = isDraw
    ? t('drawText')
    : viewerWon
      ? t('resultYouWon')
      : viewerLost
        ? t('resultYouLost')
        : whiteWon
          ? t('resultWhiteWon')
          : blackWon
            ? t('resultBlackWon')
            : t('matchEnded');

  const termKey = terminationKey(termination);
  const terminationText = termKey ? t(termKey) : (termination ?? t('termCompleted'));

  const whiteScore = whiteWon ? '1' : isDraw ? '½' : blackWon ? '0' : '–';
  const blackScore = blackWon ? '1' : isDraw ? '½' : whiteWon ? '0' : '–';

  const renderLiveRating = (rating?: number, delta?: number) => {
    const base = rating ?? 1200;
    const d = delta ?? 0;
    const updated = base + d;
    return (
      <div className="font-mono-tabular mt-1.5 flex items-center justify-center gap-1.5 text-xs">
        <span className="font-bold text-slate-200">{updated}</span>
        {delta !== undefined && delta !== 0 && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
              delta > 0
                ? 'bg-[#10b981]/20 text-[#10b981]'
                : 'bg-red-500/20 text-red-400'
            }`}
          >
            {delta > 0 ? `+${delta}` : delta}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('matchEnded')}
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-[#10b981]/40 bg-[#0f172a] p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('closeBtn')}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div
          className={`mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl ${
            isDraw
              ? 'bg-amber-500/15 text-amber-300'
              : viewerLost
                ? 'bg-red-500/15 text-red-400'
                : 'bg-[#10b981]/15 text-[#10b981]'
          }`}
        >
          {isDraw ? (
            <Handshake className="h-6 w-6" />
          ) : viewerLost ? (
            <Crown className="h-6 w-6" />
          ) : (
            <Trophy className="h-6 w-6" />
          )}
        </div>

        <div className="text-[11px] font-bold uppercase tracking-wider text-[#10b981]">
          {terminationText}
        </div>
        <h2 className="mt-0.5 text-2xl font-extrabold text-white">{headline}</h2>

        {/* Two-Player VS Card: Avatars + Names + Score + Live ELO Delta */}
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-slate-700/80 bg-[#1e293b] p-4">
          {/* White Player */}
          <div className="min-w-0 text-center">
            <PlayerAvatar
              name={whiteName}
              avatarUrl={whiteAvatarUrl}
              isWhite={true}
              isWinner={whiteWon}
            />
            <div className="mt-2 truncate text-sm font-bold text-white">{whiteName}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('whiteSideLabel')}
            </div>
            {renderLiveRating(whiteRating, whiteRatingDelta)}
          </div>

          {/* Center Score */}
          <div
            dir="ltr"
            className="flex flex-col items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2"
          >
            <div className="font-mono-tabular flex items-center gap-2 text-xl font-black text-white">
              <span className={whiteWon ? 'text-[#10b981]' : 'text-slate-300'}>{whiteScore}</span>
              <span className="text-slate-600">:</span>
              <span className={blackWon ? 'text-[#10b981]' : 'text-slate-300'}>{blackScore}</span>
            </div>
          </div>

          {/* Black Player */}
          <div className="min-w-0 text-center">
            <PlayerAvatar
              name={blackName}
              avatarUrl={blackAvatarUrl}
              isWhite={false}
              isWinner={blackWon}
            />
            <div className="mt-2 truncate text-sm font-bold text-white">{blackName}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {t('blackSideLabel')}
            </div>
            {renderLiveRating(blackRating, blackRatingDelta)}
          </div>
        </div>

        {/* Final Position 2D Preview */}
        {finalFen && (
          <div className="mt-4 flex justify-center">
            <div className="rounded-xl border border-slate-700 bg-[#1e293b] p-2 shadow-inner">
              <MiniChessBoard2D fen={finalFen} sizePx={136} />
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onReview}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10b981] py-3 text-sm font-extrabold text-[#05140A] transition hover:bg-[#34d399]"
          >
            <Microscope className="h-4 w-4" />
            {t('reviewWithStockfish')}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            {onPlayAgain ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#1e293b] py-2.5 text-xs font-bold text-white transition hover:border-[#10b981]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('playAgainBtn')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#1e293b] py-2.5 text-xs font-bold text-white transition hover:border-[#10b981]"
              >
                {t('backToLobby')}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-800 bg-[#0f172a] py-2.5 text-xs font-semibold text-slate-300 hover:border-slate-600 hover:text-white"
            >
              {t('viewBoardBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
