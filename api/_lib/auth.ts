import crypto from 'crypto';
import { getHeaderValue, type ApiRequest } from './http.js';

export type AuthRole = 'operator' | 'kepala_tpq' | 'pimpinan' | 'admin';

export interface AuthTokenPayload {
  role: AuthRole;
  username?: string;
  iat: number;
  exp: number;
}

export const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 jam
export const RATE_LIMIT_MAX_ATTEMPTS = 8;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 menit

interface RateLimitEntry {
  attempts: number[];
}

const rateLimitStore = new Map<string, RateLimitEntry>();

export function clearRateLimitStore(): void {
  rateLimitStore.clear();
}

export function checkRateLimit(
  ip: string,
  nowMs: number = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const entry = rateLimitStore.get(ip);
  if (!entry) {
    return { allowed: true, remaining: RATE_LIMIT_MAX_ATTEMPTS, retryAfterSeconds: 0 };
  }

  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = entry.attempts.filter((ts) => ts > cutoff);
  entry.attempts = recent;

  if (recent.length === 0) {
    rateLimitStore.delete(ip);
    return { allowed: true, remaining: RATE_LIMIT_MAX_ATTEMPTS, retryAfterSeconds: 0 };
  }

  if (recent.length >= RATE_LIMIT_MAX_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterMs = Math.max(1000, oldest + RATE_LIMIT_WINDOW_MS - nowMs);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  return {
    allowed: true,
    remaining: RATE_LIMIT_MAX_ATTEMPTS - recent.length,
    retryAfterSeconds: 0,
  };
}

export function recordFailedAttempt(ip: string, nowMs: number = Date.now()): number {
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const entry = rateLimitStore.get(ip) ?? { attempts: [] };
  const recent = entry.attempts.filter((ts) => ts > cutoff);
  recent.push(nowMs);
  rateLimitStore.set(ip, { attempts: recent });
  return Math.max(0, RATE_LIMIT_MAX_ATTEMPTS - recent.length);
}

export function resetRateLimit(ip: string): void {
  rateLimitStore.delete(ip);
}

export function safeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export function signAuthToken(
  role: AuthRole,
  secret: string,
  nowMs: number = Date.now(),
  username?: string
): string {
  if (!secret) {
    throw new Error('SESSION_SECRET tidak tersedia');
  }
  const payload: AuthTokenPayload = {
    role,
    ...(username ? { username } : {}),
    iat: nowMs,
    exp: nowMs + TOKEN_TTL_MS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', secret).update(payloadB64).digest();
  const sigB64 = toBase64Url(signature);
  return `${payloadB64}.${sigB64}`;
}

export type VerifyTokenResult =
  | { valid: true; payload: AuthTokenPayload }
  | { valid: false; reason: 'malformed' | 'signature' | 'expired' };

export function verifyAuthToken(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): VerifyTokenResult {
  if (!token || !secret || typeof token !== 'string') {
    return { valid: false, reason: 'malformed' };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'malformed' };
  }
  const [payloadB64, sigB64] = parts;

  let providedSig: Buffer;
  try {
    providedSig = fromBase64Url(sigB64);
  } catch {
    return { valid: false, reason: 'malformed' };
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest();
  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return { valid: false, reason: 'signature' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(payloadB64).toString('utf8'));
  } catch {
    return { valid: false, reason: 'malformed' };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('role' in parsed) ||
    !('iat' in parsed) ||
    !('exp' in parsed)
  ) {
    return { valid: false, reason: 'malformed' };
  }

  const p = parsed as AuthTokenPayload;
  if (
    p.role !== 'operator' &&
    p.role !== 'kepala_tpq' &&
    p.role !== 'pimpinan' &&
    p.role !== 'admin'
  ) {
    return { valid: false, reason: 'malformed' };
  }
  if (typeof p.exp !== 'number' || typeof p.iat !== 'number') {
    return { valid: false, reason: 'malformed' };
  }
  if (nowMs > p.exp) {
    return { valid: false, reason: 'expired' };
  }

  return { valid: true, payload: p };
}

export type AuthRequestResult =
  | { ok: true; payload: AuthTokenPayload }
  | { ok: false; status: number; error: string };

export function authenticateRequest(
  req: ApiRequest,
  requiredRole?: AuthRole | AuthRole[]
): AuthRequestResult {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    return {
      ok: false,
      status: 500,
      error: 'Konfigurasi SESSION_SECRET pada server belum diset.',
    };
  }

  const authHeader = getHeaderValue(req.headers || {}, 'authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi otentikasi tidak ditemukan. Silakan masuk kembali.',
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const verification = verifyAuthToken(token, secret);
  if (!verification.valid) {
    return {
      ok: false,
      status: 401,
      error:
        verification.reason === 'expired'
          ? 'Sesi Anda telah kedaluwarsa (batas 4 jam). Silakan masuk kembali.'
          : 'Token otentikasi tidak valid.',
    };
  }

  if (requiredRole) {
    const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    if (!allowedRoles.includes(verification.payload.role)) {
      return {
        ok: false,
        status: 403,
        error: `Akses ditolak. Fitur ini khusus untuk peran ${allowedRoles.join(' / ')}.`,
      };
    }
  }

  return { ok: true, payload: verification.payload };
}
