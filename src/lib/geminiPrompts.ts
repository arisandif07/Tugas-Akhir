export interface SantriKkExtractionResult {
  noKk?: string;
  nama?: string;
  tempatLahir?: string;
  tglLahir?: string;
  jenisKelamin?: string;
  agama?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  desa?: string;
  rt?: string;
  rw?: string;
  alamatLengkap?: string;
  kodePos?: string;
  statusAyah?: string;
  ayahNik?: string;
  ayahNama?: string;
  ayahTempatLahir?: string;
  ayahTglLahir?: string;
  ayahPekerjaan?: string;
  ayahEstimasiGaji?: string;
  statusIbu?: string;
  ibuNik?: string;
  ibuNama?: string;
  ibuTempatLahir?: string;
  ibuTglLahir?: string;
  ibuPekerjaan?: string;
  ibuEstimasiGaji?: string;
  waliNama?: string;
  waliHubungan?: string;
}

export interface UstadzKtpExtractionResult {
  nik?: string;
  gelarDepan?: string;
  nama?: string;
  gelarBelakang?: string;
  tempatLahir?: string;
  tglLahir?: string;
  jenisKelamin?: string;
  agama?: string;
  golonganDarah?: string;
  statusPerkawinan?: string;
  pekerjaan?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  desa?: string;
  rt?: string;
  rw?: string;
  alamatLengkap?: string;
}

export interface UstadzKkExtractionResult {
  ibuNama?: string;
  noKk?: string;
  namaPasangan?: string;
  jumlahAnak?: string | number;
}

export function buildSantriKkPrompt(targetNik: string): string {
  return `Ekstrak data dari Kartu Keluarga (KK). 1. Cari anak dengan NIK: ${targetNik.trim()}. 2. PASTIKAN membaca kolom AGAMA pada anak tersebut. 3. Lihat nama Ayah dan Ibu dari anak tersebut, dan TETAP tuliskan ke "ayahNama" dan "ibuNama". 4. CARI APAKAH AYAH/IBU TERSEBUT ADA DI DALAM DAFTAR ANGGOTA KELUARGA KK INI? 5. JIKA ADA: Ekstrak detailnya dan WAJIB set "statusAyah" dan "statusIbu" menjadi "Hidup". 6. JIKA TIDAK ADA DI KK INI (Misal santri menumpang KK): Kosongkan detail NIK/TTL/Pekerjaan mereka, dan WAJIB set "statusAyah" dan "statusIbu" menjadi "Meninggal" (ini kode sistem bahwa mereka tidak tercatat di dokumen KK ini), lalu cari orang dengan usia PALING TUA di dalam KK ini untuk dijadikan "waliNama", dan tentukan "waliHubungan" (misal Kakek/Paman).

Berikan HANYA format JSON:
{"noKk":"","nama":"","tempatLahir":"","tglLahir":"DD/MM/YYYY","jenisKelamin":"Laki-laki/Perempuan","agama":"","provinsi":"","kabupaten":"","kecamatan":"","desa":"","rt":"","rw":"","alamatLengkap":"","kodePos":"","statusAyah":"Hidup/Meninggal","ayahNik":"","ayahNama":"","ayahTempatLahir":"","ayahTglLahir":"DD/MM/YYYY","ayahPekerjaan":"","ayahEstimasiGaji":"","statusIbu":"Hidup/Meninggal","ibuNik":"","ibuNama":"","ibuTempatLahir":"","ibuTglLahir":"DD/MM/YYYY","ibuPekerjaan":"","ibuEstimasiGaji":"","waliNama":"","waliHubungan":""}`;
}

export function buildUstadzKtpPrompt(): string {
  return `Ekstrak data dari KTP ini. 1. PASTIKAN mengekstrak kolom AGAMA dan GOLONGAN DARAH. 2. Ekstrak Status Perkawinan (konversi nilai ke salah satu dari 3 opsi ini: Belum Kawin, Kawin, atau Janda/Duda).

Berikan HANYA format JSON:
{"nik":"","gelarDepan":"","nama":"","gelarBelakang":"","tempatLahir":"","tglLahir":"DD/MM/YYYY","jenisKelamin":"Laki-laki/Perempuan","agama":"","golonganDarah":"","statusPerkawinan":"","pekerjaan":"","provinsi":"","kabupaten":"","kecamatan":"","desa":"","rt":"","rw":"","alamatLengkap":""}`;
}

