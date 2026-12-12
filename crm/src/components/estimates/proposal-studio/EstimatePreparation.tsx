import { ArrowLeft, ArrowRight, Check, LoaderCircle } from 'lucide-react';
import { useEstimatePreparation } from './useEstimatePreparation';
import type { PreparationController, Preparation } from './useEstimatePreparation';
import { PreparationUploads } from './PreparationUploads';
import { PreparationConversation } from './PreparationConversation';
import './preparation.css';

export function EstimatePreparation({
  c,
  onClose,
}: {
  c: PreparationController;
  onClose: () => void;
}) {
  const p = useEstimatePreparation(c);
  const disabled = p.busy || Boolean(c.props.readOnly);
  return (
    <div className="proposal-studio ps-guided ps-ai-workspace ps-preparing">
      <PreparationHeader c={c} p={p} onClose={onClose} />
      <div className="ps-preparation-body">
        <main className="ps-brief-main">
          <div className="ps-brief-heading">
            <span>JOB BRIEF & MATERIALS</span>
            <h2>What should this estimate include?</h2>
            <p>
              Give the assistant the full job details, instructions and files. It will check what’s
              missing, then prepare the complete first draft.
            </p>
          </div>
          <BriefEditor c={c} p={p} />
          <PreparationUploads c={c} p={p} disabled={disabled} />
          {(p.error || c.state.error) && (
            <p className="ps-brief-error" role="alert">
              {p.error || c.state.error}
            </p>
          )}
          <div className="ps-brief-actions">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                void p.run('prepare');
              }}
            >
              Check what’s missing
            </button>
            <button
              type="button"
              className="ps-brief-generate"
              disabled={disabled || !hasIngredients(c, p)}
              onClick={() => {
                void p.run('generate');
              }}
            >
              {c.assistant.working ? (
                <LoaderCircle size={15} className="ps-spin" />
              ) : (
                <ArrowRight size={15} />
              )}{' '}
              Create first draft
            </button>
          </div>
          <PreparationConversation c={c} p={p} disabled={disabled} />
        </main>
        <PreparationSummary c={c} p={p} />
      </div>
    </div>
  );
}

function hasIngredients(c: PreparationController, p: Preparation) {
  return Boolean(
    p.brief.trim() ||
    c.state.draft.assets.length ||
    c.state.snapshot.guidance?.referenceSources?.length ||
    c.state.snapshot.guidance?.answers?.length,
  );
}

function PreparationSummary({ c, p }: { c: PreparationController; p: Preparation }) {
  const document = c.state.draft;
  const references = c.state.snapshot.guidance?.referenceSources ?? [];
  return (
    <aside className="ps-brief-summary" aria-label="Preparation summary">
      <section>
        <h3>Preparing for</h3>
        <strong>{document.customer.name}</strong>
        <p>{[document.property.address, document.property.city].filter(Boolean).join(', ')}</p>
        {document.customer.email && <p>{document.customer.email}</p>}
      </section>
      <section>
        <h3>The AI will check</h3>
        <ul>
          <li>Work scope and site conditions</li>
          <li>Measurements and materials, where relevant</li>
          <li>Prices, pricing rules and options</li>
          <li>Warranty and payment instructions</li>
          <li>How to use your photos and references</li>
        </ul>
        <p>
          Optional material can be skipped. Missing facts stay unresolved until you supply or
          explicitly defer them.
        </p>
      </section>
      <section>
        <h3>Materials collected</h3>
        <p>
          {document.assets.length} images · {references.length} references
        </p>
        <p>{p.brief.trim() ? 'Job instructions added' : 'Job instructions not added yet'}</p>
      </section>
      <section>
        <h3>What happens next</h3>
        <p>
          The AI chooses the appropriate pages and arrangement for the job. You’ll review the
          complete first draft and can request changes anywhere.
        </p>
      </section>
    </aside>
  );
}

function BriefEditor({ c, p }: { c: PreparationController; p: Preparation }) {
  return (
    <section className="ps-brief-section" aria-label="Job brief">
      <label htmlFor="estimate-job-brief">Job brief & instructions</label>
      <textarea
        id="estimate-job-brief"
        value={p.brief}
        onChange={(e) => {
          p.changeBrief(e.target.value);
        }}
        maxLength={20000}
        disabled={c.assistant.working || p.uploading || Boolean(c.props.readOnly)}
        placeholder={
          'Describe the work and existing conditions.\nInclude measurements, quantities, materials and exclusions.\nAdd prices or pricing rules, options, warranty and payment instructions.\nTell the AI what to emphasize, how to use the photos, or anything to avoid.'
        }
        rows={9}
      />
      <p className="ps-brief-hint">
        Use your own words. Details already in the customer record don’t need to be repeated.
      </p>
    </section>
  );
}

function PreparationHeader({
  c,
  p,
  onClose,
}: {
  c: PreparationController;
  p: Preparation;
  onClose: () => void;
}) {
  return (
    <header className="ps-header">
      <div className="ps-header-left">
        <button
          type="button"
          className="ps-back"
          aria-label="Back to estimates"
          disabled={p.busy}
          onClick={() => {
            if (c.props.readOnly) {
              onClose();
              return;
            }
            void p.save().then((value) => {
              if (value) onClose();
            });
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <h1>Prepare estimate</h1>
      </div>
      <span className="ps-brief-save" role="status">
        {p.saving ? (
          'Saving brief…'
        ) : p.dirty ? (
          'Unsaved brief'
        ) : (
          <>
            <Check size={13} /> Brief saved
          </>
        )}
      </span>
    </header>
  );
}
