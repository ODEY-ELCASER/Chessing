import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { PromotionPiece } from '@chessing/shared';
import { Camera, Cpu } from 'lucide-react';
import { ChessBoard3D, type CameraPreset } from './ChessBoard3D.tsx';

const UNICODE_PIECES: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

interface ChessBoardInteractiveProps {
  fen: string;
  playerColor: 'w' | 'b' | null;
  interactive: boolean;
  lastMove?: { from: Square; to: Square } | null;
  onMove: (move: { from: Square; to: Square; promotion?: PromotionPiece }) => void;
}

export function ChessBoardInteractive({
  fen,
  playerColor,
  interactive,
  lastMove,
  onMove,
}: ChessBoardInteractiveProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(
    playerColor === 'b' ? 'black' : 'white',
  );
  const [performanceMode, setPerformanceMode] = useState(false);
  const [use2DFallback, setUse2DFallback] = useState(false);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !interactive) return new Set<Square>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selectedSquare, interactive]);

  function handleSquareClick(sq: Square) {
    if (!interactive) return;

    const turn = chess.turn();
    if (playerColor && turn !== playerColor) return;

    if (selectedSquare && legalTargets.has(sq)) {
      const piece = chess.get(selectedSquare);
      const targetRank = sq[1];
      const isPromotion =
        piece?.type === 'p' &&
        ((piece.color === 'w' && targetRank === '8') ||
          (piece.color === 'b' && targetRank === '1'));

      if (isPromotion) {
        setPendingPromotion({ from: selectedSquare, to: sq });
      } else {
        onMove({ from: selectedSquare, to: sq });
      }
      setSelectedSquare(null);
      return;
    }

    const clickedPiece = chess.get(sq);
    if (clickedPiece && clickedPiece.color === turn && (!playerColor || clickedPiece.color === playerColor)) {
      setSelectedSquare(sq === selectedSquare ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  }

  const show2D = use2DFallback;
  const board = chess.board();
  const flipped = cameraPreset === 'black';

  return (
    <div className="relative space-y-3">
      {/* Camera & Performance Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/90 p-1">
          <Camera className="ml-2 h-3.5 w-3.5 text-[#4ADE80]" />
          {(
            [
              ['white', 'Beyaz Açısı'],
              ['black', 'Siyah Açısı'],
              ['free', 'Serbest 3D'],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                cameraPreset === preset
                  ? 'bg-[#4ADE80] text-[#05140A]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPerformanceMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
              performanceMode
                ? 'border-[#4ADE80] bg-[#1B3B28]/60 text-[#4ADE80]'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {performanceMode ? 'Performans Modu: Açık' : 'Performans Modu'}
          </button>

          <button
            type="button"
            onClick={() => setUse2DFallback((v) => !v)}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-300 hover:border-[#4ADE80]"
          >
            {show2D ? '3D Görünüme Geç' : '2D Görünüm'}
          </button>
        </div>
      </div>

      {/* 3D WebGL Board or 2D Interactive Fallback */}
      {!show2D ? (
        <ChessBoard3D
          fen={fen}
          selectedSquare={selectedSquare}
          legalTargets={legalTargets}
          lastMove={lastMove}
          cameraPreset={cameraPreset}
          performanceMode={performanceMode}
          onSquareClick={handleSquareClick}
          onWebGLError={() => setUse2DFallback(true)}
        />
      ) : (
        <div className="mx-auto grid aspect-square w-full max-w-[560px] grid-cols-8 grid-rows-8 overflow-hidden rounded-2xl border border-zinc-800 select-none">
          {Array.from({ length: 64 }).map((_, idx) => {
            const r = flipped ? 7 - Math.floor(idx / 8) : Math.floor(idx / 8);
            const c = flipped ? 7 - (idx % 8) : idx % 8;
            const sq = `${String.fromCharCode(97 + c)}${8 - r}` as Square;
            const cell = board[r]?.[c];
            const isLight = (r + c) % 2 === 0;
            const isSel = selectedSquare === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isLeg = legalTargets.has(sq);
            const glyph = cell ? UNICODE_PIECES[`${cell.color}${cell.type}`] : null;

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                className={`relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden text-[clamp(1.35rem,5vw,2.25rem)] leading-none ${
                  isSel
                    ? 'bg-[#4ADE80]/60'
                    : isLast
                      ? isLight
                        ? 'bg-[#EAB308]/45'
                        : 'bg-[#A16207]/60'
                      : isLight
                        ? 'bg-[#D4D8DD]'
                        : 'bg-[#2C4A3B]'
                }`}
              >
                {isLeg && (
                  <span className="pointer-events-none absolute h-4 w-4 rounded-full bg-[#4ADE80]/80" />
                )}
                {glyph && (
                  <span
                    className={
                      cell!.color === 'w'
                        ? 'relative leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]'
                        : 'relative leading-none text-zinc-950'
                    }
                  >
                    {glyph}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Pawn Promotion Picker Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border border-[#4ADE80]/40 bg-[#121417] p-6 text-center shadow-2xl">
            <h3 className="mb-4 text-sm font-bold text-white">Piyon Terfisi Seç</h3>
            <div className="flex gap-3">
              {(
                [
                  ['q', 'Vezir', '♕'],
                  ['r', 'Kale', '♖'],
                  ['b', 'Fil', '♗'],
                  ['n', 'At', '♘'],
                ] as const
              ).map(([piece, label, icon]) => (
                <button
                  key={piece}
                  type="button"
                  onClick={() => {
                    onMove({ ...pendingPromotion, promotion: piece });
                    setPendingPromotion(null);
                  }}
                  className="flex flex-col items-center rounded-xl bg-[#4ADE80] px-4 py-3 text-[#05140A] transition hover:bg-[#86EFAC]"
                >
                  <span className="text-2xl">{icon}</span>
                  <span className="mt-1 text-xs font-bold">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
