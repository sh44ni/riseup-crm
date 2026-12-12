import { Sparkles } from 'lucide-react';
import { referenceInput, referenceLabel } from '../reference/referenceFormStyles';
import { MOCK_DESIGNS, type MockBrief } from './mockAiEstimate';

export const EXAMPLE_PROMPTS = [
  {
    label: 'Roof repair',
    prompt:
      'Create a roof repair proposal for a concrete tile roof with leaks near the chimney. Include tile replacement, flashing repairs, weatherproofing, and cleanup. Use a clear, premium RiseUp presentation.',
  },
  {
    label: 'Gutters & fascia',
    prompt:
      'Design a gutter and fascia replacement estimate for a two-story home. Include seamless gutters, new downspouts, fascia preparation, and cleanup. Keep the scope easy to read and add a page for site photos.',
  },
  {
    label: 'Solar & tile',
    prompt:
      'Create a solar and tile maintenance proposal. Include roof inspection around the solar panels, damaged tile repairs, flashing maintenance, and gutter cleaning. Use a professional blue RiseUp design with project photos.',
  },
];

export function MockAiBrief({
  brief,
  onChange,
  disabled,
}: {
  brief: MockBrief;
  onChange: (brief: MockBrief) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-5 min-w-0">
      <div>
        <label htmlFor="ai-project-prompt" className={referenceLabel}>
          Describe your estimate <span className="normal-case font-normal">· required</span>
        </label>
        <textarea
          id="ai-project-prompt"
          rows={6}
          maxLength={1500}
          value={brief.prompt}
          onChange={(event) => onChange({ ...brief, prompt: event.target.value })}
          placeholder="Describe the roof, work needed, sections to include, and how you want the proposal to feel…"
          className={`${referenceInput} mt-2 resize-y min-h-36`}
          aria-describedby="ai-prompt-help"
        />
        <div
          id="ai-prompt-help"
          className="flex justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-2"
        >
          <span>Include work type, materials, and project details. Minimum 10 characters.</span>
          <span>{brief.prompt.length}/1500</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Example prompts">
        {EXAMPLE_PROMPTS.map((example) => (
          <button
            key={example.label}
            type="button"
            onClick={() => onChange({ ...brief, prompt: example.prompt })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors"
          >
            <Sparkles size={12} />
            {example.label}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="ai-design" className={referenceLabel}>
          Design starting point
        </label>
        <select
          id="ai-design"
          value={brief.design}
          onChange={(event) =>
            onChange({ ...brief, design: event.target.value as MockBrief['design'] })
          }
          className={`${referenceInput} mt-2`}
        >
          {MOCK_DESIGNS.map((design) => (
            <option key={design.id} value={design.id}>
              {design.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
          This concept preview is separate from the reference PDF templates in Estimate Studio.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="ai-client" className={referenceLabel}>
            Client name <span className="normal-case font-normal">· optional</span>
          </label>
          <input
            id="ai-client"
            maxLength={80}
            value={brief.client}
            onChange={(event) => onChange({ ...brief, client: event.target.value })}
            placeholder="e.g. Jordan Smith"
            className={`${referenceInput} mt-2`}
          />
        </div>
        <div>
          <label htmlFor="ai-address" className={referenceLabel}>
            Property address <span className="normal-case font-normal">· optional</span>
          </label>
          <input
            id="ai-address"
            maxLength={120}
            value={brief.address}
            onChange={(event) => onChange({ ...brief, address: event.target.value })}
            placeholder="e.g. 123 Oak Lane, Escondido"
            className={`${referenceInput} mt-2`}
          />
        </div>
      </div>
    </fieldset>
  );
}
