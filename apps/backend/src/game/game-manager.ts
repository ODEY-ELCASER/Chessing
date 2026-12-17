import { randomUUID } from 'node:crypto';
import { Chess } from 'chess.js';
import {
  getTimeControl,
  type Color,
  type GameEndedDTO,
  type GameResult,
  type GameReviewDTO,
  type GameReviewMoveDTO,
  type GameStateDTO,
  type GameTermination,
  type LiveGameSummaryDTO,
  type PlayerInfo,
  type TimeCategory,
  type TimeControl,
} from '@chessing/shared';
import { noopGamePersistence } from './prisma-persistence.js';
import type {
  CreateGameInput,
  GameLifecycleCallbacks,
  GamePersistence,
  MakeMoveInput,
  MakeMoveOutcome,
} from './types.js';

interface ActiveGameSession {
  gameId: string;
  timeControl: TimeControl;
  isRated: boolean;
  white: PlayerInfo;
  black: PlayerInfo;
  chess: Chess;
  initialFen: string;
  startedAt: Date;
  endedAt: Date | null;
  status: 'ACTIVE' | 'FINISHED';
  whiteRemainingMs: number;
  blackRemainingMs: number;
  lastTickMono: number;
  drawOfferBy: Color | null;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
  disconnectTimers: Partial<Record<Color, ReturnType<typeof setTimeout>>>;
  moveRecords: GameReviewMoveDTO[];
  ended?: GameEndedDTO;
}

export interface GameManagerOptions {
  persistence?: GamePersistence;
  callbacks?: GameLifecycleCallbacks;
  applyRatings?: (input: {
    category: TimeCategory;
    whiteUserId: string;
    blackUserId: string;
    result: GameResult;
  }) => Promise<{ whiteDelta: number; blackDelta: number }>;
  reconnectGraceMs?: number;
  nowMono?: () => number;
  nowEpoch?: () => number;
}

export class GameManager {
  private readonly games = new Map<string, ActiveGameSession>();
  private readonly moveWriteQueues = new Map<string, Promise<void>>();
  private readonly persistence: GamePersistence;
  private readonly callbacks: GameLifecycleCallbacks;
  private readonly applyRatings?: GameManagerOptions['applyRatings'];
  private readonly reconnectGraceMs: number;
  private readonly nowMono: () => number;
  private readonly nowEpoch: () => number;

  constructor(options: GameManagerOptions = {}) {
    this.persistence = options.persistence ?? noopGamePersistence;
    this.callbacks = options.callbacks ?? {};
    this.applyRatings = options.applyRatings;
    this.reconnectGraceMs = options.reconnectGraceMs ?? 30_000;
    this.nowMono = options.nowMono ?? (() => performance.now());
    this.nowEpoch = options.nowEpoch ?? (() => Date.now());
  }

