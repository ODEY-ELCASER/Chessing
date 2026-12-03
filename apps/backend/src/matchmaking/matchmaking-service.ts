import type { Color, PlayerInfo, TimeControlId } from '@chessing/shared';
import { getTimeControl } from '@chessing/shared';
import type { GameManager } from '../game/game-manager.js';
import { logger } from '../lib/logger.js';
import { getUpstashRedis } from '../lib/redis.js';

export interface QueueTicket {
  userId: string;
  username: string;
  rating: number;
  timeControl: TimeControlId;
  enqueuedAt: number;
}

export interface MatchCreatedEvent {
  gameId: string;
  timeControl: TimeControlId;
  white: PlayerInfo;
  black: PlayerInfo;
}

export interface MatchmakingOptions {
  gameManager: GameManager;
  onMatched: (match: MatchCreatedEvent) => void;
  nowEpoch?: () => number;
  pickColor?: () => Color;
  sweepIntervalMs?: number;
}

const QUEUE_KEY_PREFIX = 'chessing:queue:';

/**
 * Adaptive ELO tolerance window per PRD section 4.1:
 * 0-5s: ±50 | 5-15s: ±100 | 15-30s: ±200 | 30-60s: ±400 | >60s: unlimited
 */
export function getAdaptiveEloWindow(waitMs: number): number {
  if (waitMs < 5_000) return 50;
  if (waitMs < 15_000) return 100;
  if (waitMs < 30_000) return 200;
  if (waitMs < 60_000) return 400;
  return Number.POSITIVE_INFINITY;
}

export class MatchmakingService {
  private readonly queues = new Map<TimeControlId, QueueTicket[]>();
  private readonly userToTimeControl = new Map<string, TimeControlId>();
  private readonly gameManager: GameManager;
  private readonly onMatched: (match: MatchCreatedEvent) => void;
  private readonly nowEpoch: () => number;
  private readonly pickColor: () => Color;
  private readonly sweepTimer: ReturnType<typeof setInterval> | null = null;
  private sweeping = false;

  constructor(options: MatchmakingOptions) {
    this.gameManager = options.gameManager;
    this.onMatched = options.onMatched;
    this.nowEpoch = options.nowEpoch ?? (() => Date.now());
    this.pickColor = options.pickColor ?? (() => (Math.random() < 0.5 ? 'w' : 'b'));

    const intervalMs = options.sweepIntervalMs ?? 1_000;
    if (intervalMs > 0) {
      this.sweepTimer = setInterval(() => {
        void this.sweepAll();
      }, intervalMs);
      this.sweepTimer.unref();
    }
  }

  async joinQueue(ticket: Omit<QueueTicket, 'enqueuedAt'>): Promise<{ matched: boolean }> {
    const tc = getTimeControl(ticket.timeControl);
    if (!tc) {
      throw new Error(`Unsupported time control: ${ticket.timeControl}`);
    }

    // Ensure a user can only hold one active queue ticket at a time.
    await this.leaveQueue(ticket.userId);

    const entry: QueueTicket = {
      ...ticket,
      enqueuedAt: this.nowEpoch(),
    };

    const list = this.queues.get(ticket.timeControl) ?? [];
    list.push(entry);
    this.queues.set(ticket.timeControl, list);
    this.userToTimeControl.set(ticket.userId, ticket.timeControl);

    await this.syncRedisSet(entry);

    const matched = await this.tryMatchForTimeControl(ticket.timeControl);
    return { matched };
  }

  async leaveQueue(userId: string): Promise<boolean> {
    const tc = this.userToTimeControl.get(userId);
    if (!tc) return false;

    this.userToTimeControl.delete(userId);
    const list = this.queues.get(tc);
    if (list) {
      const next = list.filter((t) => t.userId !== userId);
      if (next.length === 0) this.queues.delete(tc);
      else this.queues.set(tc, next);
    }

    await this.syncRedisRemove(tc, userId);
    return true;
  }

  getQueueSize(timeControl?: TimeControlId): number {
    if (timeControl) return this.queues.get(timeControl)?.length ?? 0;
    return this.userToTimeControl.size;
  }

  async sweepAll(): Promise<number> {
    if (this.sweeping) return 0;
    this.sweeping = true;
    let pairs = 0;
    try {
      for (const tc of Array.from(this.queues.keys())) {
        while (await this.tryMatchForTimeControl(tc)) {
          pairs++;
        }
      }
    } finally {
      this.sweeping = false;
    }
    return pairs;
  }

  dispose(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
    }
    this.queues.clear();
    this.userToTimeControl.clear();
  }

  private async tryMatchForTimeControl(timeControl: TimeControlId): Promise<boolean> {
    const list = this.queues.get(timeControl);
    if (!list || list.length < 2) return false;

    const now = this.nowEpoch();
    let bestPair: [number, number] | null = null;
    let bestDiff = Number.POSITIVE_INFINITY;

    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      const winA = getAdaptiveEloWindow(now - a.enqueuedAt);

      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (a.userId === b.userId) continue;

        const winB = getAdaptiveEloWindow(now - b.enqueuedAt);
        const allowedDiff = Math.max(winA, winB);
        const diff = Math.abs(a.rating - b.rating);

        if (diff <= allowedDiff && diff < bestDiff) {
          bestDiff = diff;
          bestPair = [i, j];
        }
      }
    }

    if (!bestPair) return false;

    const [idxA, idxB] = bestPair;
    const playerA = list[idxA]!;
    const playerB = list[idxB]!;

    // Remove matched players (higher index first to keep indices valid).
    list.splice(idxB, 1);
    list.splice(idxA, 1);
    if (list.length === 0) this.queues.delete(timeControl);

    this.userToTimeControl.delete(playerA.userId);
    this.userToTimeControl.delete(playerB.userId);

    await Promise.all([
      this.syncRedisRemove(timeControl, playerA.userId),
      this.syncRedisRemove(timeControl, playerB.userId),
    ]);

    const firstIsWhite = this.pickColor() === 'w';
    const whiteTicket = firstIsWhite ? playerA : playerB;
    const blackTicket = firstIsWhite ? playerB : playerA;

    const white: PlayerInfo = {
      userId: whiteTicket.userId,
      username: whiteTicket.username,
      rating: whiteTicket.rating,
    };
    const black: PlayerInfo = {
      userId: blackTicket.userId,
      username: blackTicket.username,
      rating: blackTicket.rating,
    };

    const state = await this.gameManager.createGame({
      timeControl,
      white,
      black,
      isRated: true,
    });

    this.onMatched({
      gameId: state.gameId,
      timeControl,
      white,
      black,
    });

    return true;
  }

  private async syncRedisSet(ticket: QueueTicket): Promise<void> {
    const redis = getUpstashRedis();
    if (!redis) return;
    try {
      await redis.hset(`${QUEUE_KEY_PREFIX}${ticket.timeControl}`, {
        [ticket.userId]: ticket,
      });
    } catch (err) {
      logger.warn({ err, userId: ticket.userId }, 'Failed to mirror queue ticket to Upstash Redis');
    }
  }

  private async syncRedisRemove(timeControl: TimeControlId, userId: string): Promise<void> {
    const redis = getUpstashRedis();
    if (!redis) return;
    try {
      await redis.hdel(`${QUEUE_KEY_PREFIX}${timeControl}`, userId);
    } catch (err) {
      logger.warn({ err, userId }, 'Failed to remove queue ticket from Upstash Redis');
    }
  }
}
