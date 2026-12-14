import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRateLimitStore,
  signAuthToken,
  TOKEN_TTL_MS,
  verifyAuthToken,
} from '../api/_lib/auth';
import type { ApiRequest, ApiResponse } from '../api/_lib/http';
import authHandler from '../api/auth';
import docsHandler from '../api/docs';
import gasHandler from '../api/gas';
import geminiHandler, {
  extractCleanJson,
  resolveGeminiModel,
  validateGeminiPayload,
} from '../api/gemini';

function createMockReq(opts: {
  method: string;
  body?: unknown;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  ip?: string;
}): ApiRequest {
  return {
    method: opts.method,
    body: opts.body,
    query: opts.query ?? {},
    headers: opts.headers ?? {},
    ip: opts.ip ?? '10.10.10.1',
  } as unknown as ApiRequest;
}

function createMockRes() {
  let statusCode = 200;
  let jsonBody: unknown = null;
  const headers: Record<string, string> = {};

  const res = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      jsonBody = data;
      return res;
    },
  } as unknown as ApiResponse;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody as Record<string, unknown>,
    getHeaders: () => headers,
  };
}

const VALID_TINY_BASE64 = Buffer.from('fake-jpeg-bytes-1234').toString('base64');

describe('Keamanan & Validasi Backend (/api)', () => {
  beforeEach(() => {
    clearRateLimitStore();
    process.env.SESSION_SECRET = 'rahasia-pengujian-badko-petarukan-32bytes!';
    process.env.PIN_KEPALA_TPQ = '778899';
    process.env.PIN_PIMPINAN = '112233';
    process.env.PIN_ADMIN = '445566';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.GAS_WEBAPP_URL = 'https://script.google.com/macros/s/test-gas/exec';
  });

  describe('Validasi Payload Gemini & Proxy', () => {
    it('menerima payload valid berisi hanya contents (1 teks + 1 gambar atau PDF)', () => {
      const result = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak data KK' },
              { inlineData: { mimeType: 'image/jpeg', data: VALID_TINY_BASE64 } },
            ],
          },
        ],
      });
      expect(result.valid).toBe(true);

      const pdfResult = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak data Formulir PDF' },
              { inlineData: { mimeType: 'application/pdf', data: VALID_TINY_BASE64 } },
            ],
          },
        ],
      });
      expect(pdfResult.valid).toBe(true);
    });

    it('menolak payload jika ada properti selain contents', () => {
      const result = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak' },
              { inlineData: { mimeType: 'image/jpeg', data: VALID_TINY_BASE64 } },
            ],
          },
        ],
        generationConfig: { temperature: 1 },
      });
      expect(result.valid).toBe(false);
    });

    it('menolak tipe gambar yang tidak diizinkan, base64 tidak valid, dan ukuran berlebih', () => {
      const badMime = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak' },
              { inlineData: { mimeType: 'image/gif', data: VALID_TINY_BASE64 } },
            ],
          },
        ],
      });
      expect(badMime.valid).toBe(false);

      const badB64 = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak' },
              { inlineData: { mimeType: 'image/png', data: 'bukan-base64!!!' } },
            ],
          },
        ],
      });
      expect(badB64.valid).toBe(false);

      const oversized = 'A'.repeat(7_200_000); // > 5 MB decoded
      const tooBig = validateGeminiPayload({
        contents: [
          {
            parts: [
              { text: 'Ekstrak' },
              { inlineData: { mimeType: 'image/jpeg', data: oversized } },
            ],
          },
        ],
      });
      expect(tooBig.valid).toBe(false);
    });

    it('menormalisasi alias model tidak valid seperti "gemini 3 flash" menjadi "gemini-4-hydrogen"', () => {
      expect(resolveGeminiModel(undefined)).toBe('gemini-4-hydrogen');
      expect(resolveGeminiModel('gemini 3 flash')).toBe('gemini-4-hydrogen');
      expect(resolveGeminiModel('models/gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
      expect(resolveGeminiModel('gemini-1.5-flash')).toBe('gemini-4-hydrogen');
      expect(resolveGeminiModel('gemini-3.5-flash-lite')).toBe('gemini-3.5-flash-lite');
    });

    it('mengirim API key lewat header x-goog-api-key (bukan URL) dengan mode JSON via SDK @google/genai', async () => {
      process.env.GEMINI_MODEL = 'gemini 3 flash';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"nama":"Santri Uji"}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const req = createMockReq({
        method: 'POST',
        body: {
          contents: [
            {
              parts: [
                { text: 'Ekstrak KK' },
                { inlineData: { mimeType: 'image/jpeg', data: VALID_TINY_BASE64 } },
              ],
            },
          ],
        },
      });
      const mock = createMockRes();
      await geminiHandler(req, mock.res);

      expect(mock.getStatus()).toBe(200);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
      expect(String(calledUrl)).toContain('/models/gemini-4-hydrogen:generateContent');
      expect(String(calledUrl)).not.toContain('key=');
      const headers = new Headers(calledInit?.headers);
      expect(headers.get('x-goog-api-key')).toBe('test-gemini-key');
      const sentBody = JSON.parse(String(calledInit?.body));
      expect(sentBody.generationConfig).toEqual({
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: 'LOW' },
      });

      expect(
        extractCleanJson('Berikut hasil:\n```json\n{"nama":"Santri"}\n```')
      ).toEqual({ nama: 'Santri' });
    });

    it('mengembalikan 504 saat permintaan ke Gemini timeout', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
        const abortErr = new Error('The operation was aborted');
        abortErr.name = 'AbortError';
        return Promise.reject(abortErr);
      });

      const req = createMockReq({
        method: 'POST',
        body: {
          contents: [
            {
              parts: [
                { text: 'Ekstrak KK' },
                { inlineData: { mimeType: 'image/jpeg', data: VALID_TINY_BASE64 } },
              ],
            },
          ],
        },
      });
      const mock = createMockRes();
      await geminiHandler(req, mock.res);
      expect(mock.getStatus()).toBe(504);
    });
  });

  describe('Token HMAC-SHA256 (Kedaluwarsa & Modifikasi)', () => {
    it('menolak token yang dimodifikasi dan token yang sudah kedaluwarsa (> 4 jam)', () => {
      const secret = process.env.SESSION_SECRET!;
      const now = 1_700_000_000_000;
      const token = signAuthToken('pimpinan', secret, now);

      // Token valid tepat sebelum kedaluwarsa
      const okResult = verifyAuthToken(token, secret, now + TOKEN_TTL_MS - 1000);
      expect(okResult.valid).toBe(true);

      // Token dimodifikasi
      const [payloadPart, sigPart] = token.split('.');
      const tamperedPayload = Buffer.from(
        JSON.stringify({ role: 'admin', iat: now, exp: now + TOKEN_TTL_MS })
      ).toString('base64url');
      const tampered = `${tamperedPayload}.${sigPart}`;
      const modResult = verifyAuthToken(tampered, secret, now + 1000);
      expect(modResult).toEqual({ valid: false, reason: 'signature' });

      // Token tidak rusak format tapi signature diubah 1 karakter
      const alteredSig = `${payloadPart}.${sigPart.slice(0, -1)}${sigPart.endsWith('A') ? 'B' : 'A'}`;
      expect(verifyAuthToken(alteredSig, secret, now + 1000).valid).toBe(false);

      // Token kedaluwarsa
      const expResult = verifyAuthToken(token, secret, now + TOKEN_TTL_MS + 1000);
      expect(expResult).toEqual({ valid: false, reason: 'expired' });
    });
  });

  describe('Pembatasan Percobaan PIN & Fail-Closed (/api/auth)', () => {
    it('gagal tertutup (500) jika PIN atau SESSION_SECRET belum diset', async () => {
      delete process.env.PIN_PIMPINAN;
      const req = createMockReq({ method: 'POST', body: { role: 'pimpinan', pin: '112233' } });
      const mock = createMockRes();
      await authHandler(req, mock.res);
      expect(mock.getStatus()).toBe(500);

      process.env.PIN_PIMPINAN = '112233';
      delete process.env.SESSION_SECRET;
      const mock2 = createMockRes();
      await authHandler(req, mock2.res);
      expect(mock2.getStatus()).toBe(500);
    });

    it('membatasi 8 percobaan salah per 10 menit per IP lalu mengembalikan 429', async () => {
      for (let i = 0; i < 8; i++) {
        const req = createMockReq({
          method: 'POST',
          ip: '192.168.1.50',
          body: { role: 'pimpinan', pin: '000000' },
        });
        const mock = createMockRes();
        await authHandler(req, mock.res);
        expect(mock.getStatus()).toBe(401);
      }

      // Percobaan ke-9 harus diblokir 429
      const blockedReq = createMockReq({
        method: 'POST',
        ip: '192.168.1.50',
        body: { role: 'pimpinan', pin: '112233' },
      });
      const blockedMock = createMockRes();
      await authHandler(blockedReq, blockedMock.res);
      expect(blockedMock.getStatus()).toBe(429);

      // IP lain tetap bisa login dengan PIN benar
      const otherIpReq = createMockReq({
        method: 'POST',
        ip: '192.168.1.51',
        body: { role: 'pimpinan', pin: '112233' },
      });
      const okMock = createMockRes();
      await authHandler(otherIpReq, okMock.res);
      expect(okMock.getStatus()).toBe(200);
      expect(okMock.getBody().ok).toBe(true);
      expect(typeof okMock.getBody().token).toBe('string');
    });

    it('memisahkan Operator, Kepala TPQ, Ketua BADKO, dan Admin melalui username dan password', async () => {
      process.env.USER_OPERATOR = 'op_petarukan';
      process.env.PASS_OPERATOR = 'pass-op-123';
      process.env.USER_KEPALA_TPQ = 'kepala_tpq_1';
      process.env.PASS_KEPALA_TPQ = 'pass-ktpq-123';
      process.env.USER_PIMPINAN = 'ketua_badko';
      process.env.PASS_PIMPINAN = 'pass-kepala-123';
      process.env.USER_ADMIN = 'admin_sistem';
      process.env.PASS_ADMIN = 'pass-admin-123';

      // Login Operator
      const opMock = createMockRes();
      await authHandler(
        createMockReq({
          method: 'POST',
          ip: '10.0.0.10',
          body: { username: 'op_petarukan', password: 'pass-op-123' },
        }),
        opMock.res
      );
      expect(opMock.getStatus()).toBe(200);
      expect(opMock.getBody().role).toBe('operator');

      // Login Kepala TPQ
      const ktpqMock = createMockRes();
      await authHandler(
        createMockReq({
          method: 'POST',
          ip: '10.0.0.14',
          body: { username: 'kepala_tpq_1', password: 'pass-ktpq-123' },
        }),
        ktpqMock.res
      );
      expect(ktpqMock.getStatus()).toBe(200);
      expect(ktpqMock.getBody().role).toBe('kepala_tpq');

      // Login Ketua BADKO (pimpinan)
      const pimMock = createMockRes();
      await authHandler(
        createMockReq({
          method: 'POST',
          ip: '10.0.0.11',
          body: { username: 'ketua_badko', password: 'pass-kepala-123' },
        }),
        pimMock.res
      );
      expect(pimMock.getStatus()).toBe(200);
      expect(pimMock.getBody().role).toBe('pimpinan');

      // Login Admin
      const admMock = createMockRes();
      await authHandler(
        createMockReq({
          method: 'POST',
          ip: '10.0.0.12',
          body: { username: 'admin_sistem', password: 'pass-admin-123' },
        }),
        admMock.res
      );
      expect(admMock.getStatus()).toBe(200);
      expect(admMock.getBody().role).toBe('admin');

      // Password salah -> 401
      const wrongMock = createMockRes();
      await authHandler(
        createMockReq({
          method: 'POST',
          ip: '10.0.0.13',
          body: { username: 'admin_sistem', password: 'salah' },
        }),
        wrongMock.res
      );
      expect(wrongMock.getStatus()).toBe(401);
    });
  });

  describe('Registri Dokumen & Verifikasi Publik (/api/docs)', () => {
    it('registri dokumen hanya untuk Kepala TPQ (Ketua BADKO, operator, admin, dan anonim ditolak)', async () => {
      const validDocPayload = {
        id: 'DOC-LPQ-23456789AB',
        nama: 'Ustadz Ahmad',
        jenisSurat: 'Surat Tugas Mengajar',
        lembaga: 'TPQ Al-Hidayah',
        tanggalTerbit: '11 Desember 2026',
      };

      // Tanpa token -> 401
      const noAuthMock = createMockRes();
      await docsHandler(
        createMockReq({ method: 'POST', body: validDocPayload }),
        noAuthMock.res
      );
      expect(noAuthMock.getStatus()).toBe(401);

      // Token Admin -> 403
      const adminToken = signAuthToken('admin', process.env.SESSION_SECRET!);
      const adminMock = createMockRes();
      await docsHandler(
        createMockReq({
          method: 'POST',
          body: validDocPayload,
          headers: { authorization: `Bearer ${adminToken}` },
        }),
        adminMock.res
      );
      expect(adminMock.getStatus()).toBe(403);

      // Token Ketua BADKO (pimpinan) -> 403 (persetujuan surat adalah kewenangan Kepala TPQ)
      const pimpinanToken = signAuthToken('pimpinan', process.env.SESSION_SECRET!);
      const pimpinanMock = createMockRes();
      await docsHandler(
        createMockReq({
          method: 'POST',
          body: validDocPayload,
          headers: { authorization: `Bearer ${pimpinanToken}` },
        }),
        pimpinanMock.res
      );
      expect(pimpinanMock.getStatus()).toBe(403);

      // Token Kepala TPQ -> 201
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ ok: true, status: 201 }), { status: 200 })
      );
      const kepalaTpqToken = signAuthToken('kepala_tpq', process.env.SESSION_SECRET!);
      const kepalaTpqMock = createMockRes();
      await docsHandler(
        createMockReq({
          method: 'POST',
          body: validDocPayload,
          headers: { authorization: `Bearer ${kepalaTpqToken}` },
        }),
        kepalaTpqMock.res
      );
      expect(kepalaTpqMock.getStatus()).toBe(201);
    });

    it('verifikasi menolak format ID salah (400) dan hanya mengembalikan kolom publik', async () => {
      const badReq = createMockReq({ method: 'GET', query: { id: 'INVALID-001' } });
      const badMock = createMockRes();
      await docsHandler(badReq, badMock.res);
      expect(badMock.getStatus()).toBe(400);

      // Upstream GAS mengembalikan banyak field termasuk data sensitif
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: true,
            status: 200,
            document: {
              id: 'DOC-LPQ-23456789AB',
              nama: 'Ustadz Ahmad',
              jenisSurat: 'Surat Tugas Mengajar',
              lembaga: 'TPQ Al-Hidayah',
              tanggalTerbit: '11 Desember 2026',
              status: 'Disetujui',
              nik: '3327091234560001',
              nomorHp: '08123456789',
              alamat: 'Rahasia Internal',
            },
          }),
          { status: 200 }
        )
      );

      const okReq = createMockReq({
        method: 'GET',
        query: { id: 'DOC-LPQ-23456789AB' },
      });
      const okMock = createMockRes();
      await docsHandler(okReq, okMock.res);
      expect(okMock.getStatus()).toBe(200);
      const doc = okMock.getBody().document as Record<string, unknown>;
      expect(Object.keys(doc).sort()).toEqual([
        'id',
        'jenisSurat',
        'lembaga',
        'nama',
        'status',
        'tanggalTerbit',
      ]);
      expect(doc.nik).toBeUndefined();
      expect(doc.nomorHp).toBeUndefined();
      expect(doc.alamat).toBeUndefined();
    });
  });

  describe('Endpoint Google Apps Script Proxy (/api/gas)', () => {
    it('menolak aksi tidak dikenal (400), melindungi get_stats untuk admin, dan meneruskan status 502 saat GAS gagal', async () => {
      const unknownMock = createMockRes();
      await gasHandler(
        createMockReq({ method: 'POST', body: { action: 'drop_table' } }),
        unknownMock.res
      );
      expect(unknownMock.getStatus()).toBe(400);

      // get_stats dengan token pimpinan ditolak 403
      const pimpinanToken = signAuthToken('pimpinan', process.env.SESSION_SECRET!);
      const forbiddenMock = createMockRes();
      await gasHandler(
        createMockReq({
          method: 'POST',
          body: { action: 'get_stats' },
          headers: { authorization: `Bearer ${pimpinanToken}` },
        }),
        forbiddenMock.res
      );
      expect(forbiddenMock.getStatus()).toBe(403);

      // GAS gagal -> status 502
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'));
      const adminToken = signAuthToken('admin', process.env.SESSION_SECRET!);
      const failMock = createMockRes();
      await gasHandler(
        createMockReq({
          method: 'POST',
          body: { action: 'get_stats' },
          headers: { authorization: `Bearer ${adminToken}` },
        }),
        failMock.res
      );
      expect(failMock.getStatus()).toBe(502);
    });

    it('memvalidasi 10 skor kuesioner SUS dan mengirim skorSus ke Apps Script', async () => {
      const invalidMock = createMockRes();
      await gasHandler(
        createMockReq({
          method: 'POST',
          body: {
            action: 'submit_kuisioner',
            respondenNama: 'Operator A',
            lembagaNama: 'TPQ Miftahul Ulum',
            peran: 'Operator LPQ',
            skor: [5, 1, 5],
          },
        }),
        invalidMock.res
      );
      expect(invalidMock.getStatus()).toBe(400);

      let forwardedBody = '';
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        forwardedBody = String(init?.body || '');
        return new Response(JSON.stringify({ ok: true, status: 200 }), { status: 200 });
      });

      const okMock = createMockRes();
      await gasHandler(
        createMockReq({
          method: 'POST',
          body: {
            action: 'submit_kuisioner',
            respondenNama: 'Operator A',
            lembagaNama: 'TPQ Miftahul Ulum',
            peran: 'Operator LPQ',
            device: 'Laptop/PC',
            skor: [5, 2, 4, 2, 5, 1, 4, 2, 4, 2],
            saran: 'Sangat membantu',
          },
        }),
        okMock.res
      );
      expect(okMock.getStatus()).toBe(200);
      expect(JSON.parse(forwardedBody).skorSus).toBe(82.5);
      expect(JSON.parse(forwardedBody).device).toBe('Laptop/PC');
    });
  });
});
