import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Chess, type Square } from 'chess.js';
import type { PromotionPiece } from '@chessing/shared';
import { Box, Camera, Cpu, EyeOff, Globe, Palette, Settings, Volume2, VolumeX, X } from 'lucide-react';
import {
  BOARD_THEME_LIST,
  PIECE_SETS,
  useBoardStyles,
} from '../lib/board-styles.ts';
import { useFocusMode } from '../lib/chess-material.ts';
import { LANGUAGES, useI18n } from '../lib/i18n.tsx';
import { getPremoveTargets } from '../lib/premove.ts';
import { isSoundMuted, playChessSound, setSoundMuted } from '../lib/sound.ts';
import type { BoardArrow, CameraPreset } from './ChessBoard3D.tsx';
import { ChessPieceSvg } from './ChessPieceSvg.tsx';

const ChessBoard3D = lazy(() =>
  import('./ChessBoard3D.tsx').then((m) => ({ default: m.ChessBoard3D })),
);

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

interface ChessBoardInteractiveProps {
  fen: string;
  playerColor: 'w' | 'b' | null;
  interactive: boolean;
  allowPremove?: boolean;
  lastMove?: { from: Square; to: Square } | null;
  onMove: (move: { from: Square; to: Square; promotion?: PromotionPiece }) => void;
  /** Show the Focus Mode toggle inside the settings menu (live PvP games only) */
  showFocusModeToggle?: boolean;
}

function squareToBoardPercent(
  sq: Square,
  flipped: boolean,
): { x: number; y: number } {
  const file = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]) - 1;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return {
    x: col * 100 + 50,
    y: row * 100 + 50,
  };
}

