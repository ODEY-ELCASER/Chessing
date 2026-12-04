const MUTE_STORAGE_KEY = 'chessing_sound_muted';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
  delaySec = 0,
): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + durationSec);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.01);
}

export type ChessSoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'checkmate'
  | 'draw'
  | 'lowTime'
  | 'premove';

export function playChessSound(kind: ChessSoundKind): void {
  switch (kind) {
    case 'move':
      playTone(230, 115, 0.065, 0.16, 'triangle');
      break;
    case 'capture':
      playTone(340, 95, 0.09, 0.24, 'sawtooth');
      playTone(180, 80, 0.08, 0.16, 'triangle', 0.01);
      break;
    case 'castle':
      playTone(240, 120, 0.06, 0.15, 'triangle', 0);
      playTone(280, 140, 0.06, 0.15, 'triangle', 0.09);
      break;
    case 'check':
      playTone(660, 880, 0.12, 0.16, 'sine');
      playTone(990, 880, 0.14, 0.12, 'triangle', 0.04);
      break;
    case 'checkmate':
      playTone(523.25, 523.25, 0.14, 0.16, 'triangle', 0);
      playTone(659.25, 659.25, 0.16, 0.16, 'triangle', 0.11);
      playTone(783.99, 783.99, 0.28, 0.18, 'triangle', 0.22);
      break;
    case 'draw':
      playTone(440, 392, 0.16, 0.12, 'sine', 0);
      playTone(392, 349, 0.2, 0.12, 'sine', 0.13);
      break;
    case 'lowTime':
      playTone(1046.5, 920, 0.055, 0.1, 'sine');
      break;
    case 'premove':
      playTone(380, 260, 0.04, 0.09, 'sine');
      break;
  }
}

/**
 * Infers the appropriate chess move sound from SAN notation and game state.
 */
export function playSoundForSan(san: string): void {
  if (san.endsWith('#')) {
    playChessSound('checkmate');
  } else if (san.endsWith('+')) {
    playChessSound('check');
  } else if (san.startsWith('O-O')) {
    playChessSound('castle');
  } else if (san.includes('x')) {
    playChessSound('capture');
  } else {
    playChessSound('move');
  }
}
