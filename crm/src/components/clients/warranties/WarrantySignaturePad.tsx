import React, { useRef, useState } from 'react';
import { PenTool, Type, Eraser, Check, Loader2 } from 'lucide-react';
import { WarrantySignatureMode, updateMyWarrantySignature } from '@/api/warrantiesApi';

interface WarrantySignaturePadProps {
  signerName: string;
  signatureType: WarrantySignatureMode;
  signatureData: string | null;
  onChangeSignerName?: (name: string) => void;
  onChangeSignature: (type: WarrantySignatureMode, data: string | null) => void;
  showSignerNameInput?: boolean;
  showSaveDefaultButton?: boolean;
}

export function WarrantySignaturePad({
  signerName,
  signatureType,
  signatureData,
  onChangeSignerName,
  onChangeSignature,
  showSignerNameInput = false,
  showSaveDefaultButton = true,
}: WarrantySignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const getCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ('touches' in e) {
      const t = e.touches[0] || e.changedTouches[0];
      return { x: (t.clientX - rect.left) * scaleX, y: (t.clientY - rect.top) * scaleY };
    }
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.strokeStyle = '#091b36';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChangeSignature('drawn', canvas.toDataURL('image/png'));
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChangeSignature('drawn', null);
  };

  const handleSaveDefault = async () => {
    setSavingDefault(true);
    setSavedToast(false);
    try {
      await updateMyWarrantySignature({
        signerName: signerName.trim() || 'Marc Sarellano',
        signatureType,
        signatureData: signatureType === 'drawn' ? signatureData : (signatureData || signerName.trim()),
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2500);
    } catch {
      // handled silently or by parent
    } finally {
      setSavingDefault(false);
    }
  };

  return (
    <div className="rounded-xl modal-inner-tile p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Warranty Representative Signature
          </div>
          <div className="text-[10px] text-slate-400">
            Dedicated to Warranty Certificates (separate from Contract Company Signature)
          </div>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={() => onChangeSignature('typed', signerName)}
            className={`px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
              signatureType === 'typed'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <Type size={11} />
            <span>Type Script</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSignature('drawn', signatureData?.startsWith('data:image/') ? signatureData : null)}
            className={`px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
              signatureType === 'drawn'
                ? 'bg-sky-600 text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <PenTool size={11} />
            <span>Draw Signature</span>
          </button>
        </div>
      </div>

      {showSignerNameInput && onChangeSignerName && (
        <div>
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            Printed Representative Name on Certificate
          </label>
          <input
            type="text"
            value={signerName}
            onChange={(e) => onChangeSignerName(e.target.value)}
            placeholder="e.g. Marc Sarellano"
            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
          />
        </div>
      )}

      {signatureType === 'drawn' ? (
        <div className="space-y-1.5">
          <div className="relative rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
            <canvas
              ref={canvasRef}
              width={360}
              height={84}
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
              className="w-full h-20 cursor-crosshair touch-none block"
            />
            {signatureData && signatureData.startsWith('data:image/') && !isDrawing && (
              <img
                src={signatureData}
                alt="Saved Drawn Signature"
                className="pointer-events-none absolute inset-0 m-auto max-h-16 object-contain opacity-90"
              />
            )}
            <button
              type="button"
              onClick={clearCanvas}
              className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Eraser size={10} />
              <span>Clear</span>
            </button>
          </div>
          <div className="text-[10px] text-slate-400">
            Sign inside the box above — your drawn signature renders directly on the PDF certificate.
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 flex items-center justify-between">
          <span className="font-serif italic text-base text-slate-900 dark:text-white font-semibold">
            {signerName || 'Marc Sarellano'}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cursive Script</span>
        </div>
      )}

      {showSaveDefaultButton && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-[10px] text-slate-400">
            {savedToast ? 'Saved to your user profile!' : 'Save as your default for future certificates'}
          </span>
          <button
            type="button"
            onClick={handleSaveDefault}
            disabled={savingDefault}
            className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-[10px] font-bold hover:opacity-90 flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            {savingDefault ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
            <span>{savedToast ? 'Saved Default' : 'Save as My Default'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
