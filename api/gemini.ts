import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { parseJsonBody, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PROMPT_LENGTH = 25000;
const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

export interface ValidatedGeminiPayload {
  contents: Array<{
    role?: string;
    parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    >;
  }>;
}

export type PayloadValidationResult =
  | { valid: true; payload: ValidatedGeminiPayload }
  | { valid: false; error: string };

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function estimateBase64Bytes(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

export function validateGeminiPayload(body: unknown): PayloadValidationResult {
  if (!isPlainObject(body)) {
    return { valid: false, error: 'Payload harus berupa objek JSON.' };
  }

  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'contents') {
    return {
      valid: false,
      error: 'Payload hanya boleh memiliki properti "contents".',
    };
  }

  const { contents } = body;
  if (!Array.isArray(contents) || contents.length !== 1) {
    return {
      valid: false,
      error: 'Properti "contents" harus berupa array berisi tepat 1 item.',
    };
  }

  const item = contents[0];
  if (!isPlainObject(item)) {
    return { valid: false, error: 'Item di dalam "contents" harus berupa objek.' };
  }

  const itemKeys = Object.keys(item);
  const allowedItemKeys = itemKeys.every((k) => k === 'parts' || k === 'role');
  if (!allowedItemKeys || !('parts' in item)) {
    return {
      valid: false,
      error: 'Item "contents" hanya boleh berisi properti "parts" (dan opsional "role").',
    };
  }
  if ('role' in item && item.role !== 'user') {
    return { valid: false, error: 'Properti "role" hanya boleh bernilai "user".' };
  }

  const { parts } = item;
  if (!Array.isArray(parts) || parts.length !== 2) {
    return {
      valid: false,
      error: 'Properti "parts" harus berisi tepat 2 elemen: satu teks dan satu gambar.',
    };
  }

  let textCount = 0;
  let imageCount = 0;

  for (const part of parts) {
    if (!isPlainObject(part)) {
      return { valid: false, error: 'Setiap elemen "parts" harus berupa objek.' };
    }
    const partKeys = Object.keys(part);
    if (partKeys.length !== 1) {
      return {
        valid: false,
        error: 'Setiap elemen "parts" hanya boleh memiliki satu properti ("text" atau "inlineData").',
      };
    }

    if ('text' in part) {
      if (typeof part.text !== 'string' || part.text.trim().length === 0) {
        return { valid: false, error: 'Bagian teks harus berupa string yang tidak kosong.' };
      }
      if (part.text.length > MAX_PROMPT_LENGTH) {
        return { valid: false, error: 'Teks prompt melebihi batas panjang maksimum.' };
      }
      textCount += 1;
    } else if ('inlineData' in part) {
      const inline = part.inlineData;
      if (!isPlainObject(inline)) {
        return { valid: false, error: 'Properti "inlineData" harus berupa objek.' };
      }
      const inlineKeys = Object.keys(inline);
      if (
        inlineKeys.length !== 2 ||
        !inlineKeys.includes('mimeType') ||
        !inlineKeys.includes('data')
      ) {
        return {
          valid: false,
          error: 'Properti "inlineData" hanya boleh berisi "mimeType" dan "data".',
        };
      }
      if (
        typeof inline.mimeType !== 'string' ||
        !ALLOWED_IMAGE_MIME_TYPES.has(inline.mimeType)
      ) {
        return {
          valid: false,
          error: 'Tipe berkas tidak diizinkan. Gunakan JPEG, PNG, WebP, atau PDF.',
        };
      }
      if (typeof inline.data !== 'string' || inline.data.length === 0) {
        return { valid: false, error: 'Data base64 berkas tidak boleh kosong.' };
      }
      if (inline.data.length % 4 !== 0 || !BASE64_REGEX.test(inline.data)) {
        return { valid: false, error: 'Data berkas bukan base64 yang valid.' };
      }
      if (estimateBase64Bytes(inline.data) > MAX_IMAGE_BYTES) {
        return {
          valid: false,
          error: 'Ukuran berkas melebihi batas maksimum 5 MB.',
        };
      }
      imageCount += 1;
    } else {
      return {
        valid: false,
        error: 'Elemen "parts" hanya mendukung properti "text" atau "inlineData".',
      };
    }
  }

  if (textCount !== 1 || imageCount !== 1) {
    return {
      valid: false,
      error: 'Permintaan harus berisi tepat satu bagian teks dan satu bagian gambar.',
    };
  }

  return { valid: true, payload: body as unknown as ValidatedGeminiPayload };
}

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const MODEL_ALIASES: Record<string, string> = {
  'gemini flash': 'gemini-4-hydrogen',
  'gemini 3 flash': 'gemini-4-hydrogen',
  'gemini 3.0 flash': 'gemini-4-hydrogen',
  'gemini 4 flash': 'gemini-4-hydrogen',
  'gemini hydrogen': 'gemini-4-hydrogen',
  'gemini 4 hydrogen': 'gemini-4-hydrogen',
  'gemini lite': 'gemini-3.5-flash-lite',
  'flash lite': 'gemini-3.5-flash-lite',
  'gemini 3.5 flash lite': 'gemini-3.5-flash-lite',
  'gemini carbon': 'gemini-4-carbon',
  'gemini 4 carbon': 'gemini-4-carbon',
  'gemini pro': 'gemini-4-neon',
  'gemini 4': 'gemini-4-neon',
  'gemini neon': 'gemini-4-neon',
  'gemini 4 neon': 'gemini-4-neon',
  'gemini argon': 'gemini-4-argon',
  'gemini 4 argon': 'gemini-4-argon',
};

export function resolveGeminiModel(rawModel?: string): string {
  const cleaned = (rawModel ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^models\//i, '')
    .trim();

  if (!cleaned) {
    return DEFAULT_GEMINI_MODEL;
  }

  const normalizedKey = cleaned.toLowerCase().replace(/\s+/g, ' ');
  if (MODEL_ALIASES[normalizedKey]) {
    return MODEL_ALIASES[normalizedKey];
  }
  if (DEPRECATED_MODELS.has(normalizedKey)) {
    return DEFAULT_GEMINI_MODEL;
  }

  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(cleaned)) {
    return DEFAULT_GEMINI_MODEL;
  }

  return cleaned;
}

export function extractCleanJson(text: string): unknown {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('JSON tidak valid');
  }
}

