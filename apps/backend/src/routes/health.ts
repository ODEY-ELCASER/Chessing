import { Router } from 'express';
import type { HealthResponse } from '@chessing/shared';

const startedAt = Date.now();
const version = process.env.npm_package_version ?? '0.0.0';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const body: HealthResponse = {
    status: 'ok',
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString(),
    version,
  };
  res.json(body);
});
