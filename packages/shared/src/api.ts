import type {
  Color,
  DirectMessageDTO,
  GameResult,
  GameStateDTO,
  GameTermination,
  PlayerInfo,
} from './socket-events.js';
export type { DirectMessageDTO } from './socket-events.js';
import type { TimeCategory, TimeControlId } from './time-controls.js';

/**
 * REST API shared shapes.
 */

/** Standard error body returned by every failing REST endpoint. */
export interface ApiErrorBody {
  error: {
    /** Machine-readable code, e.g. "VALIDATION_ERROR", "NOT_FOUND", "UNAUTHORIZED" */
    code: string;
    /** Human-readable message (safe to show to users) */
    message: string;
    /** Optional extra info (e.g. field validation issues) */
    details?: unknown;
    /** Request id for correlating with server logs */
    requestId?: string;
  };
}

export interface HealthResponse {
  status: 'ok';
  uptimeSec: number;
  timestamp: string;
  version: string;
}

export interface UserRatingDTO {
  category: TimeCategory;
  rating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  bestRating: number;
}

export type StatsVisibility = 'PUBLIC' | 'HIDE_ALL' | 'HIDE_NON_FOLLOWING';
export type ThemeId = 'grayish-black' | 'pure-black' | 'dark-emerald' | 'slate-navy';

export interface UserProfileDTO {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  statsVisibility: StatsVisibility;
  theme: ThemeId;
  ratings: UserRatingDTO[];
  createdAt: string;
}

export interface UpdateSettingsRequest {
  username?: string;
  statsVisibility?: StatsVisibility;
  theme?: ThemeId;
  avatarUrl?: string | null;
}

export interface SyncProfileRequest {
  username?: string;
  avatarUrl?: string | null;
}

export interface CreateInviteRequest {
  timeControl: TimeControlId;
  isRated?: boolean;
}

export interface InviteRoomDTO {
  inviteCode: string;
  timeControl: TimeControlId;
  isRated: boolean;
  host: {
    userId: string;
    username: string;
    rating: number;
  };
  status: 'WAITING' | 'ACTIVE';
  gameId?: string;
}

export interface JoinInviteResponse {
  gameId: string;
  color: Color;
  state: GameStateDTO;
}

export interface PublicProfileDTO {
  id: string;
  username: string;
  avatarUrl: string | null;
  statsVisibility: StatsVisibility;
  statsHidden: boolean;
  isFollowing: boolean;
  isMutualFriend: boolean;
  followerCount: number;
  followingCount: number;
  ratings: UserRatingDTO[];
  createdAt: string;
}

export interface GameSummaryDTO {
  gameId: string;
  category: TimeCategory;
  timeControl: TimeControlId;
  isRated: boolean;
  status: 'WAITING' | 'ACTIVE' | 'FINISHED' | 'ABORTED';
  result: GameResult | null;
  termination: GameTermination | null;
  white: {
    userId: string;
    username: string;
    ratingBefore: number | null;
    ratingDelta: number | null;
  };
  black: {
    userId: string;
    username: string;
    ratingBefore: number | null;
    ratingDelta: number | null;
  };
  moveCount: number;
  finalFen?: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface GameReviewMoveDTO {
  ply: number;
  moveNumber: number;
  san: string;
  uci: string;
  fenAfter: string;
  timeSpentMs: number;
  whiteRemainingMs: number;
  blackRemainingMs: number;
}

export interface GameReviewDTO {
  game: GameSummaryDTO;
  initialFen: string;
  finalFen: string | null;
  pgn: string | null;
  moves: GameReviewMoveDTO[];
}

export type LeaderboardCategory = TimeCategory | 'OVERALL';

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  rating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface LeaderboardResponse {
  category: LeaderboardCategory;
  entries: LeaderboardEntryDTO[];
}

export interface LiveGameSummaryDTO {
  gameId: string;
  category: TimeCategory;
  timeControl: TimeControlId;
  isRated: boolean;
  white: PlayerInfo;
  black: PlayerInfo;
  moveCount: number;
  spectatorCount: number;
  startedAt: string;
}

export interface LiveGamesResponse {
  games: LiveGameSummaryDTO[];
}

export type ReportCategoryDTO = 'ENGINE_CHEAT' | 'SANDBAGGING' | 'VERBAL_ABUSE' | 'STALLING';

export interface CreateReportRequest {
  suspectId: string;
  gameId?: string;
  category: ReportCategoryDTO;
  description?: string;
}

export interface ReportDTO {
  id: string;
  suspectId: string;
  gameId: string | null;
  category: ReportCategoryDTO;
  status: 'PENDING' | 'INVESTIGATING' | 'BANNED' | 'DISMISSED';
  createdAt: string;
}

export interface FollowUserDTO {
  userId: string;
  username: string;
  avatarUrl: string | null;
  bestRating: number;
  isMutualFriend: boolean;
  isOnline?: boolean;
  unreadCount?: number;
  followedAt: string;
}

export interface DirectMessagesResponse {
  friend: {
    userId: string;
    username: string;
    avatarUrl: string | null;
    isOnline?: boolean;
  };
  messages: DirectMessageDTO[];
}

export interface FollowOverviewResponse {
  following: FollowUserDTO[];
  followers: FollowUserDTO[];
  friends: FollowUserDTO[];
}

export type ChallengeStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export interface ChallengeDTO {
  id: string;
  timeControl: TimeControlId;
  isRated: boolean;
  from: PlayerInfo;
  to: PlayerInfo;
  status: ChallengeStatus;
  gameId?: string;
  createdAt: string;
}

export interface CreateChallengeRequest {
  targetUsername: string;
  timeControl: TimeControlId;
  isRated?: boolean;
}
