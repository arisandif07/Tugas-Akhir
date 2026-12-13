export interface WilayahItem {
  id: string;
  name: string;
}

const EMSIFA_HTTPS_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';
const IBNUX_HTTPS_URL = 'https://ibnux.github.io/data-indonesia';

const cache = new Map<string, WilayahItem[]>();

function normalizeItems(raw: unknown): WilayahItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const id = String(obj.id ?? '').trim();
      const name = String(obj.name ?? obj.nama ?? '').trim();
      if (!id || !name) return null;
      return { id, name };
    })
    .filter((item): item is WilayahItem => item !== null);
}

async function fetchJsonList(url: string): Promise<WilayahItem[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as unknown;
  const normalized = normalizeItems(data);
  if (!normalized.length) {
    throw new Error('Data kosong');
  }
  return normalized;
}

async function fetchWilayahWithFallback(
  emsifaPath: string,
  ibnuxPath: string
): Promise<WilayahItem[]> {
  const cached = cache.get(emsifaPath);
  if (cached) return cached;

  try {
    const primary = await fetchJsonList(`${EMSIFA_HTTPS_URL}/${emsifaPath}`);
    cache.set(emsifaPath, primary);
    return primary;
  } catch {
    const fallback = await fetchJsonList(`${IBNUX_HTTPS_URL}/${ibnuxPath}`);
    cache.set(emsifaPath, fallback);
    return fallback;
  }
}

export function fetchProvinces(): Promise<WilayahItem[]> {
  return fetchWilayahWithFallback('provinces.json', 'provinsi.json');
}

export function fetchRegencies(provinceId: string): Promise<WilayahItem[]> {
  if (!provinceId) return Promise.resolve([]);
  const id = encodeURIComponent(provinceId);
  return fetchWilayahWithFallback(`regencies/${id}.json`, `kabupaten/${id}.json`);
}

export function fetchDistricts(regencyId: string): Promise<WilayahItem[]> {
  if (!regencyId) return Promise.resolve([]);
  const id = encodeURIComponent(regencyId);
  return fetchWilayahWithFallback(`districts/${id}.json`, `kecamatan/${id}.json`);
}

export function fetchVillages(districtId: string): Promise<WilayahItem[]> {
  if (!districtId) return Promise.resolve([]);
  const id = encodeURIComponent(districtId);
  return fetchWilayahWithFallback(`villages/${id}.json`, `kelurahan/${id}.json`);
}

export function normalizeRegionLabel(input: string): string {
  return input
    .toUpperCase()
    .replace(/\b(KABUPATEN|KAB\.?|KOTA|KECAMATAN|KEC\.?|DESA|KELURAHAN|KEL\.?|PROVINSI|PROV\.?)\b/g, '')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchWilayahByName(
  items: WilayahItem[],
  extractedName: string
): WilayahItem | undefined {
  const target = normalizeRegionLabel(extractedName);
  if (!target) return undefined;

  const exact = items.find((item) => normalizeRegionLabel(item.name) === target);
  if (exact) return exact;

  return items.find((item) => {
    const candidate = normalizeRegionLabel(item.name);
    return candidate.includes(target) || target.includes(candidate);
  });
}
