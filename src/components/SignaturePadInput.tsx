import React, { useRef, useState } from 'react';
import { Eraser, PenTool, Trash2, Upload } from 'lucide-react';

interface SignaturePadInputProps {
  id?: string;
  label?: string;
  value?: string;
  onChange: (dataUrl: string) => void;
  helperText?: string;
}

export const SignaturePadInput: React.FC<SignaturePadInputProps> = ({
  id = 'signature-pad',
  label = 'Tanda Tangan Digital',
  value = '',
  onChange,
  helperText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showCanvas, setShowCanvas] = useState<boolean>(!value);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Abaikan jika browser tidak mendukung pointer capture
    }

    const { x, y } = getCanvasPoint(e);
    isDrawingRef.current = true;
    hasStrokeRef.current = true;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const commitCanvasSignature = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        setUploadError(null);
        onChange(dataUrl);
      }
    } catch {
      // Abaikan jika canvas gagal diekspor
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    hasStrokeRef.current = false;
    setUploadError(null);
  };

  const handleRemoveSignature = () => {
    handleClearCanvas();
    setShowCanvas(true);
    onChange('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('File harus berupa gambar PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Ukuran gambar tanda tangan maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:image/')) {
        setUploadError(null);
        setShowCanvas(false);
        onChange(result);
      } else {
        setUploadError('Gagal membaca file gambar tanda tangan.');
      }
    };
    reader.onerror = () => {
      setUploadError('Gagal membaca file gambar tanda tangan.');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${id}-file`} className="block text-xs font-medium text-slate-700">
          {label}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCanvas((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            {showCanvas ? 'Sembunyikan Kanvas' : 'Gambar TTD'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Unggah Gambar TTD
          </button>

          {value && (
            <button
              type="button"
              onClick={handleRemoveSignature}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus TTD
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        id={`${id}-file`}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="sr-only"
        aria-label={`${label} (unggah file gambar)`}
      />

      {showCanvas && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-[11px] text-slate-600">
              Goreskan tanda tangan di area kotak berikut (mouse / sentuh layar):
            </span>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              Bersihkan Kanvas
            </button>
          </div>
          <canvas
            id={id}
            ref={canvasRef}
            width={360}
            height={120}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={commitCanvasSignature}
            onPointerCancel={commitCanvasSignature}
            aria-label="Kanvas tanda tangan digital"
            className="h-28 w-full max-w-md cursor-crosshair touch-none rounded-md border border-slate-200 bg-white"
          />
        </div>
      )}

      {value && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:gap-4">
          <img
            src={value}
            alt="Pratinjau tanda tangan digital"
            className="h-14 max-w-[180px] object-contain"
          />
          <div className="text-xs text-slate-600">
            <p className="font-medium text-emerald-800">Tanda tangan digital aktif</p>
            <p className="text-[11px] text-slate-500">
              Otomatis ditampilkan pada kolom TTD surat dan dokumen PDF.
            </p>
          </div>
        </div>
      )}

      {uploadError && (
        <p className="text-xs text-rose-700" role="alert">
          {uploadError}
        </p>
      )}

      {helperText && <p className="text-[11px] text-slate-500">{helperText}</p>}
    </div>
  );
};
