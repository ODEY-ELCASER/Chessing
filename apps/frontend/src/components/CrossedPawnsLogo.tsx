interface CrossedPawnsLogoProps {
  size?: number;
  glow?: boolean;
  className?: string;
}

/**
 * Brand emblem featuring one white pawn and one black pawn crossed behind a soft green glow.
 */
export function CrossedPawnsLogo({
  size = 180,
  glow = true,
  className = '',
}: CrossedPawnsLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={
        glow
          ? { filter: 'drop-shadow(0 0 22px rgba(74, 222, 128, 0.55))' }
          : undefined
      }
      aria-hidden="true"
    >
      {/* Black Pawn (tilted left) */}
      <g transform="rotate(-26 120 120)">
        <circle
          cx="120"
          cy="54"
          r="20"
          fill="#11151C"
          stroke="#4ADE80"
          strokeWidth="2.75"
        />
        <path
          d="M104 78 H136 L130 92 L138 148 H102 L110 92 Z"
          fill="#11151C"
          stroke="#4ADE80"
          strokeWidth="2.75"
          strokeLinejoin="round"
        />
        <rect
          x="88"
          y="148"
          width="64"
          height="14"
          rx="7"
          fill="#161B24"
          stroke="#4ADE80"
          strokeWidth="2.75"
        />
        <rect
          x="78"
          y="164"
          width="84"
          height="16"
          rx="8"
          fill="#161B24"
          stroke="#4ADE80"
          strokeWidth="2.75"
        />
      </g>

      {/* White Pawn (tilted right) */}
      <g transform="rotate(26 120 120)">
        <circle
          cx="120"
          cy="54"
          r="20"
          fill="#F8FAFC"
          stroke="#86EFAC"
          strokeWidth="2.75"
        />
        <path
          d="M104 78 H136 L130 92 L138 148 H102 L110 92 Z"
          fill="#F1F5F9"
          stroke="#86EFAC"
          strokeWidth="2.75"
          strokeLinejoin="round"
        />
        <rect
          x="88"
          y="148"
          width="64"
          height="14"
          rx="7"
          fill="#E2E8F0"
          stroke="#86EFAC"
          strokeWidth="2.75"
        />
        <rect
          x="78"
          y="164"
          width="84"
          height="16"
          rx="8"
          fill="#CBD5E1"
          stroke="#86EFAC"
          strokeWidth="2.75"
        />
      </g>
    </svg>
  );
}
