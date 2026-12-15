import { Chess } from 'chess.js';
import { useI18n } from '../lib/i18n.tsx';

const UNICODE_PIECES: Record<string, string> = {
  wp: '♙',
  wn: '♘',
  wb: '♗',
  wr: '♖',
  wq: '♕',
  wk: '♔',
  bp: '♟',
  bn: '♞',
  bb: '♝',
  br: '♜',
  bq: '♛',
  bk: '♚',
};

interface MiniChessBoard2DProps {
  fen: string;
  sizePx?: number;
}

/**
 * Compact read-only 2D chessboard rendering a FEN snapshot (e.g. final checkmate position).
 */
export function MiniChessBoard2D({ fen, sizePx = 128 }: MiniChessBoard2DProps) {
  const { t } = useI18n();
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    chess = new Chess();
  }

  const board = chess.board();
  const inCheck = chess.inCheck();
  const turn = chess.turn();

  return (
    <div
      dir="ltr"
      className="grid shrink-0 grid-cols-8 grid-rows-8 overflow-hidden rounded-lg border border-zinc-700/80 shadow-md select-none"
      style={{ width: sizePx, height: sizePx }}
      aria-label={t('board2dAria')}
    >
      {board.flatMap((row, r) =>
        row.map((cell, c) => {
          const isLight = (r + c) % 2 === 0;
          const isCheckedKing = inCheck && cell?.type === 'k' && cell.color === turn;
          const glyph = cell ? UNICODE_PIECES[`${cell.color}${cell.type}`] : null;

          return (
            <div
              key={`${r}-${c}`}
              className={`flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden leading-none ${
                isCheckedKing
                  ? 'bg-[#ef4444]'
                  : isLight
                    ? 'bg-[#eeeed2]'
                    : 'bg-[#769656]'
              }`}
              style={{ fontSize: Math.max(9, Math.round(sizePx / 10.5)) }}
            >
              {glyph && (
                <span
                  className={
                    cell!.color === 'w'
                      ? 'text-white [text-shadow:0_1px_2px_rgba(15,23,42,0.95),0_0_1px_#0f172a]'
                      : 'text-slate-950 drop-shadow-[0_0.5px_0.5px_rgba(255,255,255,0.35)]'
                  }
                >
                  {glyph}
                </span>
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
