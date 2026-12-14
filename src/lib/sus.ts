export interface SusStatement {
  number: number;
  text: string;
  polarity: 'positif' | 'negatif';
}

export interface SusInterpretation {
  score: number;
  acceptability: 'Acceptable' | 'Marginal' | 'Not Acceptable';
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  adjective: 'Best Imaginable' | 'Excellent' | 'Good' | 'OK' | 'Poor';
  summary: string;
}

export const KUESIONER_DEVICE_OPTIONS = [
  'Ponsel Android',
  'iPhone',
  'Laptop/PC',
  'Tablet',
] as const;

export type KuesionerDeviceOption = (typeof KUESIONER_DEVICE_OPTIONS)[number];

export const SUS_LIKERT_OPTIONS: Array<{ value: number; short: string; label: string }> = [
  { value: 1, short: 'STS', label: 'Sangat Tidak Setuju' },
  { value: 2, short: 'TS', label: 'Tidak Setuju' },
  { value: 3, short: 'N', label: 'Ragu-ragu / Netral' },
  { value: 4, short: 'S', label: 'Setuju' },
  { value: 5, short: 'SS', label: 'Sangat Setuju' },
];

// 10 Pernyataan System Usability Scale (SUS) Bahasa Indonesia
// (adaptasi Sharfina & Santoso / panduan edisusilo.com)
export const SUS_STATEMENTS: SusStatement[] = [
  {
    number: 1,
    text: 'Saya berpikir akan menggunakan sistem ini lagi.',
    polarity: 'positif',
  },
  {
    number: 2,
    text: 'Saya merasa sistem ini rumit untuk digunakan.',
    polarity: 'negatif',
  },
  {
    number: 3,
    text: 'Saya merasa sistem ini mudah digunakan.',
    polarity: 'positif',
  },
  {
    number: 4,
    text: 'Saya membutuhkan bantuan dari orang lain atau teknisi dalam menggunakan sistem ini.',
    polarity: 'negatif',
  },
  {
    number: 5,
    text: 'Saya merasa fitur-fitur sistem ini berjalan dengan semestinya.',
    polarity: 'positif',
  },
  {
    number: 6,
    text: 'Saya merasa ada banyak hal yang tidak konsisten (tidak serasi) pada sistem ini.',
    polarity: 'negatif',
  },
  {
    number: 7,
    text: 'Saya merasa orang lain akan memahami cara menggunakan sistem ini dengan cepat.',
    polarity: 'positif',
  },
  {
    number: 8,
    text: 'Saya merasa sistem ini membingungkan.',
    polarity: 'negatif',
  },
  {
    number: 9,
    text: 'Saya merasa tidak ada hambatan dalam menggunakan sistem ini.',
    polarity: 'positif',
  },
  {
    number: 10,
    text: 'Saya perlu membiasakan diri terlebih dahulu sebelum menggunakan sistem ini.',
    polarity: 'negatif',
  },
];

export function calculateSusContributions(scores: number[]): number[] {
  return scores.map((raw, idx) => {
    const clamped = Number.isFinite(raw) ? raw : 0;
    // Pertanyaan ganjil (idx 0,2,4,6,8 -> No. 1,3,5,7,9): Skor - 1
    // Pertanyaan genap (idx 1,3,5,7,9 -> No. 2,4,6,8,10): 5 - Skor
    return idx % 2 === 0 ? clamped - 1 : 5 - clamped;
  });
}

export function calculateSusScore(scores: number[]): number {
  if (scores.length !== 10 || scores.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) {
    return 0;
  }
  const contributions = calculateSusContributions(scores);
  const sum = contributions.reduce((acc, v) => acc + v, 0);
  return Math.round(sum * 2.5 * 100) / 100;
}

export function interpretSusScore(rawScore: number): SusInterpretation {
  const score = Math.round(Math.max(0, Math.min(100, rawScore)) * 100) / 100;

  let acceptability: SusInterpretation['acceptability'];
  if (score >= 70) {
    acceptability = 'Acceptable';
  } else if (score >= 50) {
    acceptability = 'Marginal';
  } else {
    acceptability = 'Not Acceptable';
  }

  let grade: SusInterpretation['grade'];
  if (score >= 85) {
    grade = 'A';
  } else if (score >= 75) {
    grade = 'B';
  } else if (score >= 70) {
    grade = 'C';
  } else if (score >= 50) {
    grade = 'D';
  } else {
    grade = 'F';
  }

  let adjective: SusInterpretation['adjective'];
  let summary: string;
  if (score >= 85) {
    adjective = 'Best Imaginable';
    summary = 'Sangat layak digunakan dengan tingkat kegunaan istimewa.';
  } else if (score >= 75) {
    adjective = 'Excellent';
    summary = 'Kegunaan sangat baik dan diterima dengan baik oleh pengguna.';
  } else if (score >= 70) {
    adjective = 'Good';
    summary = 'Dapat diterima dengan baik dan berada di atas rata-rata standar SUS (68).';
  } else if (score >= 50) {
    adjective = 'OK';
    summary = 'Berada pada batas wajar (Marginal), masih perlu penyempurnaan pengalaman pengguna.';
  } else {
    adjective = 'Poor';
    summary = 'Belum layak secara kegunaan dan membutuhkan perbaikan antarmuka.';
  }

  return { score, acceptability, grade, adjective, summary };
}
