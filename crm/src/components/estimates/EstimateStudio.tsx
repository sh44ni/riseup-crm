import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { LegacyEstimateStudio } from './LegacyEstimateStudio';
import { StudioEntry } from './proposal-studio/StudioEntry';
import { useStudioFeatures } from './proposal-studio/useStudioFeatures';
import { estimateFormat, type EstimateFormatRecord } from './proposal-studio/estimateFormat';
import type { StudioPrefill } from './reference/referenceTypes';

export function EstimateStudio(props: {
  estimateId: string | null;
  onBack: () => void;
  onSuccess: () => void;
  prefill?: StudioPrefill;
}) {
  const [params] = useSearchParams();
  const features = useStudioFeatures();
  const proposalId = params.get('proposalId');
  const record = useQuery({
    queryKey: ['estimate-format', props.estimateId],
    enabled: Boolean(props.estimateId),
    queryFn: async () => {
      const value = await api.request<{ estimate: EstimateFormatRecord }>(
        `/admin/estimates/${String(props.estimateId)}`,
      );
      return { ...value.estimate, format: estimateFormat(value.estimate) };
    },
    retry: false,
  });
  if (proposalId) return <StudioEntry documentId={proposalId} onClose={props.onBack} />;
  if (record.data)
    return <SavedEstimate format={record.data.format} url={record.data.pdf_url} props={props} />;
  if (props.estimateId) return <OpeningEstimate error={record.error} onBack={props.onBack} />;
  if (features.isPending || features.error)
    return <OpeningEstimate error={features.error} onBack={props.onBack} />;
  if (features.data.enabled) return <StudioEntry prefill={props.prefill} onClose={props.onBack} />;

  return <LegacyEstimateStudio {...props} />;
}

function UploadedEstimate({ onBack, url }: { onBack: () => void; url?: string | null }) {
  const safe = url && (/^\/[^/]/.test(url) || /^https?:\/\//.test(url));
  return (
    <div className="p-6 space-y-4">
      <button type="button" onClick={onBack}>
        Back to estimates
      </button>
      <h1>Uploaded proposal</h1>
      <p>This estimate retains its original PDF.</p>
      {safe ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open uploaded PDF
        </a>
      ) : (
        <p role="status">The original PDF is unavailable.</p>
      )}
    </div>
  );
}

function SavedEstimate({
  format,
  url,
  props,
}: {
  format: 'studio' | 'legacy' | 'uploaded';
  url?: string | null;
  props: Parameters<typeof EstimateStudio>[0];
}) {
  if (format === 'studio')
    return <StudioEntry estimateId={props.estimateId} onClose={props.onBack} />;
  if (format === 'uploaded') return <UploadedEstimate url={url} onBack={props.onBack} />;
  return <LegacyEstimateStudio {...props} />;
}
function OpeningEstimate({ error, onBack }: { error: Error | null; onBack: () => void }) {
  if (!error)
    return (
      <p role="status" className="p-6">
        Opening estimate…
      </p>
    );
  return (
    <div className="p-6 space-y-4">
      <button type="button" onClick={onBack}>
        Back to estimates
      </button>
      <p role="alert">{error.message}</p>
    </div>
  );
}
