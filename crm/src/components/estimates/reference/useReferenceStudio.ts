import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeReferenceDraft } from './mergeReferenceDraft';
import { initialReferenceStep, referenceStepPage } from './referenceWizardSteps';
import { api } from '@/lib/api';
import type { ReferenceDefaults, ReferenceRecord } from './referenceTypes';

export function useReferenceStudio(defaults: ReferenceDefaults, initial?: ReferenceRecord) {
  const [initialStep] = useState(() =>
    initialReferenceStep(initial?.proposal_data.wizardStep ?? 0),
  );
  const [data, setData] = useState(() => ({
    ...mergeReferenceDraft(defaults.proposalData, initial?.proposal_data),
    wizardStep: initialStep,
  }));
  const latest = useRef(data);
  latest.current = data;
  const record = useRef<{ id: number; version: number } | null>(
    initial ? { id: initial.id, version: initial.version } : null,
  );
  const saved = useRef(initial ? JSON.stringify(initial.proposal_data) : '');
  const queue = useRef<Promise<void>>(Promise.resolve());
  const previewRequest = useRef(0);
  const [section, setCurrentSection] = useState(initialStep);
  const [page, setPage] = useState(() => referenceStepPage(defaults, section));
  const [html, setHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [lastSaved, setLastSaved] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [renderedPage, setRenderedPage] = useState<number | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const setSection = (value: number) => {
    setCurrentSection(value);
    setData((previous) => ({ ...previous, wizardStep: value }));
    setPage(referenceStepPage(defaults, value));
  };

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('step', String(section));
    window.history.replaceState(null, '', url);
  }, [section]);

  const persist = useCallback(() => {
    const work = queue.current
      .catch(() => undefined)
      .then(async () => {
        const payload = latest.current;
        const encoded = JSON.stringify(payload);
        if (encoded === saved.current) return;
        setSaving(true);
        setError('');
        try {
          const existing = record.current;
          const result = await api.request<{ estimate: ReferenceRecord }>(
            existing
              ? `/admin/estimate-template-drafts/${existing.id}`
              : '/admin/estimate-template-drafts',
            {
              method: existing ? 'PATCH' : 'POST',
              body: JSON.stringify(
                existing ? { version: existing.version, proposalData: payload } : payload,
              ),
            },
          );
          record.current = { id: result.estimate.id, version: result.estimate.version };
          saved.current = encoded;
          setLastSaved(JSON.stringify(latest.current) === encoded);
          const url = new URL(window.location.href);
          url.searchParams.set('id', String(result.estimate.id));
          window.history.replaceState(null, '', url);
        } finally {
          setSaving(false);
        }
      });
    queue.current = work;
    return work;
  }, []);

  useEffect(() => {
    setLastSaved(JSON.stringify(data) === saved.current);
    const timer = setTimeout(() => {
      void persist().catch((err) =>
        setError(err instanceof Error ? err.message : 'Could not save draft'),
      );
    }, 1200);
    return () => clearTimeout(timer);
  }, [data, persist]);

  useEffect(() => {
    const request = ++previewRequest.current;
    setPreviewLoading(true);
    setPreviewError('');
    const timer = setTimeout(async () => {
      try {
        const rendered = await api.request<string>(
          `/admin/estimate-templates/${data.templateId}/preview?page=${page}`,
          { method: 'POST', body: JSON.stringify(data) },
        );
        if (request === previewRequest.current) {
          setHtml(rendered);
          setRenderedPage(page);
        }
      } catch (err) {
        if (request === previewRequest.current)
          setPreviewError(err instanceof Error ? err.message : 'Preview failed');
      } finally {
        if (request === previewRequest.current) setPreviewLoading(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [data, page, previewVersion]);

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== saved.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);

  return {
    data,
    setData,
    page,
    setPage,
    section,
    setSection,
    html: renderedPage === page ? html : '',
    saving,
    error,
    setError,
    lastSaved,
    previewLoading,
    previewError,
    retryPreview: () => setPreviewVersion((version) => version + 1),
    persist,
  };
}
