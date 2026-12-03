import { randomBytes } from 'node:crypto';
import type {
  Color,
  GameStateDTO,
  InviteRoomDTO,
  JoinInviteResponse,
  PlayerInfo,
  TimeControlId,
} from '@chessing/shared';
import { getTimeControl } from '@chessing/shared';
import type { GameManager } from '../game/game-manager.js';
import { AppError } from '../lib/AppError.js';
import { logger } from '../lib/logger.js';
import { getUpstashRedis } from '../lib/redis.js';

interface StoredInvite {
  inviteCode: string;
  timeControl: TimeControlId;
  isRated: boolean;
  host: PlayerInfo;
  status: 'WAITING' | 'ACTIVE';
  gameId?: string;
  createdAt: number;
}

export interface InviteMatchedEvent {
  gameId: string;
  hostUserId: string;
  hostColor: Color;
}

export interface InviteServiceOptions {
  gameManager: GameManager;
  onInviteMatched?: (event: InviteMatchedEvent) => void;
  pickHostColor?: () => Color;
}

const INVITE_KEY_PREFIX = 'chessing:invite:';
const INVITE_TTL_SEC = 3600;

export class InviteService {
  private readonly invites = new Map<string, StoredInvite>();
  private readonly gameManager: GameManager;
  private readonly onInviteMatched?: (event: InviteMatchedEvent) => void;
  private readonly pickHostColor: () => Color;

  constructor(options: InviteServiceOptions) {
    this.gameManager = options.gameManager;
    this.onInviteMatched = options.onInviteMatched;
    this.pickHostColor = options.pickHostColor ?? (() => (Math.random() < 0.5 ? 'w' : 'b'));
  }

  async createInvite(input: {
    host: PlayerInfo;
    timeControl: TimeControlId;
    isRated?: boolean;
  }): Promise<InviteRoomDTO> {
    const tc = getTimeControl(input.timeControl);
    if (!tc) {
      throw AppError.badRequest(`Unsupported time control: ${input.timeControl}`);
    }

    const inviteCode = randomBytes(4).toString('hex').toUpperCase();
    const invite: StoredInvite = {
      inviteCode,
      timeControl: tc.id,
      isRated: input.isRated ?? false,
      host: input.host,
      status: 'WAITING',
      createdAt: Date.now(),
    };

    this.invites.set(inviteCode, invite);
    await this.mirrorToRedis(invite);

    return this.toDto(invite);
  }

  getInvite(code: string): InviteRoomDTO | null {
    const invite = this.invites.get(code.toUpperCase());
    return invite ? this.toDto(invite) : null;
  }

  async joinInvite(code: string, joiner: PlayerInfo): Promise<JoinInviteResponse> {
    const normalized = code.toUpperCase();
    const invite = this.invites.get(normalized);
    if (!invite) {
      throw AppError.notFound('Invite room not found');
    }
    if (invite.status !== 'WAITING') {
      throw AppError.conflict('Invite room is already active');
    }
    if (invite.host.userId === joiner.userId) {
      throw AppError.badRequest('You cannot join your own invite');
    }

    const hostColor = this.pickHostColor();
    const joinerColor: Color = hostColor === 'w' ? 'b' : 'w';

    const state: GameStateDTO = await this.gameManager.createGame({
      timeControl: invite.timeControl,
      white: hostColor === 'w' ? invite.host : joiner,
      black: hostColor === 'b' ? invite.host : joiner,
      isRated: invite.isRated,
    });

    invite.status = 'ACTIVE';
    invite.gameId = state.gameId;
    await this.mirrorToRedis(invite);

    this.onInviteMatched?.({
      gameId: state.gameId,
      hostUserId: invite.host.userId,
      hostColor,
    });

    return {
      gameId: state.gameId,
      color: joinerColor,
      state,
    };
  }

  private toDto(invite: StoredInvite): InviteRoomDTO {
    return {
      inviteCode: invite.inviteCode,
      timeControl: invite.timeControl,
      isRated: invite.isRated,
      host: invite.host,
      status: invite.status,
      ...(invite.gameId ? { gameId: invite.gameId } : {}),
    };
  }

  private async mirrorToRedis(invite: StoredInvite): Promise<void> {
    const redis = getUpstashRedis();
    if (!redis) return;
    try {
      await redis.setex(`${INVITE_KEY_PREFIX}${invite.inviteCode}`, INVITE_TTL_SEC, invite);
    } catch (err) {
      logger.warn({ err, inviteCode: invite.inviteCode }, 'Failed to mirror invite to Redis');
    }
  }
}
