import { useState } from 'react';
import { EstimateWizardLayout } from '../wizard/EstimateWizardLayout';
import { EstimatePreviewFrame } from '../wizard/EstimatePreviewFrame';
import { useReferenceStudio } from './useReferenceStudio';
import { ReferenceStepContent } from './ReferenceStepContent';
import { referenceWizardSteps } from './referenceWizardSteps';
import type { ReferenceDefaults, ReferenceProposal, ReferenceRecord } from './referenceTypes';

export function ReferenceEstimateStudio({
  defaults,
  initial,
  onBack,
}: {
  defaults: ReferenceDefaults;
  initial?: ReferenceRecord;
  onBack: () => void;
}) {
  const studio = useReferenceStudio(defaults, initial);
  const [busy, setBusy] = useState(false);
  const change = (values: Partial<ReferenceProposal>) =>
    studio.setData((previous) => ({ ...previous, ...values }));
  const save = async () => {
    try {
      await studio.persist();
    } catch (error) {
      studio.setError(error instanceof Error ? error.message : 'Could not save draft');
      throw error;
    }
  };
  const exit = async () => {
    setBusy(true);
    try {
      await save();
      onBack();
    } catch {
      /* Keep the editor open with the save error. */
    } finally {
      setBusy(false);
    }
  };
  const next = async () => {
    if (studio.section === referenceWizardSteps.length - 1) {
      await exit();
      return;
    }
    setBusy(true);
    try {
      await save();
      studio.setSection(studio.section + 1);
    } catch {
      /* Keep edits on the current step. */
    } finally {
      setBusy(false);
    }
  };
  const dimensions = defaults.template.pages[studio.page - 1];
  return (
    <EstimateWizardLayout
      currentStep={studio.section}
      steps={referenceWizardSteps.map((step) => step.label)}
      onStepChange={studio.setSection}
      onExit={() => {
        void exit();
      }}
      onPrevious={() => studio.setSection(Math.max(0, studio.section - 1))}
      previousDisabled={studio.section === 0}
      onNext={() => {
        void next();
      }}
      nextLabel={studio.section === referenceWizardSteps.length - 1 ? 'Save & Close' : 'Next Step'}
      saving={studio.saving}
      saved={studio.lastSaved}
      error={studio.error}
      busy={busy}
      preview={
        <EstimatePreviewFrame
          html={studio.html}
          page={studio.page}
          pageCount={defaults.template.pageCount}
          width={(dimensions.widthPt / 72) * 96}
          height={(dimensions.heightPt / 72) * 96}
          onPageChange={studio.setPage}
          loading={studio.previewLoading}
          error={studio.previewError}
          onRetry={studio.retryPreview}
        />
      }
    >
      <ReferenceStepContent
        data={studio.data}
        defaults={defaults}
        section={studio.section}
        change={change}
        onSectionChange={studio.setSection}
        persist={save}
        onPageChange={studio.setPage}
      />
    </EstimateWizardLayout>
  );
}
