import { authenticateRequest } from './_lib/auth.js';
import { parseJsonBody, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';

const ALLOWED_ACTIONS = new Set(['log_eksperimen', 'submit_kuisioner', 'get_stats']);

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

export async function forwardToGas(
  payload: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST'
): Promise<{ status: number; data: Record<string, unknown> }> {
  const gasUrl = process.env.GAS_WEBAPP_URL?.trim();
  if (!gasUrl) {
    return {
      status: 500,
      data: { ok: false, error: 'GAS_WEBAPP_URL belum dikonfigurasi di server.' },
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(gasUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Protokol URL tidak valid');
    }
  } catch {
    return {
      status: 500,
      data: { ok: false, error: 'Format GAS_WEBAPP_URL tidak valid.' },
    };
  }

  const gasToken = process.env.GAS_API_TOKEN?.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    let response: Response;
    if (method === 'GET') {
      for (const [k, v] of Object.entries(payload)) {
        if (v !== undefined && v !== null) {
          parsedUrl.searchParams.set(k, String(v));
        }
      }
      if (gasToken) {
        parsedUrl.searchParams.set('apiToken', gasToken);
      }
      response = await fetch(parsedUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
    } else {
      response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          ...(gasToken ? { apiToken: gasToken } : {}),
        }),
        redirect: 'follow',
        signal: controller.signal,
      });
    }

    clearTimeout(timer);

    const text = await response.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        status: 502,
        data: {
          ok: false,
          error: 'Respon Google Apps Script tidak valid (bukan JSON).',
        },
      };
    }

    if (!response.ok) {
      return {
        status: response.status >= 400 ? response.status : 502,
        data: {
          ok: false,
          error:
            (typeof parsed.error === 'string' && parsed.error) ||
            `Google Apps Script mengembalikan status ${response.status}.`,
        },
      };
    }

    const appStatus =
      typeof parsed.status === 'number'
        ? parsed.status
        : typeof parsed.httpStatus === 'number'
          ? parsed.httpStatus
          : parsed.ok === false
            ? 502
            : 200;

    if (parsed.ok === false || appStatus >= 400) {
      return {
        status: appStatus >= 400 && appStatus < 600 ? appStatus : 502,
        data: {
          ok: false,
          error:
            (typeof parsed.error === 'string' && parsed.error) ||
            'Operasi Google Apps Script gagal.',
        },
      };
    }

    return { status: appStatus, data: parsed };
  } catch (err: unknown) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        status: 502,
        data: { ok: false, error: 'Koneksi ke Google Apps Script melewati batas waktu.' },
      };
    }
    return {
      status: 502,
      data: { ok: false, error: 'Tidak dapat menghubungi server Google Apps Script.' },
    };
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan. Gunakan POST.' });
    return;
  }

  const body = parseJsonBody(req);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { ok: false, error: 'Format payload JSON tidak valid.' });
    return;
  }

  const record = body as Record<string, unknown>;
  const action = record.action;
  if (typeof action !== 'string' || !ALLOWED_ACTIONS.has(action)) {
    sendJson(res, 400, { ok: false, error: 'Aksi tidak dikenal.' });
    return;
  }

  if (action === 'get_stats') {
    const auth = authenticateRequest(req, 'admin');
    if (!auth.ok) {
      sendJson(res, auth.status, { ok: false, error: auth.error });
      return;
    }
    const result = await forwardToGas({ action: 'get_stats' }, 'POST');
    sendJson(res, result.status, result.data);
    return;
  }

  if (action === 'log_eksperimen') {
    const { pengujiNama, lembagaNama, jenisEntri, metode, durasiDetik, jumlahField } =
      record;
    if (
      !isNonEmptyString(pengujiNama) ||
      !isNonEmptyString(lembagaNama) ||
      (jenisEntri !== 'santri' && jenisEntri !== 'ustadz') ||
      (metode !== 'manual' && metode !== 'ekstraksi') ||
      typeof durasiDetik !== 'number' ||
      !Number.isFinite(durasiDetik) ||
      durasiDetik < 0
    ) {
      sendJson(res, 400, {
        ok: false,
        error: 'Data log eksperimen tidak lengkap atau tidak valid.',
      });
      return;
    }

    const result = await forwardToGas(
      {
        action: 'log_eksperimen',
        pengujiNama: pengujiNama.trim(),
        lembagaNama: lembagaNama.trim(),
        jenisEntri,
        metode,
        durasiDetik: Math.round(durasiDetik * 100) / 100,
        jumlahField: typeof jumlahField === 'number' ? jumlahField : 0,
        timestamp: new Date().toISOString(),
      },
      'POST'
    );
    sendJson(res, result.status, result.data);
    return;
  }

  if (action === 'submit_kuisioner') {
    const { respondenNama, lembagaNama, peran, device, skor, saran } = record;
    if (
      !isNonEmptyString(respondenNama) ||
      !isNonEmptyString(lembagaNama) ||
      !isNonEmptyString(peran) ||
      !Array.isArray(skor) ||
      skor.length !== 10 ||
      !skor.every((n) => Number.isInteger(n) && n >= 1 && n <= 5)
    ) {
      sendJson(res, 400, {
        ok: false,
        error: 'Data kuesioner SUS harus mencakup 10 pernyataan skala Likert 1–5.',
      });
      return;
    }

    const numericScores = skor as number[];
    const susTotal = numericScores.reduce<number>(
      (acc, val, idx) => acc + (idx % 2 === 0 ? val - 1 : 5 - val),
      0
    );
    const skorSus = Math.round(susTotal * 2.5 * 100) / 100;

    const result = await forwardToGas(
      {
        action: 'submit_kuisioner',
        respondenNama: respondenNama.trim(),
        lembagaNama: lembagaNama.trim(),
        peran: peran.trim(),
        device: typeof device === 'string' ? device.trim().slice(0, 60) : '',
        skor: numericScores,
        skorSus,
        saran: typeof saran === 'string' ? saran.trim().slice(0, 1000) : '',
        timestamp: new Date().toISOString(),
      },
      'POST'
    );
    sendJson(res, result.status, result.data);
    return;
  }
}
