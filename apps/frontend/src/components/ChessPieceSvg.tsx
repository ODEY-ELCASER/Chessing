import type { PieceSetId } from '../lib/board-styles.ts';

interface ChessPieceSvgProps {
  color: 'w' | 'b';
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  pieceSet?: PieceSetId;
  className?: string;
}

/**
 * Multi-style 2D SVG chess pieces:
 * - staunton: classic tournament outline pieces
 * - neo: clean modern flat geometric silhouettes
 * - royal: warm ivory & gilded obsidian with gold/cream accents
 * - minimal: ultra-clean high-contrast bullet-ready glyphs
 */
export function ChessPieceSvg({
  color,
  type,
  pieceSet = 'staunton',
  className = 'h-[82%] w-[82%]',
}: ChessPieceSvgProps) {
  const isWhite = color === 'w';

  if (pieceSet === 'minimal') {
    const bg = isWhite ? '#f8fafc' : '#0f172a';
    const fg = isWhite ? '#0f172a' : '#f8fafc';
    const ring = isWhite ? '#334155' : '#94a3b8';
    const glyphMap: Record<typeof type, string> = {
      p: '♟',
      r: '♜',
      n: '♞',
      b: '♝',
      q: '♛',
      k: '♚',
    };
    return (
      <svg
        viewBox="0 0 45 45"
        className={`pointer-events-none select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)] ${className}`}
        aria-hidden="true"
      >
        <circle cx="22.5" cy="22.5" r="17.5" fill={bg} stroke={ring} strokeWidth="2.2" />
        <text
          x="22.5"
          y="29.5"
          textAnchor="middle"
          fontSize="21"
          fontWeight="700"
          fill={fg}
        >
          {glyphMap[type]}
        </text>
      </svg>
    );
  }

  const palette =
    pieceSet === 'glass'
      ? {
          fill: isWhite ? 'url(#chessing-glass-w)' : 'url(#chessing-glass-b)',
          stroke: isWhite ? '#64748b' : '#cbd5e1',
          innerStroke: isWhite ? '#ffffff' : '#94a3b8',
          strokeWidth: 1.5,
        }
      : pieceSet === 'royal'
      ? {
          fill: isWhite ? '#fef3c7' : '#292524',
          stroke: isWhite ? '#78350f' : '#fbbf24',
          innerStroke: isWhite ? '#92400e' : '#f59e0b',
          strokeWidth: 1.85,
        }
      : pieceSet === 'neo'
        ? {
            fill: isWhite ? '#f8fafc' : '#1e293b',
            stroke: isWhite ? '#334155' : '#020617',
            innerStroke: isWhite ? '#64748b' : '#cbd5e1',
            strokeWidth: 1.15,
          }
        : {
            fill: isWhite ? '#ffffff' : '#1e293b',
            stroke: isWhite ? '#0f172a' : '#020617',
            innerStroke: isWhite ? '#0f172a' : '#e2e8f0',
            strokeWidth: 1.75,
          };

  const { fill, stroke, innerStroke, strokeWidth } = palette;

  if (pieceSet === 'neo') {
    return (
      <svg
        viewBox="0 0 45 45"
        className={`pointer-events-none select-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.3)] ${className}`}
        aria-hidden="true"
      >
        {type === 'p' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth}>
            <circle cx="22.5" cy="14" r="5" />
            <path d="M16 21h13l3.5 16h-20z" strokeLinejoin="round" />
            <rect x="11" y="36" width="23" height="3.5" rx="1.5" />
          </g>
        )}
        {type === 'r' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
            <path d="M12 10h4v4h4v-4h5v4h4v-4h4v8H12z" />
            <path d="M15 18h15l2 18H13z" />
            <rect x="10" y="36" width="25" height="3.5" rx="1.5" />
          </g>
        )}
        {type === 'n' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
            <path d="M14 36l2-13-5 1-1-4 8-9 3-3 2 3c5 1 11 5 11 16v9z" />
            <circle cx="17" cy="16" r="1.4" fill={innerStroke} stroke="none" />
            <rect x="11" y="36" width="23" height="3.5" rx="1.5" />
          </g>
        )}
        {type === 'b' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
            <circle cx="22.5" cy="9.5" r="2.5" />
            <path d="M22.5 12c6.5 4 8 11 4.5 17H18c-3.5-6-2-13 4.5-17z" />
            <path d="M19.5 21l6-3" stroke={innerStroke} strokeWidth="1.5" />
            <path d="M14 29h17l2 7H12z" />
            <rect x="10" y="36" width="25" height="3.5" rx="1.5" />
          </g>
        )}
        {type === 'q' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
            <circle cx="9" cy="13" r="2.1" />
            <circle cx="15.5" cy="10" r="2.1" />
            <circle cx="22.5" cy="9" r="2.3" />
            <circle cx="29.5" cy="10" r="2.1" />
            <circle cx="36" cy="13" r="2.1" />
            <path d="M11 16l4.5 11 7-13 7 13L34 16l-2 15H13z" />
            <rect x="10" y="35.5" width="25" height="3.8" rx="1.5" />
            <path d="M13 31h19l1.5 4.5h-22z" />
          </g>
        )}
        {type === 'k' && (
          <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
            <path d="M22.5 7v7M19 10.5h7" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M12 20c0-5 7-6 10.5-1.5C26 14 33 15 33 20c0 5-3.5 9-3.5 11H15.5C15.5 29 12 25 12 20z" />
            <path d="M14 31h17l1.5 4.5h-20z" />
            <rect x="10" y="35.5" width="25" height="3.8" rx="1.5" />
          </g>
        )}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 45 45"
      className={`pointer-events-none select-none ${
        pieceSet === 'glass'
          ? 'drop-shadow-[0_3px_4px_rgba(15,23,42,0.45)]'
          : 'drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]'
      } ${className}`}
      aria-hidden="true"
    >
      {pieceSet === 'glass' && (
        <defs>
          <linearGradient id="chessing-glass-w" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.94" />
            <stop offset="45%" stopColor="#dbeafe" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="chessing-glass-b" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#64748b" stopOpacity="0.88" />
            <stop offset="48%" stopColor="#1e293b" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
          </linearGradient>
        </defs>
      )}
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      )}

      {type === 'r' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={innerStroke} strokeWidth="1.2" />
        </g>
      )}

      {type === 'n' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1.2" fill={innerStroke} stroke="none" />
        </g>
      )}

      {type === 'b' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.4" />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={innerStroke} strokeWidth="1.3" />
        </g>
      )}

      {type === 'q' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="22.5" cy="8" r="2.2" />
          <circle cx="31" cy="9" r="2.2" />
          <circle cx="39" cy="12" r="2.2" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-13.5V25L7 14l2 12z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={innerStroke} strokeWidth="1.2" />
        </g>
      )}

      {type === 'k' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke={innerStroke} strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}
