'use client';

import { useCallback, useRef } from 'react';

/** One receipt key per inquiry, retained across network retries. */
export function useLeadSubmission() {
  const current = useRef<string | null>(null);
  const submissionKey = useCallback(() => {
    current.current ||= crypto.randomUUID();
    return current.current;
  }, []);
  const resetSubmissionKey = useCallback(() => { current.current = null; }, []);
  return { submissionKey, resetSubmissionKey };
}