export function buildUstadzKkPrompt(targetNama: string, targetNik: string): string {
  return `Ekstrak informasi dari Kartu Keluarga ini untuk target utama bernama: ${targetNama.trim()} (NIK: ${targetNik.trim()}). 1. Temukan nama Ibu Kandung dari target. 2. Ambil Nomor KK (biasanya berukuran besar di bagian atas). 3. Jika status perkawinan target adalah Kawin/Cerai, temukan nama Suami/Istri (jika ada tercantum di KK ini). 4. Hitung jumlah anak dari target tersebut.

Berikan HANYA format JSON (tanpa awalan markdown) dengan format persis berikut:
{"ibuNama":"","noKk":"","namaPasangan":"","jumlahAnak":""}`;
}

export function normalizeJenisKelamin(value?: unknown): 'Laki-laki' | 'Perempuan' | '' {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return '';
  if (raw === 'L' || raw.includes('LAKI') || raw.includes('PRIA') || raw === 'MALE') {
    return 'Laki-laki';
  }
  if (raw === 'P' || raw.includes('PEREMPUAN') || raw.includes('WANITA') || raw === 'FEMALE') {
    return 'Perempuan';
  }
  return '';
}

export function normalizeStatusPerkawinan(
  value?: unknown
): 'Belum Kawin' | 'Kawin' | 'Janda/Duda' | string {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return '';
  if (raw.includes('BELUM')) return 'Belum Kawin';
  if (raw.includes('CERAI') || raw.includes('JANDA') || raw.includes('DUDA') || raw.includes('MATI')) {
    return 'Janda/Duda';
  }
  if (raw.includes('KAWIN') || raw.includes('NIKAH')) return 'Kawin';
  return String(value ?? '').trim();
}

export function normalizeStatusOrtu(value?: unknown): 'Hidup' | 'Meninggal' | '' {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return '';
  if (
    raw.includes('MENINGGAL') ||
    raw.includes('ALMARHUM') ||
    raw.includes('WAFAT') ||
    raw.includes('TIDAK ADA')
  ) {
    return 'Meninggal';
  }
  if (raw.includes('HIDUP') || raw.includes('ADA')) {
    return 'Hidup';
  }
  return '';
}

export function extractJsonFromGeminiText<T = Record<string, unknown>>(text: string): T {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('Respons AI bukan format JSON yang valid.');
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiExtraction<T = Record<string, unknown>>(
  prompt: string,
  base64Image: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg'
): Promise<T> {
  const retryDelays = [1000, 2000, 4000];
  let lastError: Error = new Error('Gagal mengekstrak dokumen.');

  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    let nonRetryable = false;
    try {
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: base64Image,
                  },
                },
              ],
            },
          ],
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        data?: T;
        error?: string | { message?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      } | null;

      if (response.ok && payload?.ok && payload.data) {
        return payload.data;
      }

      // Kompatibilitas dengan respons mentah gaya Tugas_akhir/api/gemini.js
      const candidateText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (response.ok && typeof candidateText === 'string' && candidateText.trim()) {
        return extractJsonFromGeminiText<T>(candidateText);
      }

      const rawError =
        typeof payload?.error === 'string'
          ? payload.error
          : payload?.error?.message || `Gagal mengekstrak dokumen (status ${response.status}).`;

      // Jangan ulangi jika error validasi / konfigurasi 4xx selain 429
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        nonRetryable = true;
      }
      lastError = new Error(rawError);
    } catch (err: unknown) {
      lastError =
        err instanceof Error ? err : new Error('Gagal menghubungi layanan ekstraksi AI.');
    }

    if (nonRetryable) {
      throw lastError;
    }

    if (attempt < retryDelays.length - 1) {
      await sleep(retryDelays[attempt]);
    }
  }

  throw lastError;
}
