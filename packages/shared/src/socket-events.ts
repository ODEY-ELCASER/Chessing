/**
 * Socket.IO event contracts shared by backend and frontend.
 *
 * ⚠️ DRAFT v0 — to be finalized together with the frontend developer.
 * Any change here is a breaking change for both sides; discuss before editing.
 *
 * Usage:
 *   Backend : new Server<ClientToServerEvents, ServerToClientEvents>(...)
 *   Frontend: io(...) as Socket<ServerToClientEvents, ClientToServerEvents>
 */
import type { TimeControlId } from './time-controls.js';

export type Color = 'w' | 'b';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';
export type GameTermination =
  | 'CHECKMATE'
  | 'RESIGNATION'
  | 'TIMEOUT'
  | 'STALEMATE'
  | 'DRAW_AGREED'
  | 'THREEFOLD_REPETITION'
  | 'FIFTY_MOVE_RULE'
  | 'INSUFFICIENT_MATERIAL'
  | 'ABANDONED'
  | 'ABORTED';

export interface PlayerInfo {
  userId: string;
  username: string;
  rating: number;
}

/** Full snapshot of a game, sent on join / reconnect / spectate. */
export interface GameStateDTO {
  gameId: string;
  timeControl: TimeControlId;
  white: PlayerInfo;
  black: PlayerInfo;
  fen: string;
  /** Moves so far in SAN, e.g. ["e4", "e5", "Nf3"] */
  moves: string[];
  turn: Color;
  whiteRemainingMs: number;
  blackRemainingMs: number;
  /** Server epoch ms when this snapshot was produced (for client-side clock interpolation) */
  serverTime: number;
  status: 'ACTIVE' | 'FINISHED';
}

export interface MoveConfirmedDTO {
  gameId: string;
  ply: number;
  san: string;
  uci: string;
  fen: string;
  turn: Color;
  isCheck: boolean;
  whiteRemainingMs: number;
  blackRemainingMs: number;
  serverTime: number;
}

export interface GameEndedDTO {
  gameId: string;
  result: GameResult;
  termination: GameTermination;
  winner: Color | null;
  finalFen: string;
  whiteRatingDelta: number;
  blackRatingDelta: number;
}

export interface ChatMessageDTO {
  gameId: string;
  userId: string;
  username: string;
  text: string;
  sentAt: number;
}

export interface DirectMessageDTO {
  id: string;
  senderId: string;
  senderUsername: string;
  recipientId: string;
  recipientUsername: string;
  text: string;
  readAt: string | null;
  createdAt: string;
}

/** Generic acknowledgement returned via Socket.IO ack callbacks. */
export type Ack<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; code: string; message: string };

// ---------------------------------------------------------------------------
// Client -> Server
// ---------------------------------------------------------------------------
export interface ClientToServerEvents {
  'queue:join': (payload: { timeControl: TimeControlId }, ack: (res: Ack) => void) => void;
  'queue:leave': (ack: (res: Ack) => void) => void;

  'game:join': (payload: { gameId: string }, ack: (res: Ack<GameStateDTO>) => void) => void;
  'game:move': (
    payload: {
      gameId: string;
      from: string;
      to: string;
      promotion?: PromotionPiece;
    },
    ack: (res: Ack) => void,
  ) => void;
  'game:resign': (payload: { gameId: string }) => void;
  'game:offerDraw': (payload: { gameId: string }) => void;
  'game:respondDraw': (payload: { gameId: string; accept: boolean }) => void;

  'chat:send': (payload: { gameId: string; text: string }) => void;
  'dm:send': (
    payload: { recipientUsername: string; text: string },
    ack?: (res: Ack<DirectMessageDTO>) => void,
  ) => void;
}

// ---------------------------------------------------------------------------
// Server -> Client
// ---------------------------------------------------------------------------
export interface ServerToClientEvents {
  'session:ready': (payload: { userId: string; username: string }) => void;

  'queue:matched': (payload: { gameId: string; color: Color }) => void;

  'game:state': (payload: GameStateDTO) => void;
  'game:moveConfirmed': (payload: MoveConfirmedDTO) => void;
  'game:moveRejected': (payload: { gameId: string; code: string; message: string }) => void;
  'game:drawOffered': (payload: { gameId: string; by: Color }) => void;
  'game:drawDeclined': (payload: { gameId: string }) => void;
  'game:opponentDisconnected': (payload: { gameId: string; reconnectDeadline: number }) => void;
  'game:opponentReconnected': (payload: { gameId: string }) => void;
  'game:ended': (payload: GameEndedDTO) => void;

  'chat:message': (payload: ChatMessageDTO) => void;
  'dm:received': (payload: DirectMessageDTO) => void;

  'challenge:received': (payload: {
    id: string;
    timeControl: TimeControlId;
    isRated: boolean;
    from: PlayerInfo;
    to: PlayerInfo;
    createdAt: string;
  }) => void;
  'challenge:declined': (payload: { challengeId: string; byUsername: string }) => void;

  'error': (payload: { code: string; message: string }) => void;
}
