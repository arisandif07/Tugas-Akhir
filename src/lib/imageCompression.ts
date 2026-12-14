export interface CompressedImageResult {
  base64: string;
  mimeType: 'image/jpeg';
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export async function compressImageToJpeg(
  file: File,
  maxSide: number = 1024,
  quality: number = 0.7
): Promise<CompressedImageResult> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = imageUrl;
    });

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    if (!origWidth || !origHeight) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    const scale = Math.min(1, maxSide / Math.max(origWidth, origHeight));
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di peramban ini.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const sizeBytes = Math.floor((base64.length * 3) / 4);

    return {
      base64,
      mimeType: 'image/jpeg',
      dataUrl,
      width: targetWidth,
      height: targetHeight,
      sizeBytes,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function compressLogoImage(file: File, maxSide: number = 280): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Logo harus berupa gambar (PNG, JPG, atau WebP).');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas logo.'));
      el.src = imageUrl;
    });

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;
    if (!origWidth || !origHeight) {
      throw new Error('Dimensi logo tidak valid.');
    }

    const scale = Math.min(1, maxSide / Math.max(origWidth, origHeight));
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di peramban ini.');
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export type SupportedOcrMimeType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export interface PreparedOcrDocument {
  base64: string;
  mimeType: SupportedOcrMimeType;
  isPdf: boolean;
  fileName: string;
  sizeBytes: number;
  previewUrl: string;
}

export const MAX_PDF_OCR_BYTES = 4.5 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Gagal membaca berkas PDF.'));
    reader.readAsDataURL(file);
  });
}

export function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.trim().toLowerCase().endsWith('.pdf')
  );
}

export async function prepareOcrDocument(file: File): Promise<PreparedOcrDocument> {
  if (isPdfFile(file)) {
    if (file.size > MAX_PDF_OCR_BYTES) {
      throw new Error('Ukuran file PDF maksimal 4,5 MB untuk pemindaian OCR.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    if (!base64) {
      throw new Error('Isi berkas PDF kosong atau tidak dapat dibaca.');
    }
    return {
      base64,
      mimeType: 'application/pdf',
      isPdf: true,
      fileName: file.name,
      sizeBytes: file.size,
      previewUrl: '',
    };
  }

  const compressed = await compressImageToJpeg(file, 1024, 0.7);
  return {
    base64: compressed.base64,
    mimeType: compressed.mimeType,
    isPdf: false,
    fileName: file.name,
    sizeBytes: compressed.sizeBytes,
    previewUrl: compressed.dataUrl,
  };
}

