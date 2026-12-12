import { useEffect, useState } from 'react';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { EstimateWizardLayout } from '../wizard/EstimateWizardLayout';
import { EstimatePreviewFrame } from '../wizard/EstimatePreviewFrame';
import { MockAiBrief } from './MockAiBrief';
import { MockAiPhotos } from './MockAiPhotos';
import { MockAiReview } from './MockAiReview';
import {
  generateMockEstimate,
  renderMockEstimate,
  type MockBrief,
  type MockEstimate,
  type MockPhoto,
} from './mockAiEstimate';

const STEPS = ['Project brief', 'Review mock estimate'];
const GENERATION_STEPS = [
  'Reading your project brief',
  'Selecting a design concept',
  'Adding sample scope & pricing',
  'Preparing your editable preview',
];

export function MockAiEstimateStudio({ onClose }: { onClose: () => void }) {
  const [brief, setBrief] = useState<MockBrief>({
    prompt: '',
    design: 'auto',
    client: '',
    address: '',
  });
  const [estimate, setEstimate] = useState<MockEstimate | null>(null);
  const [photos, setPhotos] = useState<MockPhoto[]>([]);
  const [step, setStep] = useState(0);
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<MockBrief | null>(null);
  const [stage, setStage] = useState(0);
  const generating = pending !== null;

  useEffect(() => {
    if (!pending) return;
    let progress = 0;
    const timer = window.setInterval(() => {
      progress += 1;
      if (progress < GENERATION_STEPS.length) setStage(progress);
      else {
        window.clearInterval(timer);
        setEstimate(generateMockEstimate(pending));
        setPending(null);
        setStep(1);
        setPage(1);
      }
    }, 450);
    return () => window.clearInterval(timer);
  }, [pending]);

  const generate = () => {
    if (brief.prompt.trim().length < 10 || generating) return;
    setStage(0);
    setPending({ ...brief });
  };

  return (
    <EstimateWizardLayout
      currentStep={step}
      steps={STEPS}
      maxStep={generating || !estimate ? 0 : 1}
      onStepChange={setStep}
      onExit={onClose}
      onPrevious={() => setStep(0)}
      previousDisabled={step === 0 || generating}
      onNext={step === 0 ? generate : onClose}
      nextDisabled={generating || (step === 0 && brief.prompt.trim().length < 10)}
      nextLabel={
        generating
          ? 'Generating mock…'
          : step === 0
            ? estimate
              ? 'Regenerate mock'
              : 'Generate mock'
            : 'Close demo'
      }
      statusLabel="Mock session"
      footerHint={<span className="hidden sm:inline">Demo only</span>}
      preview={
        <EstimatePreviewFrame
          html={estimate ? renderMockEstimate(estimate, photos, page) : null}
          page={page}
          pageCount={2}
          width={816}
          height={1056}
          onPageChange={setPage}
          loading={generating && !estimate}
          emptyMessage="Describe your project, then generate a mock estimate to see the concept here."
        />
      }
    >
      <div className="flex items-center gap-2 mb-3 text-[11px] font-black uppercase tracking-widest text-violet-600 dark:text-violet-400">
        <Sparkles size={15} /> AI Template Design{' '}
        <span className="rounded-full px-2 py-0.5 bg-violet-100 dark:bg-violet-500/20 text-[9px]">
          Mock
        </span>
      </div>
      <h2 className="text-2xl font-black tracking-tight mb-2">
        {step === 0 ? 'Describe it. Preview the idea.' : 'Your estimate concept is ready.'}
      </h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
        {step === 0
          ? 'Start with a project brief and try a prompt-to-estimate experience.'
          : 'Edit the details and sample pricing. Your preview updates as you type.'}
      </p>
      <div className="rounded-xl border border-violet-200 dark:border-violet-500/25 bg-violet-50/80 dark:bg-violet-950/30 p-3 text-xs leading-relaxed text-violet-800 dark:text-violet-200 mb-6">
        <strong>Demo mode.</strong> Generation is simulated with sample content. No AI service is
        connected. Nothing is saved to the CRM or sent to a client. Closing this demo discards the
        session.
      </div>
      {step === 0 ? (
        <div className="space-y-6">
          <MockAiBrief brief={brief} onChange={setBrief} disabled={generating} />
          {generating && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-white/10 p-4 space-y-3"
            >
              <p className="text-xs font-bold text-violet-700 dark:text-violet-300">
                Simulated generation
              </p>
              {GENERATION_STEPS.map((label, index) => (
                <div
                  key={label}
                  className={`flex items-center gap-2 text-xs ${index <= stage ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}`}
                >
                  {index < stage ? (
                    <Check size={14} className="text-emerald-500" />
                  ) : index === stage ? (
                    <Loader2
                      size={14}
                      className="animate-spin motion-reduce:animate-none text-violet-500"
                    />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-current" />
                  )}
                  {label}
                </div>
              ))}
            </div>
          )}
          {estimate && !generating && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Regenerating replaces the current concept and your edits. Use the step menu to return
              to your current preview.
            </p>
          )}
        </div>
      ) : (
        estimate && <MockAiReview estimate={estimate} onChange={setEstimate} />
      )}
      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10">
        <MockAiPhotos photos={photos} onChange={setPhotos} disabled={generating} />
      </div>
    </EstimateWizardLayout>
  );
}
