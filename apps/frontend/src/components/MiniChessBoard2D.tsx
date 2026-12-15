import { Chess } from 'chess.js';
import { useBoardStyles } from '../lib/board-styles.ts';
import { useI18n } from '../lib/i18n.tsx';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';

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
  const { pieceSet, boardTheme } = useBoardStyles();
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

          return (
            <div
              key={`${r}-${c}`}
              className="flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden leading-none"
              style={{
                backgroundColor: isCheckedKing
                  ? '#ef4444'
                  : isLight
                    ? boardTheme.lightHex
                    : boardTheme.darkHex,
              }}
            >
              {cell && (
                <ChessPieceSvg
                  color={cell.color}
                  type={cell.type}
                  pieceSet={pieceSet}
                  className="h-[86%] w-[86%]"
                />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
