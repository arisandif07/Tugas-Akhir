import { describe, expect, it } from 'vitest';
import { generateDocIdServer } from '../api/_lib/docId';
import { calculateEfficiencyPercent, compareExtraction } from '../src/lib/accuracy';
import { DOC_ID_REGEX, generateDocId } from '../src/lib/docId';
import { calculateSusScore, interpretSusScore, SUS_STATEMENTS } from '../src/lib/sus';

describe('Logika Domain: ID Dokumen, Efisiensi, dan Akurasi Ekstraksi', () => {
  it('menghasilkan 500 ID dokumen unik berformat DOC-LPQ-XXXXXXXXXX tanpa karakter ambigu 0/O/1/I', () => {
    const serverIds = new Set<string>();
    const clientIds = new Set<string>();

    for (let i = 0; i < 500; i++) {
      const sId = generateDocIdServer();
      const cId = generateDocId();

      expect(sId).toMatch(DOC_ID_REGEX);
      expect(cId).toMatch(DOC_ID_REGEX);
      expect(sId.slice(8)).not.toMatch(/[0O1I]/);
      expect(cId.slice(8)).not.toMatch(/[0O1I]/);

      serverIds.add(sId);
      clientIds.add(cId);
    }

    expect(serverIds.size).toBe(500);
    expect(clientIds.size).toBe(500);
  });

  it('menghitung persentase efisiensi dengan rumus (manual - AI) / manual * 100', () => {
    expect(calculateEfficiencyPercent(120, 30)).toBe(75);
    expect(calculateEfficiencyPercent(200, 50)).toBe(75);
    expect(calculateEfficiencyPercent(90, 27)).toBe(70);
    expect(calculateEfficiencyPercent(0, 10)).toBe(0);
    expect(calculateEfficiencyPercent(50, 75)).toBe(-50);
  });

  it('menormalisasi huruf besar/kecil, tanda baca, format tanggal, dan NIK angka saja lalu menghitung akurasi', () => {
    const groundTruth = {
      nik: '3327091405140001',
      nama: 'Ahmad Contoh, S.Pd.',
      tglLahir: '14/05/2014',
      alamat: {
        desa: 'Klareyan',
      },
      ibu: {
        nama: 'Siti Contoh',
      },
    };

    const extracted = {
      nik: '3327.0914-0514 0001',
      nama: 'ahmad contoh s pd',
      tglLahir: '14 Mei 2014',
      alamat: {
        desa: 'KLAREYAN.',
      },
      ibu: {
        nama: 'Siti Salah',
      },
    };

    const report = compareExtraction(groundTruth, extracted);
    expect(report.totalFields).toBe(5);
    expect(report.matchedFields).toBe(4);
    expect(report.accuracyPercent).toBe(80);

    const tglRow = report.rows.find((r) => r.field === 'tglLahir');
    expect(tglRow?.match).toBe(true);
    expect(tglRow?.expectedNorm).toBe('14/05/2014');
    expect(tglRow?.actualNorm).toBe('14/05/2014');

    const nikRow = report.rows.find((r) => r.field === 'nik');
    expect(nikRow?.match).toBe(true);
    expect(nikRow?.actualNorm).toBe('3327091405140001');
  });

  it('menghitung skor System Usability Scale (SUS) 10 pernyataan beserta interpretasinya', () => {
    expect(SUS_STATEMENTS).toHaveLength(10);
    // Skor maksimal: ganjil=5, genap=1 => (4*5 + 4*5) * 2.5 = 100
    expect(calculateSusScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    // Skor minimal: ganjil=1, genap=5 => 0
    expect(calculateSusScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    // Semua netral (3): (2*5 + 2*5) * 2.5 = 50
    expect(calculateSusScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    // Contoh campuran [5,2,4,2,5,1,4,2,4,2] => 33 * 2.5 = 82.5
    expect(calculateSusScore([5, 2, 4, 2, 5, 1, 4, 2, 4, 2])).toBe(82.5);

    const interpGood = interpretSusScore(82.5);
    expect(interpGood.acceptability).toBe('Acceptable');
    expect(interpGood.grade).toBe('B');
    expect(interpGood.adjective).toBe('Excellent');

    const interpMarginal = interpretSusScore(60);
    expect(interpMarginal.acceptability).toBe('Marginal');
    expect(interpMarginal.grade).toBe('D');

    const interpPoor = interpretSusScore(40);
    expect(interpPoor.acceptability).toBe('Not Acceptable');
    expect(interpPoor.grade).toBe('F');
  });
});
