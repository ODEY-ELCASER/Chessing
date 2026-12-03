import { randomUUID } from 'node:crypto';
import type {
  ChallengeDTO,
  ChallengeStatus,
  Color,
  JoinInviteResponse,
  PlayerInfo,
  TimeControlId,
} from '@chessing/shared';
import { getTimeControl } from '@chessing/shared';
import type { GameManager } from '../game/game-manager.js';
import { AppError } from '../lib/AppError.js';

interface StoredChallenge {
  id: string;
  timeControl: TimeControlId;
  isRated: boolean;
  from: PlayerInfo;
  to: PlayerInfo;
  status: ChallengeStatus;
  gameId?: string;
  createdAt: number;
  expiresAt: number;
}

export interface ChallengeServiceOptions {
  gameManager: GameManager;
  ttlMs?: number;
  nowEpoch?: () => number;
  pickChallengerColor?: () => Color;
  onChallengeCreated?: (challenge: ChallengeDTO) => void;
  onChallengeAccepted?: (event: {
    challengeId: string;
    gameId: string;
    challengerId: string;
    challengerColor: Color;
  }) => void;
  onChallengeDeclined?: (event: {
    challengeId: string;
    notifyUserId: string;
    byUsername: string;
  }) => void;
}

export class ChallengeService {
  private readonly challenges = new Map<string, StoredChallenge>();
  private readonly gameManager: GameManager;
  private readonly ttlMs: number;
  private readonly nowEpoch: () => number;
  private readonly pickChallengerColor: () => Color;
  private readonly onChallengeCreated?: ChallengeServiceOptions['onChallengeCreated'];
  private readonly onChallengeAccepted?: ChallengeServiceOptions['onChallengeAccepted'];
  private readonly onChallengeDeclined?: ChallengeServiceOptions['onChallengeDeclined'];

  constructor(options: ChallengeServiceOptions) {
    this.gameManager = options.gameManager;
    this.ttlMs = options.ttlMs ?? 5 * 60_000;
    this.nowEpoch = options.nowEpoch ?? (() => Date.now());
    this.pickChallengerColor = options.pickChallengerColor ?? (() => (Math.random() < 0.5 ? 'w' : 'b'));
    this.onChallengeCreated = options.onChallengeCreated;
    this.onChallengeAccepted = options.onChallengeAccepted;
    this.onChallengeDeclined = options.onChallengeDeclined;
  }

  createChallenge(input: {
    from: PlayerInfo;
    to: PlayerInfo;
    timeControl: TimeControlId;
    isRated?: boolean;
  }): ChallengeDTO {
    const tc = getTimeControl(input.timeControl);
    if (!tc) {
      throw AppError.badRequest(`Unsupported time control: ${input.timeControl}`);
    }
    if (input.from.userId === input.to.userId) {
      throw AppError.badRequest('You cannot challenge yourself');
    }

    const now = this.nowEpoch();
    const challenge: StoredChallenge = {
      id: `ch_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      timeControl: tc.id,
      isRated: input.isRated ?? true,
      from: input.from,
      to: input.to,
      status: 'PENDING',
      createdAt: now,
      expiresAt: now + this.ttlMs,
    };

    this.challenges.set(challenge.id, challenge);
    const dto = this.toDto(challenge);
    this.onChallengeCreated?.(dto);
    return dto;
  }

  listForUser(userId: string): { incoming: ChallengeDTO[]; outgoing: ChallengeDTO[] } {
    const now = this.nowEpoch();
    const incoming: ChallengeDTO[] = [];
    const outgoing: ChallengeDTO[] = [];

    for (const c of this.challenges.values()) {
      if (c.status === 'PENDING' && now > c.expiresAt) {
        c.status = 'EXPIRED';
      }
      if (c.status !== 'PENDING') continue;
      if (c.to.userId === userId) incoming.push(this.toDto(c));
      if (c.from.userId === userId) outgoing.push(this.toDto(c));
    }

    return { incoming, outgoing };
  }

  async acceptChallenge(challengeId: string, userId: string): Promise<JoinInviteResponse> {
    const c = this.challenges.get(challengeId);
    if (!c) throw AppError.notFound('Challenge not found');

    if (c.status === 'PENDING' && this.nowEpoch() > c.expiresAt) {
      c.status = 'EXPIRED';
    }
    if (c.status !== 'PENDING') {
      throw AppError.conflict(`Challenge is already ${c.status.toLowerCase()}`);
    }
    if (c.to.userId !== userId) {
      throw AppError.forbidden('Only the challenged player can accept');
    }

    const challengerColor = this.pickChallengerColor();
    const acceptorColor: Color = challengerColor === 'w' ? 'b' : 'w';

    const state = await this.gameManager.createGame({
      timeControl: c.timeControl,
      white: challengerColor === 'w' ? c.from : c.to,
      black: challengerColor === 'b' ? c.from : c.to,
      isRated: c.isRated,
    });

    c.status = 'ACCEPTED';
    c.gameId = state.gameId;

    this.onChallengeAccepted?.({
      challengeId: c.id,
      gameId: state.gameId,
      challengerId: c.from.userId,
      challengerColor,
    });

    return {
      gameId: state.gameId,
      color: acceptorColor,
      state,
    };
  }

  declineChallenge(challengeId: string, userId: string): ChallengeDTO {
    const c = this.challenges.get(challengeId);
    if (!c) throw AppError.notFound('Challenge not found');
    if (c.from.userId !== userId && c.to.userId !== userId) {
      throw AppError.forbidden('Not part of this challenge');
    }
    if (c.status !== 'PENDING') {
      throw AppError.conflict(`Challenge is already ${c.status.toLowerCase()}`);
    }

    c.status = 'DECLINED';
    const notifyUserId = c.to.userId === userId ? c.from.userId : c.to.userId;
    const byUsername = c.to.userId === userId ? c.to.username : c.from.username;

    this.onChallengeDeclined?.({
      challengeId: c.id,
      notifyUserId,
      byUsername,
    });

    return this.toDto(c);
  }

  private toDto(c: StoredChallenge): ChallengeDTO {
    return {
      id: c.id,
      timeControl: c.timeControl,
      isRated: c.isRated,
      from: c.from,
      to: c.to,
      status: c.status,
      ...(c.gameId ? { gameId: c.gameId } : {}),
      createdAt: new Date(c.createdAt).toISOString(),
    };
  }
}
