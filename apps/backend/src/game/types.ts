import type {
  Color,
  GameEndedDTO,
  GameResult,
  GameReviewDTO,
  GameStateDTO,
  GameTermination,
  MoveConfirmedDTO,
  PlayerInfo,
  PromotionPiece,
  TimeCategory,
  TimeControlId,
} from '@chessing/shared';

export interface CreateGameInput {
  gameId?: string;
  timeControl: TimeControlId;
  white: PlayerInfo;
  black: PlayerInfo;
  isRated?: boolean;
}

export interface MakeMoveInput {
  gameId: string;
  userId: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type MakeMoveOutcome =
  | {
      ok: true;
      confirmed: MoveConfirmedDTO;
      ended?: GameEndedDTO;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export interface PersistedMoveInput {
  gameId: string;
  ply: number;
  moveNumber: number;
  san: string;
  uci: string;
  fenAfter: string;
  timeSpentMs: number;
  whiteRemainingMs: number;
  blackRemainingMs: number;
}

export interface PersistedGameStart {
  id: string;
  whiteUserId: string;
  blackUserId: string;
  category: TimeCategory;
  timeControl: TimeControlId;
  isRated: boolean;
  whiteRatingBefore: number;
  blackRatingBefore: number;
  initialFen: string;
  startedAt: Date;
}

export interface PersistedGameEnd {
  id: string;
  result: GameResult;
  termination: GameTermination;
  endedAt: Date;
  finalFen: string;
  pgn: string;
  whiteRatingDelta: number;
  blackRatingDelta: number;
}

export interface GamePersistence {
  onGameCreated(game: PersistedGameStart): Promise<void>;
  onMoveRecorded(move: PersistedMoveInput): Promise<void>;
  onGameEnded(end: PersistedGameEnd): Promise<void>;
  getGameState(gameId: string): Promise<GameStateDTO | null>;
  getGamePgn(gameId: string): Promise<string | null>;
  getGameReview(gameId: string): Promise<GameReviewDTO | null>;
}

export interface GameLifecycleCallbacks {
  onGameEnded?: (ended: GameEndedDTO) => void;
}

export type { Color, GameEndedDTO, GameResult, GameStateDTO, GameTermination, MoveConfirmedDTO };
