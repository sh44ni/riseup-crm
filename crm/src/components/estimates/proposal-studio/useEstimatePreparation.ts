import { useState } from 'react';
import type { useStudioController } from './useStudioController';
import { useSavedEstimateBrief } from './useSavedEstimateBrief';
import { usePreparationFiles } from './usePreparationFiles';

export type PreparationController = ReturnType<typeof useStudioController>;
export type Preparation = ReturnType<typeof useEstimatePreparation>;
export interface PreparationParts {
  c: PreparationController;
  p: Preparation;
  disabled: boolean;
}

export function useEstimatePreparation(c: PreparationController) {
  const [uploading, setUploading] = useState(false);
  const brief = useSavedEstimateBrief(c, uploading);
  const files = usePreparationFiles(c, brief.save, setUploading);
  const run = async (mode: 'prepare' | 'generate', message?: string) => {
    if (!(await brief.save())) return false;
    return c.assistant.send(
      message ??
        (mode === 'generate'
          ? 'Create the first estimate from this brief and the attached materials.'
          : 'Check the brief and attachments for missing information.'),
      mode,
    );
  };
  return {
    ...brief,
    ...files,
    error: brief.error || files.fileError,
    run,
    uploading,
    busy: c.busy || brief.saving || uploading,
  };
}
