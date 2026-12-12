import { useEffect, useRef, useState, type Ref } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Maximize2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface Props {
  html?: string | null;
  page: number;
  pageCount: number;
  width: number;
  height: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage?: string;
  iframeRef?: Ref<HTMLIFrameElement>;
}

export function EstimatePreviewFrame(props: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.5);
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    const update = () => {
      const bounds = viewport.current?.getBoundingClientRect();
      if (bounds?.width && bounds.height)
        setFitScale(
          Math.min((bounds.width - 32) / props.width, (bounds.height - 48) / props.height),
        );
    };
    update();
    const observer = new ResizeObserver(update);
    if (viewport.current) observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [props.width, props.height]);
  const scale = Math.max(0.1, zoom ?? fitScale);
  const tool =
    'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-sky-500';
  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-slate-200/70 dark:bg-slate-950/80">
      <div className="min-h-14 flex flex-wrap items-center justify-between px-3 sm:px-4 py-2 gap-2 border-b border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-1">
          <FileText size={15} className="text-slate-400 mr-1" />
          <button
            type="button"
            className={tool}
            aria-label="Previous preview page"
            disabled={props.page <= 1}
            onClick={() => props.onPageChange(props.page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <select
            aria-label="Preview page"
            value={props.page}
            onChange={(event) => props.onPageChange(Number(event.target.value))}
            className="bg-transparent text-xs font-bold text-slate-700 dark:text-slate-200 rounded-lg px-1 py-1.5 focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {Array.from({ length: props.pageCount }, (_, index) => (
              <option key={index} value={index + 1} className="bg-white dark:bg-slate-900">
                Page {index + 1} of {props.pageCount}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={tool}
            aria-label="Next preview page"
            disabled={props.page >= props.pageCount}
            onClick={() => props.onPageChange(props.page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={tool}
            title="Zoom out"
            aria-label="Zoom out preview"
            disabled={scale <= 0.25}
            onClick={() => setZoom(Math.max(0.25, scale - 0.1))}
          >
            <ZoomOut size={15} />
          </button>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 w-9 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            className={tool}
            title="Zoom in"
            aria-label="Zoom in preview"
            disabled={scale >= 1.5}
            onClick={() => setZoom(Math.min(1.5, scale + 0.1))}
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className={tool}
            title="Fit page"
            aria-label="Fit preview to panel"
            aria-pressed={zoom === null}
            onClick={() => setZoom(null)}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
      {props.error && (
        <div
          role="alert"
          className="shrink-0 flex items-center gap-2 p-3 text-xs bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300"
        >
          <AlertCircle size={15} className="shrink-0" />
          <span className="flex-1">{props.error}</span>
          {props.onRetry && (
            <button
              type="button"
              onClick={props.onRetry}
              className="font-bold flex gap-1 items-center"
            >
              <RefreshCw size={13} />
              Retry preview
            </button>
          )}
        </div>
      )}
      <div
        ref={viewport}
        className="flex-1 min-h-0 overflow-auto relative"
        aria-busy={props.loading}
      >
        <div className="min-h-full min-w-full w-max flex items-center justify-center p-4 pb-8">
          <div
            className="relative shadow-2xl rounded-sm bg-white overflow-hidden shrink-0"
            style={{
              width: Math.round(props.width * scale),
              height: Math.round(props.height * scale),
            }}
          >
            <div
              className="absolute top-0 left-0 bg-white"
              style={{
                width: props.width,
                height: props.height,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              {props.html ? (
                <iframe
                  ref={props.iframeRef}
                  title="Estimate PDF Preview"
                  srcDoc={props.html}
                  sandbox="allow-same-origin"
                  scrolling="no"
                  className="w-full h-full border-0 overflow-hidden bg-white"
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-3 text-slate-400">
                  {props.loading ? (
                    <Loader2 size={30} className="animate-spin text-sky-600" />
                  ) : (
                    <FileText size={32} />
                  )}
                  <p className="font-semibold text-sm text-slate-600">
                    {props.loading
                      ? 'Rendering Preview...'
                      : props.error
                        ? 'Preview unavailable'
                        : 'Preview will appear here'}
                  </p>
                  {!props.loading && (
                    <p className="text-xs max-w-xs">
                      {props.emptyMessage ??
                        'Fill in client details to generate the estimate draft.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="shrink-0 h-8 flex items-center justify-center gap-2 text-[10px] font-bold tracking-wider uppercase text-slate-600 dark:text-slate-300">
        {props.loading && <Loader2 size={12} className="animate-spin" />}
        <span aria-live="polite">
          {props.loading && props.html ? 'Updating preview · ' : ''}Page {props.page} of{' '}
          {props.pageCount} · Estimate
        </span>
      </div>
    </div>
  );
}
