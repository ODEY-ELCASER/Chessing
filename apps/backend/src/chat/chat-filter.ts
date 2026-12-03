const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'amk',
  'aq',
  'orospu',
  'piç',
  'pic',
  'siktir',
  'sikik',
  'yarrak',
  'göt',
];

const PROFANITY_REGEX = new RegExp(
  `\\b(${BLOCKED_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
  'giu',
);

export interface ChatFilterOptions {
  maxMessageLength?: number;
  windowMs?: number;
  maxMessagesPerWindow?: number;
  nowEpoch?: () => number;
}

export type ChatCheckResult =
  | { ok: true; text: string }
  | { ok: false; code: 'INVALID_CHAT' | 'CHAT_RATE_LIMITED'; message: string };

export class ChatFilter {
  private readonly maxLen: number;
  private readonly windowMs: number;
  private readonly maxPerWindow: number;
  private readonly nowEpoch: () => number;
  private readonly userHistory = new Map<string, number[]>();

  constructor(options: ChatFilterOptions = {}) {
    this.maxLen = options.maxMessageLength ?? 300;
    this.windowMs = options.windowMs ?? 5_000;
    this.maxPerWindow = options.maxMessagesPerWindow ?? 5;
    this.nowEpoch = options.nowEpoch ?? (() => Date.now());
  }

  checkAndSanitize(userId: string, rawText: string): ChatCheckResult {
    const trimmed = rawText.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      return { ok: false, code: 'INVALID_CHAT', message: 'Chat message cannot be empty' };
    }
    if (trimmed.length > this.maxLen) {
      return {
        ok: false,
        code: 'INVALID_CHAT',
        message: `Chat message exceeds ${this.maxLen} characters`,
      };
    }

    const now = this.nowEpoch();
    const prev = this.userHistory.get(userId) ?? [];
    const recent = prev.filter((ts) => now - ts < this.windowMs);

    if (recent.length >= this.maxPerWindow) {
      this.userHistory.set(userId, recent);
      return {
        ok: false,
        code: 'CHAT_RATE_LIMITED',
        message: 'Slow down — too many chat messages sent',
      };
    }

    recent.push(now);
    this.userHistory.set(userId, recent);

    const sanitized = trimmed.replace(PROFANITY_REGEX, (match) => '*'.repeat(match.length));
    return { ok: true, text: sanitized };
  }
}
