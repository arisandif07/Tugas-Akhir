import type { MudirData, ProfilLembaga, SuratPengajuan, TpqBinaanRecord } from '../types';

export function isLegacyBadkoSigner(value?: string | null): boolean {
  const normalized = (value || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized.includes('ketua badko') ||
    normalized.includes('pengurus badko') ||
    normalized === 'badko lpq' ||
    normalized === 'badko lpq petarukan'
  );
}

export function isGenericKepalaLabel(value?: string | null): boolean {
  const normalized = (value || '').trim().toLowerCase();
  return (
    !normalized ||
    normalized === 'kepala tpq' ||
    normalized === 'kepala lpq' ||
    normalized === 'menunggu kepala tpq'
  );
}

function cleanValidPersonName(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed || isLegacyBadkoSigner(trimmed) || isGenericKepalaLabel(trimmed)) {
    return '';
  }
  return trimmed;
}

export function findMatchingTpqBinaan(
  tpqBinaanList: TpqBinaanRecord[] | undefined,
  lembagaNama?: string | null
): TpqBinaanRecord | undefined {
  if (!tpqBinaanList || tpqBinaanList.length === 0) return undefined;
  const target = (lembagaNama || '').trim().toLowerCase();
  if (!target) return undefined;
  return tpqBinaanList.find((item) => item.namaTpq.trim().toLowerCase() === target);
}

export interface ResolveSuratSignerParams {
  surat: SuratPengajuan;
  profil?: ProfilLembaga | null;
  mudir?: MudirData | null;
  selectedTpq?: TpqBinaanRecord | null;
  tpqBinaanList?: TpqBinaanRecord[];
  overrideNama?: string;
  overrideTtdDataUrl?: string;
}

export interface ResolvedSuratSigner {
  lembagaNama: string;
  lembagaNspq: string;
  alamatLembaga: string;
  pimpinanNama: string;
  pimpinanJabatan: string;
  ttdDataUrl: string;
}

function cleanTtdDataUrl(value?: string | null): string {
  const trimmed = (value || '').trim();
  return trimmed.startsWith('data:image/') ? trimmed : '';
}

export function resolveSuratSigner({
  surat,
  profil,
  mudir,
  selectedTpq,
  tpqBinaanList,
  overrideNama,
  overrideTtdDataUrl,
}: ResolveSuratSignerParams): ResolvedSuratSigner {
  const effectiveSelectedTpq =
    selectedTpq ?? findMatchingTpqBinaan(tpqBinaanList, surat.lembagaNama || profil?.lembagaNama);

  const rawSuratLembaga = (surat.lembagaNama || '').trim();
  const lembagaNama = (
    (selectedTpq?.namaTpq || '').trim() ||
    (rawSuratLembaga && !isLegacyBadkoSigner(rawSuratLembaga) ? rawSuratLembaga : '') ||
    (profil?.lembagaNama || '').trim() ||
    "Lembaga Pendidikan Al-Qur'an"
  ).trim();

  const rawSelectedNspq = (effectiveSelectedTpq?.nspq || '').trim();
  const lembagaNspq = (
    (rawSelectedNspq && rawSelectedNspq !== '-' ? rawSelectedNspq : '') ||
    (surat.lembagaNspq || '').trim() ||
    (profil?.nspq || '').trim()
  ).trim();

  const alamatProfil = [
    profil?.alamatLembaga,
    profil?.desa ? `Desa ${profil.desa}` : '',
    profil?.kecamatan ? `Kec. ${profil.kecamatan}` : '',
    profil?.kabupaten,
    profil?.provinsi,
  ]
    .filter(Boolean)
    .join(', ');

  const alamatSelectedTpq = [
    effectiveSelectedTpq?.desa && effectiveSelectedTpq.desa !== '-'
      ? `Desa ${effectiveSelectedTpq.desa}`
      : '',
    effectiveSelectedTpq?.kecamatan ? `Kec. ${effectiveSelectedTpq.kecamatan}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const alamatLembaga = (
    (surat.alamatLembaga || '').trim() ||
    alamatProfil ||
    alamatSelectedTpq
  ).trim();

  const validOverrideNama = cleanValidPersonName(overrideNama);
  const validSuratNama = cleanValidPersonName(surat.pimpinanNama);
  const validMudirNama = cleanValidPersonName(mudir?.nama);
  const validTpqKepala = cleanValidPersonName(effectiveSelectedTpq?.kepalaTpq);

  let pimpinanNama = 'Kepala TPQ';
  if (surat.status === 'Disetujui') {
    pimpinanNama =
      validSuratNama ||
      validOverrideNama ||
      validTpqKepala ||
      validMudirNama ||
      'Kepala TPQ';
  } else {
    pimpinanNama =
      validOverrideNama ||
      (selectedTpq ? validTpqKepala : '') ||
      validMudirNama ||
      validTpqKepala ||
      validSuratNama ||
      'Kepala TPQ';
  }

  const rawSuratJabatan = (surat.pimpinanJabatan || '').trim();
  const validSuratJabatan =
    rawSuratJabatan && !isLegacyBadkoSigner(rawSuratJabatan) ? rawSuratJabatan : '';

  const rawMudirJabatan = (mudir?.jabatan || '').trim();
  const validCustomMudirJabatan =
    rawMudirJabatan &&
    !isLegacyBadkoSigner(rawMudirJabatan) &&
    rawMudirJabatan.toLowerCase() !== 'mudir / kepala tpq' &&
    rawMudirJabatan.toLowerCase() !== 'kepala tpq'
      ? rawMudirJabatan
      : '';

  const defaultLembagaFallback = "Lembaga Pendidikan Al-Qur'an";
  const jabatanDariLembaga =
    lembagaNama && lembagaNama !== defaultLembagaFallback ? `Kepala ${lembagaNama}` : 'Kepala TPQ';

  let pimpinanJabatan = jabatanDariLembaga;
  if (selectedTpq?.namaTpq?.trim()) {
    pimpinanJabatan = `Kepala ${selectedTpq.namaTpq.trim()}`;
  } else if (surat.status === 'Disetujui' && validSuratJabatan) {
    pimpinanJabatan = validSuratJabatan;
  } else if (lembagaNama && lembagaNama !== defaultLembagaFallback) {
    pimpinanJabatan = `Kepala ${lembagaNama}`;
  } else if (validCustomMudirJabatan) {
    pimpinanJabatan = validCustomMudirJabatan;
  } else if (validSuratJabatan) {
    pimpinanJabatan = validSuratJabatan;
  }

  const validOverrideTtd = cleanTtdDataUrl(overrideTtdDataUrl);
  const validSuratTtd = cleanTtdDataUrl(surat.ttdDataUrl);
  const validMudirTtd = cleanTtdDataUrl(mudir?.ttdDataUrl);

  const ttdDataUrl =
    surat.status === 'Disetujui'
      ? validSuratTtd || validOverrideTtd || validMudirTtd
      : validOverrideTtd || validMudirTtd || validSuratTtd;

  return {
    lembagaNama,
    lembagaNspq,
    alamatLembaga,
    pimpinanNama,
    pimpinanJabatan,
    ttdDataUrl,
  };
}
