import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from 'jose';
import { env } from '../config/env.js';

export interface VerifiedAuthClaims {
  userId: string;
  email: string;
  role?: string;
}

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(): ReturnType<typeof createRemoteJWKSet> | null {
  if (!env.SUPABASE_URL) return null;
  if (!cachedJwks) {
    const jwksUrl = new URL('/auth/v1/.well-known/jwks.json', env.SUPABASE_URL);
    cachedJwks = createRemoteJWKSet(jwksUrl);
  }
  return cachedJwks;
}

/**
 * Verifies a Supabase-issued JWT using either the symmetric JWT secret (HS256)
 * or Supabase's remote JWKS endpoint (ES256/RS256), depending on the token header.
 */
export async function verifySupabaseJwt(
  token: string,
  secretOverride?: string,
): Promise<VerifiedAuthClaims> {
  const header = decodeProtectedHeader(token);
  const alg = header.alg ?? '';

  let payload: JWTPayload;

  if (alg.startsWith('HS')) {
    const secret = secretOverride ?? env.SUPABASE_JWT_SECRET;
    if (!secret) {
      throw new Error('SUPABASE_JWT_SECRET is not configured');
    }
    const key = new TextEncoder().encode(secret);
    const result = await jwtVerify(token, key, { algorithms: ['HS256', 'HS384', 'HS512'] });
    payload = result.payload;
  } else {
    const jwks = getJwks();
    if (!jwks) {
      throw new Error('SUPABASE_URL is not configured for JWKS verification');
    }
    const result = await jwtVerify(token, jwks);
    payload = result.payload;
  }

  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Token missing subject (sub)');
  }

  const email = typeof payload.email === 'string' ? payload.email : '';

  return {
    userId: payload.sub,
    email,
    role: typeof payload.role === 'string' ? payload.role : undefined,
  };
}
