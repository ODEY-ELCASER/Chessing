import type {
  ApiErrorBody,
  ChallengeDTO,
  CreateChallengeRequest,
  CreateInviteRequest,
  DirectMessageDTO,
  DirectMessagesResponse,
  FollowOverviewResponse,
  GameReviewDTO,
  GameSummaryDTO,
  HealthResponse,
  InviteRoomDTO,
  JoinInviteResponse,
  LeaderboardCategory,
  LeaderboardResponse,
  LiveGamesResponse,
  PublicProfileDTO,
  SyncProfileRequest,
  UpdateSettingsRequest,
  UserProfileDTO,
} from '@chessing/shared';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit & { token?: string },
): Promise<T> {
  const { token, headers, ...rest } = init ?? {};
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...rest,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'REQUEST_FAILED',
      body?.error?.message ?? `Request failed (${res.status})`,
    );
  }

  return (await res.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health');
}

export function syncProfile(
  token: string,
  payload: SyncProfileRequest = {},
): Promise<UserProfileDTO> {
  return apiFetch<UserProfileDTO>('/api/v1/auth/sync', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function updateSettings(
  token: string,
  payload: UpdateSettingsRequest,
): Promise<UserProfileDTO> {
  return apiFetch<UserProfileDTO>('/api/v1/auth/settings', {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchUserProfile(
  username: string,
  token?: string,
): Promise<PublicProfileDTO> {
  return apiFetch<PublicProfileDTO>(`/api/v1/users/${encodeURIComponent(username)}`, { token });
}

export function fetchUserGames(
  username: string,
  limit = 10,
  token?: string,
): Promise<{ games: GameSummaryDTO[]; total: number; statsHidden?: boolean }> {
  return apiFetch(`/api/v1/users/${encodeURIComponent(username)}/games?limit=${limit}`, { token });
}

export function searchUsers(
  q: string,
  token?: string,
): Promise<{ users: Array<{ id: string; username: string; avatarUrl: string | null }> }> {
  return apiFetch(`/api/v1/users/search?q=${encodeURIComponent(q)}`, { token });
}

export function fetchLeaderboard(
  category: LeaderboardCategory,
  limit = 50,
): Promise<LeaderboardResponse> {
  return apiFetch<LeaderboardResponse>(
    `/api/v1/leaderboard?category=${encodeURIComponent(category)}&limit=${limit}`,
  );
}

export function fetchLiveGames(): Promise<LiveGamesResponse> {
  return apiFetch<LiveGamesResponse>('/api/v1/games/live');
}

export function fetchGameReview(gameId: string): Promise<GameReviewDTO> {
  return apiFetch<GameReviewDTO>(`/api/v1/games/${encodeURIComponent(gameId)}/review`);
}

export function createInvite(
  token: string,
  payload: CreateInviteRequest,
): Promise<InviteRoomDTO> {
  return apiFetch<InviteRoomDTO>('/api/v1/invites', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function joinInvite(token: string, code: string): Promise<JoinInviteResponse> {
  return apiFetch<JoinInviteResponse>(`/api/v1/invites/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    token,
  });
}

export function fetchFollows(token: string): Promise<FollowOverviewResponse> {
  return apiFetch<FollowOverviewResponse>('/api/v1/follows', { token });
}

export function followUser(
  token: string,
  username: string,
): Promise<{ ok: boolean; isMutualFriend: boolean }> {
  return apiFetch(`/api/v1/follows/${encodeURIComponent(username)}`, {
    method: 'POST',
    token,
  });
}

export function unfollowUser(token: string, username: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/v1/follows/${encodeURIComponent(username)}`, {
    method: 'DELETE',
    token,
  });
}

export function fetchChallenges(
  token: string,
): Promise<{ incoming: ChallengeDTO[]; outgoing: ChallengeDTO[] }> {
  return apiFetch('/api/v1/challenges', { token });
}

export function createChallenge(
  token: string,
  payload: CreateChallengeRequest,
): Promise<ChallengeDTO> {
  return apiFetch<ChallengeDTO>('/api/v1/challenges', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function acceptChallenge(token: string, challengeId: string): Promise<JoinInviteResponse> {
  return apiFetch<JoinInviteResponse>(
    `/api/v1/challenges/${encodeURIComponent(challengeId)}/accept`,
    { method: 'POST', token },
  );
}

export function declineChallenge(token: string, challengeId: string): Promise<ChallengeDTO> {
  return apiFetch<ChallengeDTO>(
    `/api/v1/challenges/${encodeURIComponent(challengeId)}/decline`,
    { method: 'POST', token },
  );
}

export function fetchDirectMessages(
  token: string,
  username: string,
  limit = 60,
): Promise<DirectMessagesResponse> {
  return apiFetch<DirectMessagesResponse>(
    `/api/v1/messages/${encodeURIComponent(username)}?limit=${limit}`,
    { token },
  );
}

export function sendDirectMessage(
  token: string,
  username: string,
  text: string,
): Promise<DirectMessageDTO> {
  return apiFetch<DirectMessageDTO>(`/api/v1/messages/${encodeURIComponent(username)}`, {
    method: 'POST',
    token,
    body: JSON.stringify({ text }),
  });
}