export const ChessBoardInteractive = memo(function ChessBoardInteractive({
  fen,
  playerColor,
  interactive,
  allowPremove = false,
  lastMove,
  onMove,
  showFocusModeToggle = false,
}: ChessBoardInteractiveProps) {
  const { lang, setLang, t } = useI18n();
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [queuedPremove, setQueuedPremove] = useState<{
    from: Square;
    to: Square;
    promotion?: PromotionPiece;
  } | null>(null);
  const [markedSquares, setMarkedSquares] = useState<Set<Square>>(() => new Set());
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(
    playerColor === 'b' ? 'black' : 'white',
  );
  useEffect(() => {
    setCameraPreset(playerColor === 'b' ? 'black' : 'white');
  }, [playerColor]);
  const [performanceMode, setPerformanceMode] = useState(false);
  const [use2DFallback, setUse2DFallback] = useState(true);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const [focusMode, setFocusMode] = useFocusMode();

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: globalThis.MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);
  const { pieceSet, boardTheme, setPieceSet, setBoardTheme } = useBoardStyles();

  // 2D Drag & right-click pointer state
  const board2DRef = useRef<HTMLDivElement | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const dragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [drag2D, setDrag2D] = useState<{
    from: Square;
    pieceType: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
    color: 'w' | 'b';
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const rightDown2DRef = useRef<Square | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turn = chess.turn();
  const isPremoveMode = allowPremove && playerColor !== null && turn !== playerColor;
  const canInteractNow = interactive && (!playerColor || turn === playerColor);

  // Execute queued premove immediately once it becomes the player's turn
  useEffect(() => {
    if (!queuedPremove || !interactive || !playerColor || turn !== playerColor) return;

    const premoveToRun = queuedPremove;
    setQueuedPremove(null);
    setSelectedSquare(null);

    try {
      const check = new Chess(fen);
      const legal = check.move(premoveToRun);
      if (legal) {
        onMove(premoveToRun);
      }
    } catch {
      // Premove became illegal after opponent move; ignore silently
    }
  }, [fen, turn, interactive, playerColor, queuedPremove, onMove]);

  const targetSquares = useMemo(() => {
    if (!selectedSquare) return new Set<Square>();
    if (canInteractNow) {
      const moves = chess.moves({ square: selectedSquare, verbose: true });
      return new Set(moves.map((m) => m.to));
    }
    if (isPremoveMode && playerColor) {
      return getPremoveTargets(fen, selectedSquare, playerColor);
    }
    return new Set<Square>();
  }, [chess, fen, selectedSquare, canInteractNow, isPremoveMode, playerColor]);

  function clearAnnotations() {
    setMarkedSquares((prev) => (prev.size === 0 ? prev : new Set()));
    setArrows((prev) => (prev.length === 0 ? prev : []));
  }

  function toggleMarkedSquare(sq: Square) {
    setQueuedPremove(null);
    setMarkedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(sq)) next.delete(sq);
      else next.add(sq);
      return next;
    });
  }

  function toggleArrow(from: Square, to: Square) {
    setQueuedPremove(null);
    setArrows((prev) => {
      const idx = prev.findIndex((a) => a.from === from && a.to === to);
      if (idx >= 0) {
        return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
      }
      return [...prev, { from, to }];
    });
  }

  function tryCommitMoveOrPremove(from: Square, to: Square): boolean {
    if (from === to) return false;

    if (canInteractNow) {
      const moves = chess.moves({ square: from, verbose: true });
      const matching = moves.find((m) => m.to === to);
      if (!matching) return false;

      const piece = chess.get(from);
      const targetRank = to[1];
      const isPromotion =
        piece?.type === 'p' &&
        ((piece.color === 'w' && targetRank === '8') ||
          (piece.color === 'b' && targetRank === '1'));

      if (isPromotion) {
        setPendingPromotion({ from, to });
      } else {
        onMove({ from, to });
      }
      setSelectedSquare(null);
      return true;
    }

    if (isPremoveMode && playerColor) {
      const premoveTargets = getPremoveTargets(fen, from, playerColor);
      if (!premoveTargets.has(to)) return false;

      const piece = chess.get(from);
      const targetRank = to[1];
      const isPromotion =
        piece?.type === 'p' &&
        ((piece.color === 'w' && targetRank === '8') ||
          (piece.color === 'b' && targetRank === '1'));

      setQueuedPremove({
        from,
        to,
        ...(isPromotion ? { promotion: 'q' } : {}),
      });
      playChessSound('premove');
      setSelectedSquare(null);
      return true;
    }

    return false;
  }

  function canDragSquare(sq: Square): boolean {
    if (!canInteractNow && !isPremoveMode) return false;
    const piece = chess.get(sq);
    if (!piece) return false;
    if (canInteractNow) {
      return !playerColor || piece.color === turn;
    }
    return Boolean(isPremoveMode && playerColor && piece.color === playerColor);
  }

  function handleSquareClick(sq: Square) {
    clearAnnotations();
    if (!canInteractNow && !isPremoveMode) return;

    if (selectedSquare && targetSquares.has(sq)) {
      if (tryCommitMoveOrPremove(selectedSquare, sq)) {
        return;
      }
    }

    const clickedPiece = chess.get(sq);
    const ownsPiece = canInteractNow
      ? clickedPiece && clickedPiece.color === turn && (!playerColor || clickedPiece.color === playerColor)
      : isPremoveMode && playerColor && clickedPiece && clickedPiece.color === playerColor;

    if (ownsPiece) {
      if (queuedPremove && queuedPremove.from === sq) {
        setQueuedPremove(null);
      }
      setSelectedSquare(sq === selectedSquare ? null : sq);
    } else {
      setSelectedSquare(null);
      if (isPremoveMode) setQueuedPremove(null);
    }
  }

  function handleSquareDrop(from: Square, to: Square) {
    clearAnnotations();
    tryCommitMoveOrPremove(from, to);
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }

  const show2D = use2DFallback;
  const board = useMemo(() => chess.board(), [chess]);
  const flipped = cameraPreset === 'black';

  function get2DSquareFromClient(clientX: number, clientY: number): Square | null {
    const el = board2DRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    const r = flipped ? 7 - row : row;
    const c = flipped ? 7 - col : col;
    return `${String.fromCharCode(97 + c)}${8 - r}` as Square;
  }

  function handle2DPointerDown(e: PointerEvent<HTMLDivElement>) {
    const sq = get2DSquareFromClient(e.clientX, e.clientY);
    if (!sq) return;

    if (e.button === 2) {
      rightDown2DRef.current = sq;
      return;
    }

    if (e.button !== 0) return;

    const cell = chess.get(sq);
    if (cell && canDragSquare(sq)) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      dragPosRef.current = { x: e.clientX, y: e.clientY };
      setDrag2D({
        from: sq,
        pieceType: cell.type,
        color: cell.color,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
      });
      return;
    }

    handleSquareClick(sq);
  }

  function handle2DPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag2D) return;
    dragPosRef.current = { x: e.clientX, y: e.clientY };
    if (dragGhostRef.current) {
      dragGhostRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
    }
    if (!drag2D.active) {
      const moved = Math.hypot(e.clientX - drag2D.startX, e.clientY - drag2D.startY);
      if (moved > 6) {
        setDrag2D((prev) => (prev && !prev.active ? { ...prev, active: true } : prev));
      }
    }
  }

  function handle2DPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (e.button === 2) {
      const upSq = get2DSquareFromClient(e.clientX, e.clientY);
      const downSq = rightDown2DRef.current;
      rightDown2DRef.current = null;
      if (downSq && upSq) {
        if (downSq === upSq) toggleMarkedSquare(upSq);
        else toggleArrow(downSq, upSq);
      }
      return;
    }

    if (e.button !== 0 || !drag2D) return;

    const currentDrag = drag2D;
    setDrag2D(null);
    const targetSq = get2DSquareFromClient(e.clientX, e.clientY);

    if (currentDrag.active && targetSq && targetSq !== currentDrag.from) {
      clearAnnotations();
      tryCommitMoveOrPremove(currentDrag.from, targetSq);
    } else if (!currentDrag.active) {
      handleSquareClick(currentDrag.from);
    }
  }

  function handle2DContextMenu(e: MouseEvent<HTMLDivElement>) {
    e.preventDefault();
  }

  return (
    <div className="relative space-y-3">
      {/* Top-right Settings Gear: camera, sound, performance, 2D/3D, piece & board style, focus mode */}
      <div className="flex items-center justify-end">
        <div ref={settingsRef} className="relative">
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label={t('settingsTab')}
            aria-expanded={settingsOpen}
            title={t('settingsTab')}
            className={`toggle-squash inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              settingsOpen
                ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-[#10b981] hover:text-white'
            }`}
          >
            <Settings className={`h-4 w-4 transition-transform ${settingsOpen ? 'rotate-90' : ''}`} />
            {t('settingsTab')}
          </button>

          {settingsOpen && (
            <div
              role="dialog"
              aria-label={t('settingsTab')}
              className="animate-menu-origin absolute top-full right-0 z-40 mt-2 max-h-[75vh] w-[min(22rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-2xl border border-slate-700 bg-[#0f172a] p-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                  <Settings className="h-4 w-4 text-[#10b981]" />
                  {t('settingsTab')}
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label={t('closeBtn')}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* View: 2D / 3D */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 p-1">
                <button
                  type="button"
                  onClick={() => setUse2DFallback(true)}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    show2D ? 'bg-[#10b981] text-[#05140A]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setUse2DFallback(false)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-bold transition ${
                    !show2D ? 'bg-[#10b981] text-[#05140A]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  3D
                </button>
              </div>

              {/* Camera / Board orientation */}
              <div>
                <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <Camera className="h-3.5 w-3.5 text-[#10b981]" />
                  {t('camWhite')} / {t('camBlack')}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['white', t('camWhite')],
                      ['black', t('camBlack')],
                      ['free', t('camFree')],
                    ] as const
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={preset === 'free' && show2D}
                      onClick={() => setCameraPreset(preset)}
                      className={`truncate rounded-lg border px-2 py-1.5 font-semibold transition disabled:opacity-40 ${
                        cameraPreset === preset
                          ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles: Sound, Performance, Focus Mode */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="toggle-squash flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 font-semibold text-slate-200 hover:border-slate-500"
                >
                  <span className="inline-flex items-center gap-2">
                    {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-[#10b981]" />}
                    {muted ? t('soundOff') : t('soundOn')}
                  </span>
                  <span className={`h-4 w-7 rounded-full p-0.5 transition ${muted ? 'bg-slate-700' : 'bg-[#10b981]'}`}>
                    <span className={`block h-3 w-3 rounded-full bg-white transition-transform duration-200 ${muted ? '' : 'translate-x-3'}`} />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={show2D}
                  onClick={() => setPerformanceMode((v) => !v)}
                  className="toggle-squash flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-2">
                    <Cpu className={`h-4 w-4 ${performanceMode ? 'text-[#10b981]' : 'text-slate-500'}`} />
                    {t('perfMode')} (3D)
                  </span>
                  <span className={`h-4 w-7 rounded-full p-0.5 transition ${performanceMode ? 'bg-[#10b981]' : 'bg-slate-700'}`}>
                    <span className={`block h-3 w-3 rounded-full bg-white transition-transform duration-200 ${performanceMode ? 'translate-x-3' : ''}`} />
                  </span>
                </button>

                {showFocusModeToggle && (
                  <button
                    type="button"
                    onClick={() => setFocusMode(!focusMode)}
                    aria-pressed={focusMode}
                    className="toggle-squash flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 font-semibold text-slate-200 hover:border-slate-500"
                  >
                    <span className="inline-flex items-center gap-2">
                      <EyeOff className={`h-4 w-4 ${focusMode ? 'text-[#10b981]' : 'text-slate-500'}`} />
                      {t('focusModeBtn')}
                    </span>
                    <span className={`h-4 w-7 rounded-full p-0.5 transition ${focusMode ? 'bg-[#10b981]' : 'bg-slate-700'}`}>
                      <span className={`block h-3 w-3 rounded-full bg-white transition-transform duration-200 ${focusMode ? 'translate-x-3' : ''}`} />
                    </span>
                  </button>
                )}
              </div>

              {/* Language Selector inside In-Match Settings */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <Globe className="h-3.5 w-3.5 text-[#10b981]" />
                  {t('languageLabel')}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setLang(l.code)}
                      className={`toggle-squash truncate rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        lang === l.code
                          ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2D Piece & Board Style */}
              {show2D && (
                <div className="space-y-3 border-t border-slate-800 pt-3">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Palette className="h-3.5 w-3.5 text-[#10b981]" />
                    {t('boardStyleBtn')}
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-slate-400">{t('pieceSetLabel')}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {PIECE_SETS.map((ps) => {
                        const active = pieceSet === ps.id;
                        return (
                          <button
                            key={ps.id}
                            type="button"
                            onClick={() => setPieceSet(ps.id)}
                            className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left font-semibold transition ${
                              active
                                ? 'border-[#10b981] bg-[#10b981]/15 text-white'
                                : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                              style={{ backgroundColor: boardTheme.lightHex }}
                            >
                              <ChessPieceSvg color="w" type="n" pieceSet={ps.id} className="h-5 w-5" />
                            </span>
                            <span className="truncate">{t(ps.labelKey)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-slate-400">{t('boardThemeLabel')}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BOARD_THEME_LIST.map((bt) => {
                        const active = boardTheme.id === bt.id;
                        return (
                          <button
                            key={bt.id}
                            type="button"
                            onClick={() => setBoardTheme(bt.id)}
                            className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left font-semibold transition ${
                              active
                                ? 'border-[#10b981] bg-[#10b981]/15 text-white'
                                : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span className="grid h-5 w-5 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded border border-slate-600">
                              <span style={{ backgroundColor: bt.lightHex }} />
                              <span style={{ backgroundColor: bt.darkHex }} />
                              <span style={{ backgroundColor: bt.darkHex }} />
                              <span style={{ backgroundColor: bt.lightHex }} />
                            </span>
                            <span className="truncate">{t(bt.labelKey)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Premove Indicator Banner */}
      {queuedPremove && (
        <div className="flex items-center justify-between rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-300">
          <span>
            {t('premoveReady')}{' '}
            <strong dir="ltr" className="font-mono-tabular">
              {queuedPremove.from} → {queuedPremove.to}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setQueuedPremove(null)}
            className="rounded-md bg-sky-400/20 px-2 py-0.5 text-[11px] font-bold text-sky-200 hover:bg-sky-400/30"
          >
            {t('cancelBtn')}
          </button>
        </div>
      )}

      {/* 3D WebGL Board or 2D Interactive Board (always LTR coordinate space) */}
      <div dir="ltr">
      {!show2D ? (
        <Suspense
          fallback={
            <div className="flex h-[460px] w-full animate-pulse items-center justify-center rounded-2xl border border-slate-700 bg-[#0f172a] text-xs font-semibold text-slate-400 sm:h-[560px]">
              3D...
            </div>
          }
        >
          <ChessBoard3D
            fen={fen}
            selectedSquare={selectedSquare}
            legalTargets={targetSquares}
            lastMove={lastMove}
            premove={queuedPremove}
            markedSquares={markedSquares}
            arrows={arrows}
            cameraPreset={cameraPreset}
            performanceMode={performanceMode}
            canDragSquare={canDragSquare}
            onSquareClick={handleSquareClick}
            onSquareDrop={handleSquareDrop}
            onRightClickSquare={toggleMarkedSquare}
            onRightArrow={toggleArrow}
            onWebGLError={() => setUse2DFallback(true)}
          />
        </Suspense>
      ) : (
        <div
          ref={board2DRef}
          onPointerDown={handle2DPointerDown}
          onPointerMove={handle2DPointerMove}
          onPointerUp={handle2DPointerUp}
          onContextMenu={handle2DContextMenu}
          className="relative mx-auto grid aspect-square w-full max-w-[640px] touch-none grid-cols-8 grid-rows-8 overflow-hidden rounded-2xl border border-slate-700 shadow-2xl select-none"
        >
          {Array.from({ length: 64 }).map((_, idx) => {
            const r = flipped ? 7 - Math.floor(idx / 8) : Math.floor(idx / 8);
            const c = flipped ? 7 - (idx % 8) : idx % 8;
            const sq = `${String.fromCharCode(97 + c)}${8 - r}` as Square;
            const cell = board[r]?.[c];
            const isLight = (r + c) % 2 === 0;
            const isSel = selectedSquare === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isPremove = queuedPremove && (queuedPremove.from === sq || queuedPremove.to === sq);
            const isMarked = markedSquares.has(sq);
            const isLeg = targetSquares.has(sq);
            const isDraggedSource = drag2D?.active && drag2D.from === sq;
            const visualRow = Math.floor(idx / 8);
            const visualCol = idx % 8;
            const showRankLabel = visualCol === 0;
            const showFileLabel = visualRow === 7;
            const squareBg = isPremove
              ? 'rgba(56, 189, 248, 0.55)'
              : isMarked
                ? 'rgba(249, 115, 22, 0.65)'
                : isSel
                  ? 'rgba(16, 185, 129, 0.55)'
                  : isLast
                    ? isLight
                      ? 'rgba(234, 179, 8, 0.45)'
                      : 'rgba(161, 98, 7, 0.6)'
                    : isLight
                      ? boardTheme.lightHex
                      : boardTheme.darkHex;

            return (
              <button
                key={sq}
                type="button"
                aria-label={sq}
                style={{ backgroundColor: squareBg }}
                className="relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden"
              >
                {showRankLabel && (
                  <span
                    className="pointer-events-none absolute top-0.5 left-1 text-[10px] leading-none font-bold"
                    style={{ color: isLight ? boardTheme.coordOnLight : boardTheme.coordOnDark }}
                  >
                    {sq[1]}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className="pointer-events-none absolute right-1 bottom-0.5 text-[10px] leading-none font-bold"
                    style={{ color: isLight ? boardTheme.coordOnLight : boardTheme.coordOnDark }}
                  >
                    {sq[0]}
                  </span>
                )}
                {isLeg && (
                  <span
                    className={`pointer-events-none absolute h-4 w-4 rounded-full ${
                      isPremoveMode ? 'bg-sky-400/80' : 'bg-[#10b981]/80'
                    }`}
                  />
                )}
                {cell && !isDraggedSource && (
                  <ChessPieceSvg color={cell.color} type={cell.type} pieceSet={pieceSet} />
                )}
              </button>
            );
          })}

          {/* 2D SVG Tactical Right-Click Arrows */}
          {arrows.length > 0 && (
            <svg
              viewBox="0 0 800 800"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <marker
                  id="chessing-arrow-head"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.7"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="rgba(249, 115, 22, 0.88)" />
                </marker>
              </defs>
              {arrows.map((arrow) => {
                const start = squareToBoardPercent(arrow.from, flipped);
                const end = squareToBoardPercent(arrow.to, flipped);
                const dx = end.x - start.x;
                const dy = end.y - start.y;
                const len = Math.hypot(dx, dy);
                if (len < 10) return null;
                const shorten = 22;
                const ex = end.x - (dx / len) * shorten;
                const ey = end.y - (dy / len) * shorten;
                return (
                  <line
                    key={`${arrow.from}-${arrow.to}`}
                    x1={start.x}
                    y1={start.y}
                    x2={ex}
                    y2={ey}
                    stroke="rgba(249, 115, 22, 0.88)"
                    strokeWidth="16"
                    strokeLinecap="round"
                    markerEnd="url(#chessing-arrow-head)"
                  />
                );
              })}
            </svg>
          )}
        </div>
      )}
      </div>

      {/* Floating dragged piece ghost for 2D Drag & Drop */}
      {drag2D?.active && (
        <div
          ref={dragGhostRef}
          className="pointer-events-none fixed top-0 left-0 z-50 will-change-transform select-none"
          style={{
            transform: `translate3d(${dragPosRef.current.x}px, ${dragPosRef.current.y}px, 0) translate(-50%, -50%)`,
          }}
        >
          <ChessPieceSvg
            color={drag2D.color}
            type={drag2D.pieceType}
            pieceSet={pieceSet}
            className="h-14 w-14"
          />
        </div>
      )}

      {/* Pawn Promotion Picker Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border border-[#4ADE80]/40 bg-[#121417] p-6 text-center shadow-2xl">
            <h3 className="mb-4 text-sm font-bold text-white">{t('choosePromotion')}</h3>
            <div className="flex gap-3">
              {(
                [
                  ['q', t('pieceQueen'), '♕'],
                  ['r', t('pieceRook'), '♖'],
                  ['b', t('pieceBishop'), '♗'],
                  ['n', t('pieceKnight'), '♘'],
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
});
