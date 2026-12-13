import type { IncomingMessage, ServerResponse } from 'http';

export interface ApiRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: unknown): ApiResponse | void;
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return undefined;
  const val = headers[key];
  if (Array.isArray(val)) return val[0];
  return val;
}

export function getClientIp(req: ApiRequest): string {
  const forwarded = getHeaderValue(req.headers || {}, 'x-forwarded-for');
  if (forwarded && typeof forwarded === 'string') {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = getHeaderValue(req.headers || {}, 'x-real-ip');
  if (realIp && typeof realIp === 'string') {
    return realIp.trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

export function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): void {
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.status(statusCode).json(payload);
}

export function parseJsonBody(req: ApiRequest): unknown {
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return req.body;
}
