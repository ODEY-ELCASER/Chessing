/**
 * Supported time controls (SRS FR-05).
 * Format: "<base minutes>+<increment seconds>" (Fischer increment).
 */
export const TIME_CATEGORIES = ['BULLET', 'BLITZ', 'RAPID'] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number];

export interface TimeControl {
  /** Unique id, e.g. "3+0" */
  id: string;
  category: TimeCategory;
  /** Starting clock time per player, in milliseconds */
  baseMs: number;
  /** Increment added after each move, in milliseconds */
  incrementMs: number;
}

const tc = (category: TimeCategory, baseMin: number, incSec: number): TimeControl => ({
  id: `${baseMin}+${incSec}`,
  category,
  baseMs: baseMin * 60_000,
  incrementMs: incSec * 1_000,
});

export const TIME_CONTROLS = [
  tc('BULLET', 1, 0),
  tc('BULLET', 2, 1),
  tc('BLITZ', 3, 0),
  tc('BLITZ', 5, 0),
  tc('RAPID', 10, 0),
  tc('RAPID', 15, 10),
] as const satisfies readonly TimeControl[];

export type TimeControlId = (typeof TIME_CONTROLS)[number]['id'];

export function getTimeControl(id: string): TimeControl | undefined {
  return TIME_CONTROLS.find((t) => t.id === id);
}
