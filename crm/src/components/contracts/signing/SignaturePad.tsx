import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Type, RotateCcw, CheckCircle2 } from 'lucide-react';

interface SignaturePadProps {
  initialName?: string;
  onChange: (result: {
    signatureName: string;
    signatureType: 'typed' | 'drawn';
    signatureData: string;
    isValid: boolean;
  }) => void;
}

export function SignaturePad({ initialName = '', onChange }: SignaturePadProps) {
  const [mode, setMode] = useState<'typed' | 'drawn'>('typed');
  const [typedName, setTypedName] = useState(initialName);
  const [hasDrawn, setHasDrawn] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawing = useRef(false);

  // Initialize typed signature
  useEffect(() => {
    if (mode === 'typed') {
      const valid = typedName.trim().length >= 2;
      onChange({
        signatureName: typedName.trim(),
        signatureType: 'typed',
        signatureData: typedName.trim(),
        isValid: valid,
      });
    }
  }, [typedName, mode]);

  // Canvas drawing handlers
  useEffect(() => {
    if (mode !== 'drawn') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Retina display support
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#091b36';
    ctx.lineWidth = 2.5;
  }, [mode]);

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawing.current = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
    setHasDrawn(true);

    const dataUrl = canvas.toDataURL('image/png');
    onChange({
      signatureName: typedName.trim() || initialName || '',
      signatureType: 'drawn',
      signatureData: dataUrl,
      isValid: true,
    });
  };

  const stopDrawing = () => {
    isDrawing.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    onChange({
      signatureName: typedName.trim() || initialName,
      signatureType: 'drawn',
      signatureData: '',
      isValid: false,
    });
  };

  return (
    <div className="modal-inner-tile rounded-2xl p-5 shadow-sm space-y-4">
      {/* Mode Switcher */}
      <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-white/10 pb-3">
        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          Electronic Signature Method
        </label>
        <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setMode('typed')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              mode === 'typed'
                ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Type size={14} /> Type Name
          </button>
          <button
            type="button"
            onClick={() => setMode('drawn')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              mode === 'drawn'
                ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <PenTool size={14} /> Draw Signature
          </button>
        </div>
      </div>

      {mode === 'typed' ? (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Type Your Full Legal Name
            </label>
            <input
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Type your full legal name"
              className="w-full px-4 py-3 recessed-glass-input rounded-xl text-base font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-all"
            />
          </div>

          {typedName.trim().length >= 2 && (
            <div className="p-4 bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/50 rounded-xl">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300 mb-1">
                Official Signature Preview:
              </div>
              <div
                className="text-3xl text-slate-900 dark:text-slate-100 py-2 px-1 select-none"
                style={{ fontFamily: "'Caveat', cursive, serif" }}
              >
                {typedName}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
            <span>Sign with your finger, mouse, or stylus:</span>
            <button
              type="button"
              onClick={clearCanvas}
              className="flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-semibold text-xs cursor-pointer transition-colors"
            >
              <RotateCcw size={13} /> Clear
            </button>
          </div>

          <div className="relative border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl bg-white overflow-hidden touch-none h-44 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={startDrawing}
              onPointerMove={draw}
              onPointerUp={stopDrawing}
              onPointerLeave={stopDrawing}
              className="w-full h-full cursor-crosshair"
            />
            {!hasDrawn && (
              <div className="absolute pointer-events-none text-slate-400 text-sm font-medium flex items-center gap-2">
                <PenTool size={16} /> Sign here
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/50 p-2.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/50">
        <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          Legally binding under the California Uniform Electronic Transactions Act (Civil Code § 1633.1 et seq.).
        </span>
      </div>
    </div>
  );
}