function extractGeminiErrorInfo(err: unknown): { status: number; message: string; isAbort: boolean } {
  if (err instanceof Error && err.name === 'AbortError') {
    return {
      status: 504,
      message: 'Permintaan ke layanan Gemini melewati batas waktu (504). Silakan coba lagi.',
      isAbort: true,
    };
  }

  const errObj = err as { status?: unknown; message?: unknown; cause?: unknown } | null;
  const rawStatus = typeof errObj?.status === 'number' ? errObj.status : 0;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';

  if (
    errObj?.cause instanceof Error &&
    errObj.cause.name === 'AbortError'
  ) {
    return {
      status: 504,
      message: 'Permintaan ke layanan Gemini melewati batas waktu (504). Silakan coba lagi.',
      isAbort: true,
    };
  }

  let message = rawMessage;
  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { message?: string; code?: number } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Gunakan rawMessage apa adanya
    }
  }

  const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;
  return {
    status,
    message: message || 'Gagal menghubungi layanan Gemini. Periksa koneksi jaringan server.',
    isAbort: false,
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan. Gunakan POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 500, {
      ok: false,
      error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
    });
    return;
  }

  const body = parseJsonBody(req);
  const validation = validateGeminiPayload(body);
  if (!validation.valid) {
    sendJson(res, 400, { ok: false, error: validation.error });
    return;
  }

  const model = resolveGeminiModel(process.env.GEMINI_MODEL);
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 120000;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: validation.payload.contents,
      config: {
        responseMimeType: 'application/json',
        ...(model.startsWith('gemini-4-')
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        abortSignal: controller.signal,
      },
    });

    clearTimeout(timer);

    const rawText = response.text;
    if (!rawText) {
      sendJson(res, 502, {
        ok: false,
        error: 'Layanan AI tidak mengembalikan hasil ekstraksi.',
      });
      return;
    }

    try {
      const parsed = extractCleanJson(rawText);
      sendJson(res, 200, {
        ok: true,
        data: parsed,
        rawText,
      });
    } catch {
      sendJson(res, 502, {
        ok: false,
        error: 'Respons AI bukan JSON yang valid. Silakan ulangi ekstraksi.',
      });
    }
  } catch (err: unknown) {
    clearTimeout(timer);
    const info = extractGeminiErrorInfo(err);
    sendJson(res, info.status, {
      ok: false,
      error: info.message,
    });
  }
}
