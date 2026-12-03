import type { RequestHandler } from 'express';
import { AppError } from '../lib/AppError.js';
import { verifySupabaseJwt, type VerifiedAuthClaims } from '../lib/jwt.js';

declare global {
  namespace Express {
    interface Request {
      auth?: VerifiedAuthClaims;
    }
  }
}

/**
 * Extracts and verifies the `Authorization: Bearer <jwt>` header.
 * Populates `req.auth` on success or forwards an `AppError.unauthorized`.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Missing or invalid Authorization header'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(AppError.unauthorized('Empty bearer token'));
  }

  try {
    req.auth = await verifySupabaseJwt(token);
    return next();
  } catch {
    return next(AppError.unauthorized('Invalid or expired access token'));
  }
};

/**
 * Optional auth middleware: populates `req.auth` if a valid Bearer token is provided,
 * or leaves `req.auth` undefined for anonymous viewers.
 */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next();
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) return next();

  try {
    req.auth = await verifySupabaseJwt(token);
  } catch {
    // Ignore invalid/expired token on optional endpoints
  }
  return next();
};
