import { authenticateRequest } from './_lib/auth.js';
import { isValidDocId } from './_lib/docId.js';
import { parseJsonBody, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';
import { forwardToGas } from './gas.js';

const ALLOWED_JENIS_SURAT = new Set([
  'Surat Tugas Mengajar',
  'Surat Keterangan Aktif',
  'Surat Rekomendasi',
]);

export interface PublicDocumentRecord {
  id: string;
  nama: string;
  jenisSurat: string;
  lembaga: string;
  tanggalTerbit: string;
  status: string;
}

export function sanitizePublicDocument(raw: Record<string, unknown>): PublicDocumentRecord {
  return {
    id: String(raw.id ?? ''),
    nama: String(raw.nama ?? ''),
    jenisSurat: String(raw.jenisSurat ?? ''),
    lembaga: String(raw.lembaga ?? ''),
    tanggalTerbit: String(raw.tanggalTerbit ?? ''),
    status: String(raw.status ?? 'Disetujui'),
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'GET') {
    const rawId = req.query?.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!isValidDocId(id)) {
      sendJson(res, 400, {
        ok: false,
        error: 'Format ID dokumen tidak valid. Gunakan format DOC-LPQ-XXXXXXXXXX.',
      });
      return;
    }

    const result = await forwardToGas({ action: 'verify_doc', id }, 'GET');
    if (result.status !== 200) {
      sendJson(res, result.status, result.data);
      return;
    }

    const docRaw = result.data.document as Record<string, unknown> | undefined;
    if (!docRaw || typeof docRaw !== 'object') {
      sendJson(res, 404, {
        ok: false,
        error: 'Dokumen dengan ID tersebut tidak terdaftar dalam sistem.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      document: sanitizePublicDocument(docRaw),
    });
    return;
  }

  if (req.method === 'POST') {
    const auth = authenticateRequest(req, 'kepala_tpq');
    if (!auth.ok) {
      sendJson(res, auth.status, { ok: false, error: auth.error });
      return;
    }

    const body = parseJsonBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { ok: false, error: 'Payload JSON tidak valid.' });
      return;
    }

    const { id, nama, jenisSurat, lembaga, tanggalTerbit, nomorSurat, pimpinanNama } =
      body as Record<string, unknown>;

    if (!isValidDocId(id)) {
      sendJson(res, 400, {
        ok: false,
        error: 'Format ID dokumen tidak valid (DOC-LPQ-XXXXXXXXXX).',
      });
      return;
    }
    if (typeof nama !== 'string' || nama.trim().length < 2) {
      sendJson(res, 400, { ok: false, error: 'Nama ustadz wajib diisi.' });
      return;
    }
    if (typeof jenisSurat !== 'string' || !ALLOWED_JENIS_SURAT.has(jenisSurat)) {
      sendJson(res, 400, { ok: false, error: 'Jenis surat tidak valid.' });
      return;
    }
    if (typeof lembaga !== 'string' || lembaga.trim().length < 2) {
      sendJson(res, 400, { ok: false, error: 'Nama lembaga LPQ wajib diisi.' });
      return;
    }
    if (typeof tanggalTerbit !== 'string' || tanggalTerbit.trim().length < 4) {
      sendJson(res, 400, { ok: false, error: 'Tanggal terbit wajib diisi.' });
      return;
    }

    const result = await forwardToGas(
      {
        action: 'register_doc',
        id,
        nama: nama.trim(),
        jenisSurat,
        lembaga: lembaga.trim(),
        tanggalTerbit: tanggalTerbit.trim(),
        nomorSurat: typeof nomorSurat === 'string' ? nomorSurat.trim() : '',
        pimpinanNama: typeof pimpinanNama === 'string' && pimpinanNama.trim() ? pimpinanNama.trim() : 'Kepala TPQ',
        status: 'Disetujui',
      },
      'POST'
    );

    if (result.status >= 400) {
      sendJson(res, result.status, result.data);
      return;
    }

    sendJson(res, 201, {
      ok: true,
      document: sanitizePublicDocument({
        id,
        nama: nama.trim(),
        jenisSurat,
        lembaga: lembaga.trim(),
        tanggalTerbit: tanggalTerbit.trim(),
        status: 'Disetujui',
      }),
    });
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
}
