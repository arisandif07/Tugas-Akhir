import type {
  AuthRole,
  EdaranBadko,
  MudirData,
  ProfilLembaga,
  RombelRecord,
  SantriRecord,
  SaranaPrasaranaData,
  SuratPengajuan,
  TpqBinaanRecord,
  UstadzRecord,
} from '../types';

const TOKEN_PREFIX = 'badko_auth_token_';
const PROFIL_KEY = 'badko_profil_lembaga_v1';
const SANTRI_KEY = 'badko_santri_records_v1';
const USTADZ_KEY = 'badko_ustadz_records_v1';
const SURAT_KEY = 'badko_surat_pengajuan_v1';
const MUDIR_KEY = 'badko_mudir_data_v1';
const SARPRAS_KEY = 'badko_sarpras_data_v1';
const ROMBEL_KEY = 'badko_rombel_records_v1';
const TPQ_BINAAN_KEY = 'badko_tpq_binaan_v1';
const EDARAN_KEY = 'badko_edaran_koordinasi_v1';
const KEPALA_TTD_MAP_KEY = 'badko_kepala_ttd_map_v1';

export interface StoredSession {
  token: string;
  role: AuthRole;
  username?: string;
  expiresAt: number;
}

export function saveAuthSession(session: StoredSession): void {
  try {
    sessionStorage.setItem(`${TOKEN_PREFIX}${session.role}`, JSON.stringify(session));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

export function loadAuthSession(role: AuthRole): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(`${TOKEN_PREFIX}${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.token || typeof parsed.expiresAt !== 'number') return null;
    if (Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(`${TOKEN_PREFIX}${role}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthSession(role: AuthRole): void {
  try {
    sessionStorage.removeItem(`${TOKEN_PREFIX}${role}`);
  } catch {
    // Abaikan
  }
}

export function loadProfilLembaga(): ProfilLembaga | null {
  try {
    const raw = localStorage.getItem(PROFIL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProfilLembaga> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      pengujiNama: typeof parsed.pengujiNama === 'string' ? parsed.pengujiNama : '',
      jabatan: typeof parsed.jabatan === 'string' ? parsed.jabatan : 'Operator LPQ',
      lembagaNama: typeof parsed.lembagaNama === 'string' ? parsed.lembagaNama : '',
      nspq: typeof parsed.nspq === 'string' ? parsed.nspq : '',
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : '',
      alamatLembaga: typeof parsed.alamatLembaga === 'string' ? parsed.alamatLembaga : '',
      desa: typeof parsed.desa === 'string' ? parsed.desa : '',
      kecamatan: typeof parsed.kecamatan === 'string' ? parsed.kecamatan : 'PETARUKAN',
      kabupaten: typeof parsed.kabupaten === 'string' ? parsed.kabupaten : 'KABUPATEN PEMALANG',
      provinsi: typeof parsed.provinsi === 'string' ? parsed.provinsi : 'JAWA TENGAH',
      provinsiId: typeof parsed.provinsiId === 'string' ? parsed.provinsiId : '',
      kabupatenId: typeof parsed.kabupatenId === 'string' ? parsed.kabupatenId : '',
      kecamatanId: typeof parsed.kecamatanId === 'string' ? parsed.kecamatanId : '',
      desaId: typeof parsed.desaId === 'string' ? parsed.desaId : '',
      rt: typeof parsed.rt === 'string' ? parsed.rt : '',
      rw: typeof parsed.rw === 'string' ? parsed.rw : '',
      kodePos: typeof parsed.kodePos === 'string' ? parsed.kodePos : '',
      nomorHp: typeof parsed.nomorHp === 'string' ? parsed.nomorHp : '',
    };
  } catch {
    return null;
  }
}

export function saveProfilLembaga(profil: ProfilLembaga): void {
  try {
    localStorage.setItem(PROFIL_KEY, JSON.stringify(profil));
  } catch {
    // Abaikan
  }
}

export function loadSantriList(): SantriRecord[] {
  try {
    const raw = localStorage.getItem(SANTRI_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SantriRecord => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        ...item,
        alamat: item.alamat && typeof item.alamat === 'object' ? item.alamat : {
          provinsi: 'JAWA TENGAH',
          kabupaten: 'KABUPATEN PEMALANG',
          kecamatan: 'PETARUKAN',
          desa: '',
          jalan: '',
          rt: '',
          rw: '',
          kodePos: '',
        },
      }));
  } catch {
    return [];
  }
}

export function saveSantriList(list: SantriRecord[]): void {
  try {
    localStorage.setItem(SANTRI_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadUstadzList(): UstadzRecord[] {
  try {
    const raw = localStorage.getItem(USTADZ_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is UstadzRecord => Boolean(item && typeof item === 'object'))
      : [];
  } catch {
    return [];
  }
}

export function saveUstadzList(list: UstadzRecord[]): void {
  try {
    localStorage.setItem(USTADZ_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadSuratList(): SuratPengajuan[] {
  try {
    const raw = localStorage.getItem(SURAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is SuratPengajuan => Boolean(item && typeof item === 'object'))
      : [];
  } catch {
    return [];
  }
}

export function saveSuratList(list: SuratPengajuan[]): void {
  try {
    localStorage.setItem(SURAT_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadMudirData(): MudirData | null {
  try {
    const raw = localStorage.getItem(MUDIR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MudirData> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      nama: typeof parsed.nama === 'string' ? parsed.nama : '',
      nik: typeof parsed.nik === 'string' ? parsed.nik : '',
      jabatan: typeof parsed.jabatan === 'string' ? parsed.jabatan : 'Mudir / Kepala LPQ',
      noHp: typeof parsed.noHp === 'string' ? parsed.noHp : '',
      pendidikanTerakhir: typeof parsed.pendidikanTerakhir === 'string' ? parsed.pendidikanTerakhir : 'S1',
      noSkPengangkatan: typeof parsed.noSkPengangkatan === 'string' ? parsed.noSkPengangkatan : '',
      tanggalSk: typeof parsed.tanggalSk === 'string' ? parsed.tanggalSk : '',
      alamat: typeof parsed.alamat === 'string' ? parsed.alamat : '',
      ttdDataUrl: typeof parsed.ttdDataUrl === 'string' ? parsed.ttdDataUrl : '',
    };
  } catch {
    return null;
  }
}

export function saveMudirData(mudir: MudirData): void {
  try {
    localStorage.setItem(MUDIR_KEY, JSON.stringify(mudir));
  } catch {
    // Abaikan
  }
}

export const DEFAULT_SARPRAS: SaranaPrasaranaData = {
  luasTanahM2: '',
  luasBangunanM2: '',
  statusTanah: 'Milik Sendiri / Wakaf',
  jumlahRuangan: '0',
  sumberListrik: 'Ada (PLN)',
  koneksiInternet: 'Ada',
  items: [],
};

export function loadSarprasData(): SaranaPrasaranaData {
  try {
    const raw = localStorage.getItem(SARPRAS_KEY);
    if (!raw) return DEFAULT_SARPRAS;
    const parsed = JSON.parse(raw) as Partial<SaranaPrasaranaData> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SARPRAS;
    return {
      ...DEFAULT_SARPRAS,
      ...parsed,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return DEFAULT_SARPRAS;
  }
}

export function saveSarprasData(data: SaranaPrasaranaData): void {
  try {
    localStorage.setItem(SARPRAS_KEY, JSON.stringify(data));
  } catch {
    // Abaikan
  }
}

export function loadRombelList(): RombelRecord[] {
  try {
    const raw = localStorage.getItem(ROMBEL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is RombelRecord => Boolean(item && typeof item === 'object'))
      : [];
  } catch {
    return [];
  }
}

export function saveRombelList(list: RombelRecord[]): void {
  try {
    localStorage.setItem(ROMBEL_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadTpqBinaanList(): TpqBinaanRecord[] {
  try {
    const raw = localStorage.getItem(TPQ_BINAAN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is TpqBinaanRecord => Boolean(item && typeof item === 'object'))
      : [];
  } catch {
    return [];
  }
}

export function saveTpqBinaanList(list: TpqBinaanRecord[]): void {
  try {
    localStorage.setItem(TPQ_BINAAN_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadEdaranBadkoList(): EdaranBadko[] {
  try {
    const raw = localStorage.getItem(EDARAN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is EdaranBadko => Boolean(item && typeof item === 'object'))
      : [];
  } catch {
    return [];
  }
}

export function saveEdaranBadkoList(list: EdaranBadko[]): void {
  try {
    localStorage.setItem(EDARAN_KEY, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

export function loadKepalaTtdMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEPALA_TTD_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && value.startsWith('data:image/')) {
        clean[key] = value;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveKepalaTtdMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(KEPALA_TTD_MAP_KEY, JSON.stringify(map));
  } catch {
    // Abaikan
  }
}

