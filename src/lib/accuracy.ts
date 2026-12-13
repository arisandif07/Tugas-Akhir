export interface AccuracyRow {
  field: string;
  expectedRaw: string;
  actualRaw: string;
  expectedNorm: string;
  actualNorm: string;
  match: boolean;
}

export interface AccuracyReport {
  totalFields: number;
  matchedFields: number;
  accuracyPercent: number;
  rows: AccuracyRow[];
}

const INDONESIAN_MONTHS: Record<string, string> = {
  januari: '01',
  jan: '01',
  februari: '02',
  feb: '02',
  pebruari: '02',
  maret: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  agustus: '08',
  agu: '08',
  agt: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  okt: '10',
  november: '11',
  nov: '11',
  nopember: '11',
  desember: '12',
  des: '12',
};

export function calculateEfficiencyPercent(
  manualAvgSeconds: number,
  aiAvgSeconds: number
): number {
  if (!Number.isFinite(manualAvgSeconds) || manualAvgSeconds <= 0) return 0;
  if (!Number.isFinite(aiAvgSeconds)) return 0;
  const pct = ((manualAvgSeconds - aiAvgSeconds) / manualAvgSeconds) * 100;
  return Math.round(pct * 100) / 100;
}

function normalizeDateString(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  // YYYY-MM-DD or YYYY/MM/DD
  let m = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    return `${m[3].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[1]}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
  }

  // D MMMM YYYY (e.g. "12 Mei 2012")
  m = cleaned.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (m && INDONESIAN_MONTHS[m[2]]) {
    return `${m[1].padStart(2, '0')}/${INDONESIAN_MONTHS[m[2]]}/${m[3]}`;
  }

  return cleaned.replace(/[^a-z0-9/]/g, '');
}

export function normalizeFieldValue(fieldKey: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  if (!str) return '';

  const keyLower = fieldKey.toLowerCase();

  // NIK, No KK, Kode Pos -> angka saja
  if (
    keyLower.includes('nik') ||
    keyLower.includes('nokk') ||
    keyLower.includes('no_kk') ||
    keyLower.includes('kodepos')
  ) {
    return str.replace(/\D/g, '');
  }

  // Tanggal -> DD/MM/YYYY
  if (keyLower.includes('tgl') || keyLower.includes('tanggal')) {
    return normalizeDateString(str);
  }

  // Teks umum -> huruf kecil, hapus tanda baca, spasi tunggal
  return str
    .toLowerCase()
    .replace(/[.,;:'"!?()\-_/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function flattenObject(
  obj: Record<string, unknown>,
  prefix: string = ''
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(result, flattenObject(v as Record<string, unknown>, fullKey));
    } else {
      result[fullKey] = v;
    }
  }
  return result;
}

export function compareExtraction(
  groundTruth: Record<string, unknown>,
  extracted: Record<string, unknown>
): AccuracyReport {
  const expectedFlat = flattenObject(groundTruth);
  const actualFlat = flattenObject(extracted);

  const rows: AccuracyRow[] = Object.entries(expectedFlat).map(([field, expectedVal]) => {
    const actualVal = actualFlat[field];
    const expectedRaw = expectedVal === null || expectedVal === undefined ? '' : String(expectedVal);
    const actualRaw = actualVal === null || actualVal === undefined ? '' : String(actualVal);
    const expectedNorm = normalizeFieldValue(field, expectedRaw);
    const actualNorm = normalizeFieldValue(field, actualRaw);
    const match = expectedNorm === actualNorm;
    return {
      field,
      expectedRaw,
      actualRaw,
      expectedNorm,
      actualNorm,
      match,
    };
  });

  const totalFields = rows.length;
  const matchedFields = rows.filter((r) => r.match).length;
  const accuracyPercent =
    totalFields > 0 ? Math.round((matchedFields / totalFields) * 10000) / 100 : 0;

  return {
    totalFields,
    matchedFields,
    accuracyPercent,
    rows,
  };
}