  async createGame(input: CreateGameInput): Promise<GameStateDTO> {
    const tc = getTimeControl(input.timeControl);
    if (!tc) {
      throw new Error(`Unsupported time control: ${input.timeControl}`);
    }

    const gameId = input.gameId ?? `gm_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    if (this.games.has(gameId)) {
      throw new Error(`Game already exists: ${gameId}`);
    }

    const chess = new Chess();
    chess.header(
      'Event',
      'Chessing Live Match',
      'White',
      input.white.username,
      'Black',
      input.black.username,
      'TimeControl',
      `${tc.baseMs / 1000}+${tc.incrementMs / 1000}`,
    );

    const initialFen = chess.fen();
    const startedAt = new Date(this.nowEpoch());

    const session: ActiveGameSession = {
      gameId,
      timeControl: tc,
      isRated: input.isRated ?? true,
      white: input.white,
      black: input.black,
      chess,
      initialFen,
      startedAt,
      endedAt: null,
      status: 'ACTIVE',
      whiteRemainingMs: tc.baseMs,
      blackRemainingMs: tc.baseMs,
      lastTickMono: this.nowMono(),
      drawOfferBy: null,
      timeoutHandle: null,
      disconnectTimers: {},
      moveRecords: [],
    };

    this.games.set(gameId, session);
    this.scheduleTimeout(session);

    await this.persistence.onGameCreated({
      id: gameId,
      whiteUserId: input.white.userId,
      blackUserId: input.black.userId,
      category: tc.category,
      timeControl: tc.id,
      isRated: session.isRated,
      whiteRatingBefore: input.white.rating,
      blackRatingBefore: input.black.rating,
      initialFen,
      startedAt,
    });

    return this.buildStateDto(session);
  }

  async getGameState(gameId: string): Promise<GameStateDTO | null> {
    const session = this.games.get(gameId);
    if (session) {
      this.checkAndHandleTimeout(session);
      return this.buildStateDto(session);
    }
    return this.persistence.getGameState(gameId);
  }

  async getGamePgn(gameId: string): Promise<string | null> {
    const session = this.games.get(gameId);
    if (session) {
      return session.chess.pgn();
    }
    return this.persistence.getGamePgn(gameId);
  }

  async getGameReview(gameId: string): Promise<GameReviewDTO | null> {
    const session = this.games.get(gameId);
    if (session) {
      return {
        game: {
          gameId: session.gameId,
          category: session.timeControl.category,
          timeControl: session.timeControl.id,
          isRated: session.isRated,
          status: session.status,
          result: session.ended?.result ?? null,
          termination: session.ended?.termination ?? null,
          white: {
            userId: session.white.userId,
            username: session.white.username,
            ratingBefore: session.white.rating,
            ratingDelta: session.ended?.whiteRatingDelta ?? null,
          },
          black: {
            userId: session.black.userId,
            username: session.black.username,
            ratingBefore: session.black.rating,
            ratingDelta: session.ended?.blackRatingDelta ?? null,
          },
          moveCount: session.moveRecords.length,
          startedAt: session.startedAt.toISOString(),
          endedAt: session.endedAt?.toISOString() ?? null,
        },
        initialFen: session.initialFen,
        finalFen: session.ended?.finalFen ?? session.chess.fen(),
        pgn: session.chess.pgn(),
        moves: [...session.moveRecords],
      };
    }
    return this.persistence.getGameReview(gameId);
  }

  getPlayerColor(gameId: string, userId: string): Color | null {
    const session = this.games.get(gameId);
    if (!session) return null;
    if (session.white.userId === userId) return 'w';
    if (session.black.userId === userId) return 'b';
    return null;
  }

  async makeMove(input: MakeMoveInput): Promise<MakeMoveOutcome> {
    const session = this.games.get(input.gameId);
    if (!session) {
      return { ok: false, code: 'GAME_NOT_FOUND', message: 'Game not found' };
    }
    if (session.status !== 'ACTIVE') {
      return { ok: false, code: 'GAME_FINISHED', message: 'Game is already finished' };
    }

    const playerColor = this.getPlayerColor(input.gameId, input.userId);
    if (!playerColor) {
      return { ok: false, code: 'NOT_A_PLAYER', message: 'You are not a player in this game' };
    }

    const turn = session.chess.turn();
    if (turn !== playerColor) {
      return { ok: false, code: 'NOT_YOUR_TURN', message: 'It is not your turn' };
    }

    const nowMono = this.nowMono();
    const elapsedMs = Math.max(0, Math.round(nowMono - session.lastTickMono));
    const currentRemaining =
      playerColor === 'w' ? session.whiteRemainingMs : session.blackRemainingMs;

    if (currentRemaining - elapsedMs <= 0) {
      if (playerColor === 'w') session.whiteRemainingMs = 0;
      else session.blackRemainingMs = 0;

      const winner: Color = playerColor === 'w' ? 'b' : 'w';
      await this.finishGame(session, winner === 'w' ? '1-0' : '0-1', 'TIMEOUT', winner);
      return { ok: false, code: 'TIMEOUT', message: 'Your time has expired' };
    }

    let moveResult;
    try {
      moveResult = session.chess.move({
        from: input.from,
        to: input.to,
        promotion: input.promotion,
      });
    } catch {
      return { ok: false, code: 'ILLEGAL_MOVE', message: 'Illegal chess move' };
    }

    // Valid move: deduct elapsed time and apply Fischer increment.
    const nextRemaining = currentRemaining - elapsedMs + session.timeControl.incrementMs;
    if (playerColor === 'w') {
      session.whiteRemainingMs = nextRemaining;
    } else {
      session.blackRemainingMs = nextRemaining;
    }
    session.lastTickMono = nowMono;

    // A move made while an opponent's draw offer is pending implicitly declines it.
    if (session.drawOfferBy && session.drawOfferBy !== playerColor) {
      session.drawOfferBy = null;
    }

    const ply = session.chess.history().length;
    const moveNumber = Math.ceil(ply / 2);
    const uci = `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ''}`;
    const fenAfter = session.chess.fen();

    const moveRecord: GameReviewMoveDTO = {
      ply,
      moveNumber,
      san: moveResult.san,
      uci,
      fenAfter,
      timeSpentMs: elapsedMs,
      whiteRemainingMs: session.whiteRemainingMs,
      blackRemainingMs: session.blackRemainingMs,
    };
    session.moveRecords.push(moveRecord);

    // Enqueue DB move write asynchronously in strict per-game order so live broadcast is instant
    const prevWrite = this.moveWriteQueues.get(session.gameId) ?? Promise.resolve();
    const nextWrite = prevWrite
      .catch(() => {})
      .then(() =>
        this.persistence.onMoveRecorded({
          gameId: session.gameId,
          ...moveRecord,
        }),
      )
      .catch(() => {});
    this.moveWriteQueues.set(session.gameId, nextWrite);

    const confirmed = {
      gameId: session.gameId,
      ply,
      san: moveResult.san,
      uci,
      fen: fenAfter,
      turn: session.chess.turn(),
      isCheck: session.chess.isCheck(),
      whiteRemainingMs: session.whiteRemainingMs,
      blackRemainingMs: session.blackRemainingMs,
      serverTime: this.nowEpoch(),
    };

    const naturalEnd = this.detectNaturalEnd(session.chess, playerColor);
    if (naturalEnd) {
      const ended = await this.finishGame(
        session,
        naturalEnd.result,
        naturalEnd.termination,
        naturalEnd.winner,
      );
      return { ok: true, confirmed, ended };
    }

    this.scheduleTimeout(session);
    return { ok: true, confirmed };
  }

  async resign(
    gameId: string,
    userId: string,
  ): Promise<{ ok: true; ended: GameEndedDTO } | { ok: false; code: string; message: string }> {
    const session = this.games.get(gameId);
    if (!session) return { ok: false, code: 'GAME_NOT_FOUND', message: 'Game not found' };
    if (session.status !== 'ACTIVE') {
      return { ok: false, code: 'GAME_FINISHED', message: 'Game is already finished' };
    }

    const color = this.getPlayerColor(gameId, userId);
    if (!color) return { ok: false, code: 'NOT_A_PLAYER', message: 'Not a player in this game' };

    const winner: Color = color === 'w' ? 'b' : 'w';
    const ended = await this.finishGame(
      session,
      winner === 'w' ? '1-0' : '0-1',
      'RESIGNATION',
      winner,
    );
    return { ok: true, ended };
  }

  offerDraw(
    gameId: string,
    userId: string,
  ): { ok: true; by: Color } | { ok: false; code: string; message: string } {
    const session = this.games.get(gameId);
    if (!session) return { ok: false, code: 'GAME_NOT_FOUND', message: 'Game not found' };
    if (session.status !== 'ACTIVE') {
      return { ok: false, code: 'GAME_FINISHED', message: 'Game is already finished' };
    }

    const color = this.getPlayerColor(gameId, userId);
    if (!color) return { ok: false, code: 'NOT_A_PLAYER', message: 'Not a player in this game' };

    if (session.drawOfferBy === color) {
      return { ok: false, code: 'DRAW_ALREADY_OFFERED', message: 'Draw already offered' };
    }

    session.drawOfferBy = color;
    return { ok: true, by: color };
  }

  async respondDraw(
    gameId: string,
    userId: string,
    accept: boolean,
  ): Promise<
    | { ok: true; accepted: true; ended: GameEndedDTO }
    | { ok: true; accepted: false }
    | { ok: false; code: string; message: string }
  > {
    const session = this.games.get(gameId);
    if (!session) return { ok: false, code: 'GAME_NOT_FOUND', message: 'Game not found' };
    if (session.status !== 'ACTIVE') {
      return { ok: false, code: 'GAME_FINISHED', message: 'Game is already finished' };
    }

    const color = this.getPlayerColor(gameId, userId);
    if (!color) return { ok: false, code: 'NOT_A_PLAYER', message: 'Not a player in this game' };

    if (!session.drawOfferBy || session.drawOfferBy === color) {
      return { ok: false, code: 'NO_DRAW_OFFER', message: 'No incoming draw offer to respond to' };
    }

    session.drawOfferBy = null;
    if (!accept) {
      return { ok: true, accepted: false };
    }

    const ended = await this.finishGame(session, '1/2-1/2', 'DRAW_AGREED', null);
    return { ok: true, accepted: true, ended };
  }

  listActiveGames(getSpectatorCount?: (gameId: string) => number): LiveGameSummaryDTO[] {
    const active: LiveGameSummaryDTO[] = [];
    for (const session of this.games.values()) {
      if (session.status !== 'ACTIVE') continue;
      active.push({
        gameId: session.gameId,
        category: session.timeControl.category,
        timeControl: session.timeControl.id,
        isRated: session.isRated,
        white: session.white,
        black: session.black,
        moveCount: session.moveRecords.length,
        spectatorCount: Math.max(0, getSpectatorCount?.(session.gameId) ?? 0),
        startedAt: session.startedAt.toISOString(),
      });
    }
    return active.sort(
      (a, b) =>
        (b.white.rating + b.black.rating) / 2 - (a.white.rating + a.black.rating) / 2,
    );
  }

  handleUserDisconnected(userId: string): Array<{ gameId: string; reconnectDeadline: number }> {
    const events: Array<{ gameId: string; reconnectDeadline: number }> = [];
    for (const session of this.games.values()) {
      if (session.status !== 'ACTIVE') continue;
      const color = this.getPlayerColor(session.gameId, userId);
      if (!color || session.disconnectTimers[color]) continue;

      const reconnectDeadline = this.nowEpoch() + this.reconnectGraceMs;
      const winner: Color = color === 'w' ? 'b' : 'w';

      const timer = setTimeout(() => {
        delete session.disconnectTimers[color];
        if (session.status !== 'ACTIVE') return;
        void this.finishGame(session, winner === 'w' ? '1-0' : '0-1', 'ABANDONED', winner);
      }, this.reconnectGraceMs);
      timer.unref();

      session.disconnectTimers[color] = timer;
      events.push({ gameId: session.gameId, reconnectDeadline });
    }
    return events;
  }

  handleUserReconnected(userId: string): { activeGameIds: string[]; reconnectedGameIds: string[] } {
    const activeGameIds: string[] = [];
    const reconnectedGameIds: string[] = [];

    for (const session of this.games.values()) {
      if (session.status !== 'ACTIVE') continue;
      const color = this.getPlayerColor(session.gameId, userId);
      if (!color) continue;

      activeGameIds.push(session.gameId);
      const timer = session.disconnectTimers[color];
      if (timer) {
        clearTimeout(timer);
        delete session.disconnectTimers[color];
        reconnectedGameIds.push(session.gameId);
      }
    }

    return { activeGameIds, reconnectedGameIds };
  }

  dispose(): void {
    for (const session of this.games.values()) {
      if (session.timeoutHandle) {
        clearTimeout(session.timeoutHandle);
        session.timeoutHandle = null;
      }
      this.clearDisconnectTimers(session);
    }
    this.games.clear();
  }

  private clearDisconnectTimers(session: ActiveGameSession): void {
    for (const color of ['w', 'b'] as const) {
      const timer = session.disconnectTimers[color];
      if (timer) {
        clearTimeout(timer);
        delete session.disconnectTimers[color];
      }
    }
  }

  private detectNaturalEnd(
    chess: Chess,
    moverColor: Color,
  ): { result: GameResult; termination: GameTermination; winner: Color | null } | null {
    if (chess.isCheckmate()) {
      return {
        result: moverColor === 'w' ? '1-0' : '0-1',
        termination: 'CHECKMATE',
        winner: moverColor,
      };
    }
    if (chess.isStalemate()) {
      return { result: '1/2-1/2', termination: 'STALEMATE', winner: null };
    }
    if (chess.isThreefoldRepetition()) {
      return { result: '1/2-1/2', termination: 'THREEFOLD_REPETITION', winner: null };
    }
    if (chess.isInsufficientMaterial()) {
      return { result: '1/2-1/2', termination: 'INSUFFICIENT_MATERIAL', winner: null };
    }
    if (chess.isDrawByFiftyMoves()) {
      return { result: '1/2-1/2', termination: 'FIFTY_MOVE_RULE', winner: null };
    }
    return null;
  }

  private checkAndHandleTimeout(session: ActiveGameSession): void {
    if (session.status !== 'ACTIVE') return;
    const elapsedMs = Math.max(0, Math.round(this.nowMono() - session.lastTickMono));
    const turn = session.chess.turn();
    const remaining = turn === 'w' ? session.whiteRemainingMs : session.blackRemainingMs;
    if (remaining - elapsedMs <= 0) {
      if (turn === 'w') session.whiteRemainingMs = 0;
      else session.blackRemainingMs = 0;
      const winner: Color = turn === 'w' ? 'b' : 'w';
      void this.finishGame(session, winner === 'w' ? '1-0' : '0-1', 'TIMEOUT', winner);
    }
  }

  private scheduleTimeout(session: ActiveGameSession): void {
    if (session.timeoutHandle) {
      clearTimeout(session.timeoutHandle);
      session.timeoutHandle = null;
    }
    if (session.status !== 'ACTIVE') return;

    const turn = session.chess.turn();
    const remainingMs = turn === 'w' ? session.whiteRemainingMs : session.blackRemainingMs;
    const delay = Math.max(10, remainingMs);

    session.timeoutHandle = setTimeout(() => {
      if (session.status !== 'ACTIVE') return;
      if (turn === 'w') session.whiteRemainingMs = 0;
      else session.blackRemainingMs = 0;
      const winner: Color = turn === 'w' ? 'b' : 'w';
      void this.finishGame(session, winner === 'w' ? '1-0' : '0-1', 'TIMEOUT', winner);
    }, delay);
    session.timeoutHandle.unref();
  }

  private async finishGame(
    session: ActiveGameSession,
    result: GameResult,
    termination: GameTermination,
    winner: Color | null,
  ): Promise<GameEndedDTO> {
    if (session.ended) return session.ended;

    session.status = 'FINISHED';
    if (session.timeoutHandle) {
      clearTimeout(session.timeoutHandle);
      session.timeoutHandle = null;
    }
    this.clearDisconnectTimers(session);

    session.chess.header('Result', result);
    const finalFen = session.chess.fen();
    const pgn = session.chess.pgn();
    const endedAt = new Date(this.nowEpoch());
    session.endedAt = endedAt;

    // Ensure all queued move writes finish before persisting game completion
    const pendingMoves = this.moveWriteQueues.get(session.gameId);
    if (pendingMoves) {
      await pendingMoves;
      this.moveWriteQueues.delete(session.gameId);
    }

    let whiteRatingDelta = 0;
    let blackRatingDelta = 0;
    if (session.isRated && termination !== 'ABORTED' && this.applyRatings) {
      const deltas = await this.applyRatings({
        category: session.timeControl.category,
        whiteUserId: session.white.userId,
        blackUserId: session.black.userId,
        result,
      });
      whiteRatingDelta = deltas.whiteDelta;
      blackRatingDelta = deltas.blackDelta;
    }

    const ended: GameEndedDTO = {
      gameId: session.gameId,
      result,
      termination,
      winner,
      finalFen,
      whiteRatingDelta,
      blackRatingDelta,
    };
    session.ended = ended;

    await this.persistence.onGameEnded({
      id: session.gameId,
      result,
      termination,
      endedAt,
      finalFen,
      pgn,
      whiteRatingDelta,
      blackRatingDelta,
    });

    this.callbacks.onGameEnded?.(ended);
    return ended;
  }

  private buildStateDto(session: ActiveGameSession): GameStateDTO {
    const turn = session.chess.turn();
    const elapsedMs =
      session.status === 'ACTIVE'
        ? Math.max(0, Math.round(this.nowMono() - session.lastTickMono))
        : 0;

    return {
      gameId: session.gameId,
      timeControl: session.timeControl.id,
      white: session.white,
      black: session.black,
      fen: session.chess.fen(),
      moves: session.chess.history(),
      turn,
      whiteRemainingMs:
        turn === 'w' && session.status === 'ACTIVE'
          ? Math.max(0, session.whiteRemainingMs - elapsedMs)
          : session.whiteRemainingMs,
      blackRemainingMs:
        turn === 'b' && session.status === 'ACTIVE'
          ? Math.max(0, session.blackRemainingMs - elapsedMs)
          : session.blackRemainingMs,
      serverTime: this.nowEpoch(),
      status: session.status,
    };
  }
}
