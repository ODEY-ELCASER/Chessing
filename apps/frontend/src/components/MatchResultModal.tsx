import { Crown, Handshake, Microscope, RotateCcw, Trophy, X } from 'lucide-react';

interface MatchResultModalProps {
  open: boolean;
  result: string | null;
  termination: string | null;
  viewerColor: 'w' | 'b' | null;
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  whiteRatingDelta?: number;
  blackRatingDelta?: number;
  onReview: () => void;
  onPlayAgain?: () => void;
  onExit: () => void;
  onClose: () => void;
}

function formatTerminationTr(termination: string | null): string {
  switch (termination) {
    case 'CHECKMATE':
      return 'Şah Mat!';
    case 'RESIGNATION':
      return 'Terk Edildi';
    case 'TIMEOUT':
      return 'Süre Doldu';
    case 'STALEMATE':
      return 'Pat (Berabere)';
    case 'DRAW_AGREED':
      return 'Anlaşmalı Beraberlik';
    case 'THREEFOLD_REPETITION':
      return 'Üç Konum Tekrarı';
    case 'FIFTY_MOVE_RULE':
      return '50 Hamle Kuralı';
    case 'INSUFFICIENT_MATERIAL':
      return 'Yetersiz Materyal';
    case 'ABANDONED':
      return 'Rakip Bağlantıyı Terk Etti';
    case 'ABORTED':
      return 'Maç İptal Edildi';
    default:
      return termination ?? 'Maç Tamamlandı';
  }
}

export function MatchResultModal({
  open,
  result,
  termination,
  viewerColor,
  whiteName,
  blackName,
  whiteRating,
  blackRating,
  whiteRatingDelta,
  blackRatingDelta,
  onReview,
  onPlayAgain,
  onExit,
  onClose,
}: MatchResultModalProps) {
  if (!open) return null;

  const isDraw = result === '1/2-1/2' || termination === 'ABORTED';
  const whiteWon = result === '1-0';
  const blackWon = result === '0-1';
  const viewerWon =
    (viewerColor === 'w' && whiteWon) || (viewerColor === 'b' && blackWon);
  const viewerLost =
    (viewerColor === 'w' && blackWon) || (viewerColor === 'b' && whiteWon);

  const headline = isDraw
    ? 'Beraberlik'
    : viewerWon
      ? 'Tebrikler, Kazandın!'
      : viewerLost
        ? 'Maçı Kaybettin'
        : whiteWon
          ? 'Beyaz Kazandı'
          : blackWon
            ? 'Siyah Kazandı'
            : 'Maç Sona Erdi';

  const scoreLabel = result === '1/2-1/2' ? '½ - ½' : result === '1-0' ? '1 - 0' : result === '0-1' ? '0 - 1' : '*';

  const formatDelta = (delta?: number) => {
    if (delta === undefined || delta === 0) return null;
    return (
      <span
        className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${
          delta > 0 ? 'bg-[#4ADE80]/20 text-[#4ADE80]' : 'bg-red-500/20 text-red-400'
        }`}
      >
        {delta > 0 ? `+${delta}` : delta}
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Maç Sonucu"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#4ADE80]/40 bg-[#121417] p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Sonuç Ekranını Kapat"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div
          className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
            isDraw
              ? 'bg-amber-500/15 text-amber-300'
              : viewerLost
                ? 'bg-red-500/15 text-red-400'
                : 'bg-[#4ADE80]/15 text-[#4ADE80]'
          }`}
        >
          {isDraw ? (
            <Handshake className="h-7 w-7" />
          ) : viewerLost ? (
            <Crown className="h-7 w-7" />
          ) : (
            <Trophy className="h-7 w-7" />
          )}
        </div>

        <div className="text-xs font-bold uppercase tracking-wider text-[#4ADE80]">
          {formatTerminationTr(termination)}
        </div>
        <h2 className="mt-1 text-2xl font-extrabold text-white">{headline}</h2>
        <div className="font-mono-tabular mt-2 inline-block rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-1.5 text-lg font-extrabold text-zinc-100">
          {scoreLabel}
        </div>

        {/* Player Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 text-left">
          <div
            className={`rounded-xl border p-3 ${
              whiteWon ? 'border-[#4ADE80]/60 bg-[#1B3B28]/35' : 'border-zinc-800 bg-zinc-900/60'
            }`}
          >
            <div className="text-[11px] font-semibold text-zinc-400">♔ Beyaz</div>
            <div className="mt-0.5 truncate text-sm font-bold text-white">{whiteName}</div>
            <div className="font-mono-tabular mt-1 text-xs text-zinc-300">
              {whiteRating ?? 1200}
              {formatDelta(whiteRatingDelta)}
            </div>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              blackWon ? 'border-[#4ADE80]/60 bg-[#1B3B28]/35' : 'border-zinc-800 bg-zinc-900/60'
            }`}
          >
            <div className="text-[11px] font-semibold text-zinc-400">♚ Siyah</div>
            <div className="mt-0.5 truncate text-sm font-bold text-white">{blackName}</div>
            <div className="font-mono-tabular mt-1 text-xs text-zinc-300">
              {blackRating ?? 1200}
              {formatDelta(blackRatingDelta)}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onReview}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4ADE80] py-3 text-sm font-bold text-[#05140A] transition hover:bg-[#86EFAC]"
          >
            <Microscope className="h-4 w-4" />
            Maçı İncele (Stockfish Analiz)
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            {onPlayAgain ? (
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-white hover:border-[#4ADE80]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tekrar Oyna
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-white hover:border-[#4ADE80]"
              >
                Lobiye Dön
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 text-xs font-semibold text-zinc-300 hover:text-white"
            >
              Tahtayı Gör
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
