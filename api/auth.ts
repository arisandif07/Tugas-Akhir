import {
  checkRateLimit,
  recordFailedAttempt,
  resetRateLimit,
  safeEqualString,
  signAuthToken,
  TOKEN_TTL_MS,
  type AuthRole,
} from './_lib/auth.js';
import { getClientIp, parseJsonBody, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';

interface CredentialConfig {
  role: AuthRole;
  username: string;
  password: string;
}

function getConfiguredAccounts(): CredentialConfig[] {
  const accounts: CredentialConfig[] = [];

  const opUser = process.env.USER_OPERATOR?.trim();
  const opPass = process.env.PASS_OPERATOR?.trim();
  if (opUser && opPass) {
    accounts.push({ role: 'operator', username: opUser, password: opPass });
  }

  const kepalaUser = process.env.USER_KEPALA_TPQ?.trim();
  const kepalaPass = (process.env.PASS_KEPALA_TPQ || process.env.PIN_KEPALA_TPQ)?.trim();
  if (kepalaUser && kepalaPass) {
    accounts.push({ role: 'kepala_tpq', username: kepalaUser, password: kepalaPass });
  }

  const pimUser = process.env.USER_PIMPINAN?.trim();
  const pimPass = (process.env.PASS_PIMPINAN || process.env.PIN_PIMPINAN)?.trim();
  if (pimUser && pimPass) {
    accounts.push({ role: 'pimpinan', username: pimUser, password: pimPass });
  }

  const admUser = process.env.USER_ADMIN?.trim();
  const admPass = (process.env.PASS_ADMIN || process.env.PIN_ADMIN)?.trim();
  if (admUser && admPass) {
    accounts.push({ role: 'admin', username: admUser, password: admPass });
  }

  return accounts;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan. Gunakan POST.' });
    return;
  }

  const body = parseJsonBody(req);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { ok: false, error: 'Format permintaan tidak valid.' });
    return;
  }

  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    sendJson(res, 500, {
      ok: false,
      error: 'Konfigurasi keamanan server belum lengkap (SESSION_SECRET belum diset).',
    });
    return;
  }

  const { username, password, role, pin } = body as {
    username?: unknown;
    password?: unknown;
    role?: unknown;
    pin?: unknown;
  };

  const clientIp = getClientIp(req);
  const rateCheck = checkRateLimit(clientIp);
  if (!rateCheck.allowed) {
    sendJson(
      res,
      429,
      {
        ok: false,
        error: `Terlalu banyak percobaan masuk gagal. Coba lagi dalam ${rateCheck.retryAfterSeconds} detik.`,
      },
      { 'Retry-After': String(rateCheck.retryAfterSeconds) }
    );
    return;
  }

  // Mode 1: Login dengan Username + Password (memisahkan Operator, Kepala TPQ, Ketua BADKO, Admin)
  if ('username' in (body as Record<string, unknown>) || 'password' in (body as Record<string, unknown>)) {
    const accounts = getConfiguredAccounts();
    if (accounts.length === 0) {
      sendJson(res, 500, {
        ok: false,
        error:
          'Konfigurasi akun login server belum lengkap (USER_OPERATOR/PASS_OPERATOR, USER_KEPALA_TPQ/PASS_KEPALA_TPQ, USER_PIMPINAN/PASS_PIMPINAN, atau USER_ADMIN/PASS_ADMIN belum diset).',
      });
      return;
    }

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      username.trim().length === 0 ||
      password.length === 0 ||
      username.length > 64 ||
      password.length > 128
    ) {
      const remaining = recordFailedAttempt(clientIp);
      sendJson(res, 401, {
        ok: false,
        error: `Username atau password wajib diisi. Sisa percobaan: ${remaining}.`,
      });
      return;
    }

    const inputUser = username.trim().toLowerCase();
    let matchedAccount: CredentialConfig | null = null;
    for (const acc of accounts) {
      const userMatch = safeEqualString(inputUser, acc.username.toLowerCase());
      const passMatch = safeEqualString(password, acc.password);
      if (userMatch && passMatch) {
        matchedAccount = acc;
      }
    }

    if (!matchedAccount) {
      const remaining = recordFailedAttempt(clientIp);
      sendJson(res, 401, {
        ok: false,
        error: `Username atau password salah. Sisa percobaan sebelum dibatasi: ${remaining}.`,
      });
      return;
    }

    resetRateLimit(clientIp);
    const nowMs = Date.now();
    const token = signAuthToken(matchedAccount.role, secret, nowMs, matchedAccount.username);

    sendJson(res, 200, {
      ok: true,
      token,
      role: matchedAccount.role,
      username: matchedAccount.username,
      expiresAt: nowMs + TOKEN_TTL_MS,
    });
    return;
  }

  // Mode 2: Login PIN khusus Kepala TPQ / Ketua BADKO (Pimpinan) / Admin
  if (role !== 'kepala_tpq' && role !== 'pimpinan' && role !== 'admin') {
    sendJson(res, 400, {
      ok: false,
      error: 'Masukkan username dan password, atau peran kepala_tpq/pimpinan/admin dengan PIN.',
    });
    return;
  }

  const expectedPin =
    role === 'kepala_tpq'
      ? (process.env.PIN_KEPALA_TPQ || process.env.PASS_KEPALA_TPQ)?.trim()
      : role === 'pimpinan'
        ? (process.env.PIN_PIMPINAN || process.env.PASS_PIMPINAN)?.trim()
        : (process.env.PIN_ADMIN || process.env.PASS_ADMIN)?.trim();

  if (!expectedPin) {
    sendJson(res, 500, {
      ok: false,
      error:
        role === 'kepala_tpq'
          ? 'Konfigurasi PIN/Password Kepala TPQ belum diset di server (PIN_KEPALA_TPQ / PASS_KEPALA_TPQ).'
          : 'Konfigurasi keamanan server belum lengkap (PIN atau SESSION_SECRET belum diset).',
    });
    return;
  }

  if (typeof pin !== 'string' || pin.trim().length === 0 || pin.length > 64) {
    const remaining = recordFailedAttempt(clientIp);
    sendJson(res, 401, {
      ok: false,
      error: `PIN tidak valid. Sisa percobaan: ${remaining}.`,
    });
    return;
  }

  if (!safeEqualString(pin.trim(), expectedPin)) {
    const remaining = recordFailedAttempt(clientIp);
    sendJson(res, 401, {
      ok: false,
      error: `PIN salah. Sisa percobaan sebelum dibatasi: ${remaining}.`,
    });
    return;
  }

  resetRateLimit(clientIp);
  const nowMs = Date.now();
  const token = signAuthToken(role as AuthRole, secret, nowMs);

  sendJson(res, 200, {
    ok: true,
    token,
    role,
    expiresAt: nowMs + TOKEN_TTL_MS,
  });
}
