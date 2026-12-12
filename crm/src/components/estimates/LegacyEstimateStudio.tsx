import { useEffect, useState } from 'react';
import { useEstimateTemplates } from '@/entities/estimate/templates';
import { api } from '@/lib/api';
import { WizardShell } from './wizard/WizardShell';
import { ReferenceEstimateStudio } from './reference/ReferenceEstimateStudio';
import type { ReferenceDefaults, ReferenceRecord, StudioPrefill } from './reference/referenceTypes';

export function LegacyEstimateStudio({
  estimateId,
  onBack,
  onSuccess,
  prefill,
}: {
  estimateId: string | null;
  onBack: () => void;
  onSuccess: () => void;
  prefill?: StudioPrefill;
}) {
  const { data: catalog, isLoading, error: catalogError } = useEstimateTemplates();
  const [selected, setSelected] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<ReferenceDefaults | null>(null);
  const [record, setRecord] = useState<ReferenceRecord | undefined>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!estimateId) return;
    let active = true;
    api
      .request<{ estimate: ReferenceRecord }>(`/admin/estimates/${estimateId}`)
      .then((result) => {
        if (!active) return;
        const id = result.estimate.proposal_data?.templateId;
        setRecord(result.estimate);
        setSelected(id && id !== 'two-options' ? id : 'two-options');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not open estimate');
      });
    return () => {
      active = false;
    };
  }, [estimateId]);

  useEffect(() => {
    if (!selected || selected === 'two-options') return;
    let active = true;
    api
      .request<ReferenceDefaults>(`/admin/estimate-templates/${selected}/defaults`)
      .then((result) => {
        if (!active) return;
        result.proposalData.client = {
          ...result.proposalData.client,
          name: prefill?.clientName ?? '',
          leadId: prefill?.leadId ?? '',
          clientId: prefill?.clientId ?? '',
          phone: prefill?.phone ?? '',
          email: prefill?.email ?? '',
          property: prefill?.address ?? '',
          city: prefill?.city ?? '',
        };
        setDefaults(result);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load template');
      });
    return () => {
      active = false;
    };
  }, [
    selected,
    prefill?.clientName,
    prefill?.leadId,
    prefill?.clientId,
    prefill?.phone,
    prefill?.email,
    prefill?.address,
    prefill?.city,
  ]);

  if (selected === 'two-options')
    return (
      <WizardShell
        templateSelected
        estimateId={estimateId}
        onBack={onBack}
        onSuccess={onSuccess}
        prefill={prefill}
      />
    );
  if (defaults)
    return <ReferenceEstimateStudio defaults={defaults} initial={record} onBack={onBack} />;
  return (
    <div className="p-6 space-y-4">
      <button type="button" onClick={onBack}>
        ← Back to estimates
      </button>
      <h1 className="text-xl font-bold">Choose estimate template</h1>
      {(error || catalogError) && <p role="alert">{error || String(catalogError)}</p>}
      {isLoading || estimateId || selected ? (
        <p role="status">Loading estimate…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {catalog?.map((template) => (
            <button
              type="button"
              key={template.id}
              onClick={() => setSelected(template.id)}
              className="text-left rounded-2xl p-5 border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-sky-500"
            >
              <h2 className="font-semibold">{template.label}</h2>
              <p className="text-xs mt-1 text-slate-500">
                {template.pageCount} pages ·{' '}
                {template.status === 'active' ? 'Ready' : 'Draft preview'}
              </p>
              <p className="text-sm mt-3">{template.description}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
