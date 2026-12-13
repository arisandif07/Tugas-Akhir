import { resolveSuratSigner } from './suratSigner';
import type { MudirData, ProfilLembaga, SuratPengajuan, TpqBinaanRecord } from '../types';

function sanitizeFileSlug(input: string): string {
  const clean = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'surat-lpq';
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

export interface PdfSignerContext {
  mudir?: MudirData | null;
  selectedTpq?: TpqBinaanRecord | null;
  tpqBinaanList?: TpqBinaanRecord[];
  overrideNama?: string;
  overrideTtdDataUrl?: string;
}

export async function exportSuratToPdf(
  surat: SuratPengajuan,
  fallbackProfil?: ProfilLembaga | null,
  contextOrMudir?: MudirData | PdfSignerContext | null
): Promise<void> {
  const [{ jsPDF }, QRCodeModule] = await Promise.all([
    import('jspdf'),
    import('qrcode'),
  ]);
  const QRCode = QRCodeModule.default;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const marginLeft = 20;
  const marginRight = 20;
  const contentWidth = pageWidth - marginLeft - marginRight;

  const signerContext: PdfSignerContext =
    contextOrMudir && 'nama' in contextOrMudir
      ? { mudir: contextOrMudir }
      : (contextOrMudir as PdfSignerContext | null) ?? {};

  const resolved = resolveSuratSigner({
    surat,
    profil: fallbackProfil,
    mudir: signerContext.mudir,
    selectedTpq: signerContext.selectedTpq,
    tpqBinaanList: signerContext.tpqBinaanList,
    overrideNama: signerContext.overrideNama,
    overrideTtdDataUrl: signerContext.overrideTtdDataUrl,
  });

  const lembagaNama = resolved.lembagaNama;
  const lembagaNspq = resolved.lembagaNspq;
  const alamatLembaga = resolved.alamatLembaga;
  const logoDataUrl = surat.lembagaLogo || fallbackProfil?.logoDataUrl || '';

  // KOP SURAT LEMBAGA
  let headerTop = 16;
  const hasLogo = Boolean(logoDataUrl);
  if (hasLogo) {
    try {
      doc.addImage(
        logoDataUrl,
        detectImageFormat(logoDataUrl),
        marginLeft,
        headerTop,
        22,
        22,
        undefined,
        'FAST'
      );
    } catch {
      // Abaikan jika format logo tidak didukung jsPDF
    }
  }

  const textCenterX = hasLogo ? 116 : pageWidth / 2;
  const headerTextWidth = hasLogo ? contentWidth - 26 : contentWidth;

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('LEMBAGA PENDIDIKAN AL-QUR\'AN (LPQ / TPQ)', textCenterX, headerTop + 4, {
    align: 'center',
    maxWidth: headerTextWidth,
  });

  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  const lembagaTitleLines = doc.splitTextToSize(lembagaNama.toUpperCase(), headerTextWidth) as string[];
  doc.text(lembagaTitleLines, textCenterX, headerTop + 10.5, { align: 'center' });

  let infoY = headerTop + 10.5 + (lembagaTitleLines.length - 1) * 5.5 + 5.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);

  if (lembagaNspq) {
    doc.text(`NSPQ: ${lembagaNspq}`, textCenterX, infoY, {
      align: 'center',
      maxWidth: headerTextWidth,
    });
    infoY += 4.5;
  }

  const alamatLines = doc.splitTextToSize(
    alamatLembaga || 'Kecamatan Petarukan, Kabupaten Pemalang, Jawa Tengah',
    headerTextWidth
  ) as string[];
  doc.text(alamatLines, textCenterX, infoY, { align: 'center' });

  const lineY = Math.max(headerTop + 25, infoY + alamatLines.length * 4 + 2);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(marginLeft, lineY, pageWidth - marginRight, lineY);
  doc.setLineWidth(0.25);
  doc.line(marginLeft, lineY + 1.2, pageWidth - marginRight, lineY + 1.2);

  // JUDUL SURAT
  let cursorY = lineY + 12;
  const titleText = surat.jenisSurat.toUpperCase();
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(titleText, pageWidth / 2, cursorY, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.4);
  doc.line(pageWidth / 2 - titleWidth / 2, cursorY + 1.2, pageWidth / 2 + titleWidth / 2, cursorY + 1.2);

  cursorY += 6.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Nomor: ${surat.nomorSurat || '....../LPQ/PTR/2026'}`,
    pageWidth / 2,
    cursorY,
    { align: 'center' }
  );

  // ISI SURAT
  cursorY += 12;
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);

  const introLines = doc.splitTextToSize(
    `Yang bertanda tangan di bawah ini, Kepala ${lembagaNama} (Unit Binaan Badan Koordinasi Lembaga Pendidikan Al-Qur'an / BADKO LPQ Kecamatan Petarukan), menerangkan bahwa:`,
    contentWidth
  ) as string[];
  doc.text(introLines, marginLeft, cursorY, { lineHeightFactor: 1.4 });
  cursorY += introLines.length * 5.8 + 4;

  // TABEL DATA USTADZ
  const labelX = marginLeft;
  const colonX = marginLeft + 46;
  const valueX = marginLeft + 50;
  const valueMaxWidth = contentWidth - 50;

  const detailRows: Array<[string, string, boolean?]> = [
    ['Nama Lengkap', surat.ustadzNama, true],
    ['NIK', surat.ustadzNik || '-'],
    ['Unit Lembaga (LPQ/TPQ)', lembagaNama],
    ['Alamat Lembaga', alamatLembaga || '-'],
    ['Tahun Ajaran', surat.tahunAjaran || '-'],
  ];
  if (surat.keperluan) {
    detailRows.push(['Keperluan', surat.keperluan]);
  }

  for (const [label, val, isBold] of detailRows) {
    doc.setFont('times', 'normal');
    doc.text(label, labelX, cursorY);
    doc.text(':', colonX, cursorY);
    doc.setFont('times', isBold ? 'bold' : 'normal');
    const wrappedVal = doc.splitTextToSize(val, valueMaxWidth) as string[];
    doc.text(wrappedVal, valueX, cursorY, { lineHeightFactor: 1.35 });
    cursorY += Math.max(1, wrappedVal.length) * 5.5 + 1.5;
  }

  cursorY += 5;
  const bodyDescription =
    surat.jenisSurat === 'Surat Tugas Mengajar'
      ? `Menugaskan kepada yang bersangkutan sebagai tenaga pendidik (Ustadz/Ustadzah) pada ${lembagaNama} untuk Tahun Ajaran ${surat.tahunAjaran} guna melaksanakan kegiatan belajar mengajar Al-Qur'an sesuai kurikulum BADKO LPQ.`
      : surat.jenisSurat === 'Surat Keterangan Aktif'
        ? `Menerangkan dengan sesungguhnya bahwa yang bersangkutan benar-benar aktif mengajar sebagai Ustadz/Ustadzah di ${lembagaNama} pada Tahun Ajaran ${surat.tahunAjaran}.`
        : `Memberikan rekomendasi kepada yang bersangkutan selaku Ustadz/Ustadzah di ${lembagaNama} untuk keperluan: ${surat.keperluan || 'Administrasi kelembagaan LPQ'}.`;

  doc.setFont('times', 'normal');
  const bodyLines = doc.splitTextToSize(bodyDescription, contentWidth) as string[];
  doc.text(bodyLines, marginLeft, cursorY, { lineHeightFactor: 1.45 });
  cursorY += bodyLines.length * 5.8 + 5;

  const closingLines = doc.splitTextToSize(
    'Demikian surat ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.',
    contentWidth
  ) as string[];
  doc.text(closingLines, marginLeft, cursorY, { lineHeightFactor: 1.45 });
  cursorY += closingLines.length * 5.8 + 14;

  // BAGIAN QR CODE (KIRI) & TANDA TANGAN (KANAN)
  const bottomBlockY = Math.min(Math.max(cursorY, 195), 232);

  if (surat.status === 'Disetujui' && surat.docId) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const verificationUrl = `${origin}/verifikasi?id=${encodeURIComponent(surat.docId)}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
        width: 180,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(marginLeft, bottomBlockY, 74, 28, 2, 2);
      doc.addImage(qrDataUrl, 'PNG', marginLeft + 2, bottomBlockY + 2, 24, 24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('Verifikasi Dokumen', marginLeft + 28, bottomBlockY + 7);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      doc.text(surat.docId, marginLeft + 28, bottomBlockY + 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      const qrNote = doc.splitTextToSize(
        'Pindai QR untuk memverifikasi keaslian dokumen di portal BADKO LPQ.',
        43
      ) as string[];
      doc.text(qrNote, marginLeft + 28, bottomBlockY + 17);
    } catch {
      // Abaikan bila QR gagal dibuat
    }
  } else if (surat.status === 'Ditolak') {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    const rejectedNote = doc.splitTextToSize(
      `Surat berstatus Perlu Revisi / Ditolak oleh Kepala TPQ.${surat.catatanPenolakan ? ` Catatan: ${surat.catatanPenolakan}` : ''}`,
      70
    ) as string[];
    doc.text(rejectedNote, marginLeft, bottomBlockY + 10);
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const pendingNote = doc.splitTextToSize(
      'QR Verifikasi belum terbit (surat masih berstatus Pending menunggu persetujuan Kepala TPQ).',
      70
    ) as string[];
    doc.text(pendingNote, marginLeft, bottomBlockY + 10);
  }

  // TANDA TANGAN KANAN
  const sigX = 126;
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Petarukan, ${surat.tanggalTerbit || surat.tanggalAjukan}`, sigX, bottomBlockY + 4);
  doc.setFont('times', 'bold');
  const jabatanSigner = doc.splitTextToSize(
    resolved.pimpinanJabatan,
    contentWidth - (sigX - marginLeft)
  ) as string[];
  doc.text(jabatanSigner, sigX, bottomBlockY + 10);

  const jabatanEndY = bottomBlockY + 10 + Math.max(0, jabatanSigner.length - 1) * 4.5;
  let signerNameY = Math.max(bottomBlockY + 32, jabatanEndY + 20);

  if (resolved.ttdDataUrl) {
    const sigImgY = jabatanEndY + 2.5;
    try {
      const props = doc.getImageProperties(resolved.ttdDataUrl);
      const maxW = 42;
      const maxH = 15;
      const ratio = props.width && props.height ? props.width / props.height : 2.6;
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      doc.addImage(
        resolved.ttdDataUrl,
        detectImageFormat(resolved.ttdDataUrl),
        sigX,
        sigImgY,
        drawW,
        drawH,
        undefined,
        'FAST'
      );
      signerNameY = Math.max(signerNameY, sigImgY + drawH + 4);
    } catch {
      // Abaikan jika format tanda tangan tidak didukung jsPDF
    }
  }

  const signerName = resolved.pimpinanNama;
  doc.text(signerName, sigX, signerNameY);
  const signerW = Math.max(55, doc.getTextWidth(signerName));
  doc.setLineWidth(0.35);
  doc.line(sigX, signerNameY + 1.2, sigX + signerW, signerNameY + 1.2);

  // FOOTER DOKUMEN
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(marginLeft, 276, pageWidth - marginRight, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Catatan: Dokumen dengan kode QR terverifikasi melalui Sistem Administrasi Digital BADKO LPQ Kecamatan Petarukan (bukan tanda tangan elektronik tersertifikasi).',
    marginLeft,
    280,
    { maxWidth: contentWidth }
  );

  const filename = `${sanitizeFileSlug(surat.jenisSurat)}-${sanitizeFileSlug(surat.ustadzNama)}.pdf`;
  doc.save(filename);
}
