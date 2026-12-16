import { randomUUID } from 'node:crypto';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { DirectMessageDTO } from '@chessing/shared';
import { env, isProd } from './config/env.js';
import type { GameManager } from './game/game-manager.js';
import { logger } from './lib/logger.js';
import type { ChallengeService } from './matchmaking/challenge-service.js';
import type { InviteService } from './matchmaking/invite-service.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import type { RatingService } from './ratings/rating-service.js';
import { authRouter } from './routes/auth.js';
import { createChallengesRouter } from './routes/challenges.js';
import { createFollowsRouter } from './routes/follows.js';
import { createGamesRouter } from './routes/games.js';
import { healthRouter } from './routes/health.js';
import { createInvitesRouter } from './routes/invites.js';
import { createLeaderboardRouter } from './routes/leaderboard.js';
import { createMessagesRouter } from './routes/messages.js';
import { reportsRouter } from './routes/reports.js';
import { usersRouter } from './routes/users.js';

export interface CreateAppOptions {
  gameManager?: GameManager;
  inviteService?: InviteService;
  challengeService?: ChallengeService;
  ratingService?: RatingService;
  getSpectatorCount?: (gameId: string) => number;
  isUserOnline?: (userId: string) => boolean;
  onDirectMessageSent?: (message: DirectMessageDTO) => void;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  // Behind Railway / Cloudflare proxies: trust X-Forwarded-* for correct client IPs.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Force HTTPS in production (skipping internal /health probe)
  app.use((req, res, next) => {
    if (isProd && req.path !== '/health' && req.headers['x-forwarded-proto'] === 'http' && req.headers.host) {
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }
    return next();
  });

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const existing = req.headers['x-request-id'];
        const id = typeof existing === 'string' && existing.length <= 64 ? existing : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(
    helmet({
      hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      noSniff: true,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
        },
      },
    }),
  );

  // Basic bot & automated scanner protection for API routes
  const BLOCKED_BOT_RE = /\b(sqlmap|nikto|nessus|masscan|zgrab|nmap|dirbuster|gobuster)\b/i;
  app.use('/api/v1', (req, res, next) => {
    const ua = req.headers['user-agent'];
    if (isProd && (!ua || !ua.trim())) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Automated access blocked' } });
    }
    if (typeof ua === 'string' && BLOCKED_BOT_RE.test(ua)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Automated access blocked' } });
    }
    return next();
  });
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  // Rate limiters (Upstash Redis in prod/dev, in-memory fallback in test)
  const apiLimiter = createRateLimiter({
    prefix: 'api',
    limit: 120,
    window: '60 s',
    windowMs: 60_000,
  });
  const authLimiter = createRateLimiter({
    prefix: 'auth',
    limit: 20,
    window: '60 s',
    windowMs: 60_000,
  });
  const reportLimiter = createRateLimiter({
    prefix: 'reports',
    limit: 10,
    window: '60 s',
    windowMs: 60_000,
  });

  // Routes
  app.use('/health', healthRouter);
  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/follows', createFollowsRouter({ isUserOnline: options.isUserOnline }));
  app.use(
    '/api/v1/messages',
    createMessagesRouter({
      isUserOnline: options.isUserOnline,
      onMessageSent: options.onDirectMessageSent,
    }),
  );
  app.use('/api/v1/reports', reportLimiter, reportsRouter);
  if (options.ratingService) {
    app.use('/api/v1/leaderboard', createLeaderboardRouter(options.ratingService));
  }
  if (options.gameManager) {
    app.use(
      '/api/v1/games',
      createGamesRouter(options.gameManager, {
        getSpectatorCount: options.getSpectatorCount,
      }),
    );
  }
  if (options.inviteService) {
    app.use('/api/v1/invites', createInvitesRouter(options.inviteService));
  }
  if (options.challengeService) {
    app.use('/api/v1/challenges', createChallengesRouter(options.challengeService));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
