import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowLeft, Check, Eye, Loader2, PenLine } from 'lucide-react';
import { useSidebarPin } from '@/lib/sidebarPrefStore';
import { WizardProgress } from './WizardProgress';

interface Props {
  currentStep: number;
  steps: readonly string[];
  onStepChange: (step: number) => void;
  maxStep?: number;
  minStep?: number;
  onExit?: () => void;
  onPrevious: () => void;
  onNext: () => void;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  nextLabel?: string;
  nextTitle?: string;
  saving?: boolean;
  saved?: boolean;
  statusLabel?: string;
  busy?: boolean;
  footerHint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  preview: ReactNode;
}

export function EstimateWizardLayout(props: Props) {
  const { isPinned } = useSidebarPin();
  const [mobilePanel, setMobilePanel] = useState<'editor' | 'preview'>('editor');
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo?.({ top: 0 });
    const heading = body.current?.querySelector<HTMLElement>('h2, h3');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [props.currentStep]);
  return createPortal(
    <div
      data-testid="estimate-wizard-layout"
      className={`fixed top-0 right-0 bottom-0 left-0 ${isPinned ? 'md:left-64' : 'md:left-[72px]'} z-30 flex flex-col lg:flex-row light-glass-canvas dark:bg-slate-950 overflow-hidden transition-[left] duration-300 text-slate-800 dark:text-slate-100`}
    >
      <div className="lg:hidden flex shrink-0 p-2 gap-2 border-b border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-slate-900">
        {(['editor', 'preview'] as const).map((panel) => (
          <button
            type="button"
            key={panel}
            aria-pressed={mobilePanel === panel}
            onClick={() => setMobilePanel(panel)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold ${mobilePanel === panel ? 'bg-brand-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}
          >
            {panel === 'editor' ? <PenLine size={14} /> : <Eye size={14} />}
            {panel === 'editor' ? 'Edit estimate' : 'Live preview'}
          </button>
        ))}
      </div>
      <section
        aria-label="Estimate editor"
        className={`${mobilePanel === 'editor' ? 'flex' : 'hidden'} lg:flex w-full lg:w-1/2 flex-col flex-1 lg:flex-none min-h-0 min-w-0 bg-white/80 dark:bg-slate-900/85 backdrop-blur-2xl border-r border-slate-200/80 dark:border-white/10`}
      >
        <header className="h-14 flex items-center justify-between px-4 sm:px-6 gap-3 border-b border-slate-200/70 dark:border-white/10 shrink-0 bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            {props.onExit && (
              <button
                type="button"
                onClick={props.onExit}
                aria-label="Back to Estimates"
                title="Back to Estimates"
                disabled={props.busy}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-all cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <WizardProgress
              currentStep={props.currentStep}
              totalSteps={props.steps.length}
              stepLabel={props.steps[props.currentStep]}
              steps={props.steps}
              onStepChange={props.onStepChange}
              maxStep={props.maxStep}
              minStep={props.minStep}
              disabled={props.busy}
            />
          </div>
          <div
            role="status"
            aria-live="polite"
            className="text-xs font-medium text-slate-400 dark:text-slate-500 flex items-center gap-1.5 shrink-0"
          >
            {props.statusLabel ? (
              <span>{props.statusLabel}</span>
            ) : props.saving ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : props.saved ? (
              <>
                <Check size={14} className="text-emerald-500" />
                <span>Saved</span>
              </>
            ) : (
              <span>Unsaved</span>
            )}
          </div>
        </header>
        {props.error && (
          <div
            role="alert"
            className="shrink-0 mx-4 sm:mx-6 mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2"
          >
            <AlertCircle size={17} className="shrink-0 mt-0.5" />
            <span>{props.error}</span>
          </div>
        )}
        <div ref={body} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-xl mx-auto w-full pb-8">{props.children}</div>
        </div>
        <footer className="min-h-16 px-4 sm:px-6 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <button
            type="button"
            onClick={props.onPrevious}
            disabled={props.previousDisabled || props.busy}
            className="px-5 py-2.5 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer disabled:text-slate-300 dark:disabled:text-slate-600 disabled:cursor-not-allowed"
          >
            Back
          </button>
          <div className="flex items-center justify-end gap-3 min-w-0">
            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              {props.footerHint}
            </div>
            <button
              type="button"
              onClick={props.onNext}
              disabled={props.nextDisabled || props.busy}
              title={props.nextTitle}
              data-testid="estimate-wizard-finish-btn"
              className="px-6 py-2.5 rounded-xl text-sm font-bold transition-all bg-brand-600 hover:bg-brand-700 text-white shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 cursor-pointer btn-alive-sheen disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed disabled:opacity-80 disabled:transform-none shrink-0"
            >
              {props.busy ? 'Saving...' : (props.nextLabel ?? 'Next Step')}
            </button>
          </div>
        </footer>
      </section>
      <section
        aria-label="Live estimate preview"
        className={`${mobilePanel === 'preview' ? 'flex' : 'hidden'} lg:flex w-full lg:w-1/2 flex-1 lg:flex-none min-h-0 min-w-0 bg-slate-200/60 dark:bg-slate-950/80 overflow-hidden`}
      >
        {props.preview}
      </section>
    </div>,
    document.body,
  );
}
