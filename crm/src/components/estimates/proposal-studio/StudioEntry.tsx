import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { StudioPrefill } from '../reference/referenceTypes';
import { httpClient } from '../../../shared/api/client';
import { ProposalStudio } from './ProposalStudio';
import { createStudioTransport } from './studioTransport';
import type { StudioSnapshot } from './studio.types';
import { useStudioFeatures } from './useStudioFeatures';
import { EstimateCustomerPicker } from './EstimateCustomerPicker';

const transport = createStudioTransport();
export function StudioEntry({
  documentId,
  estimateId,
  prefill,
  onClose,
}: {
  documentId?: string | null;
  estimateId?: string | null;
  prefill?: StudioPrefill;
  onClose: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const token = useRef(params.get('draftToken') || crypto.randomUUID());
  const features = useStudioFeatures();
  const [customer, setCustomer] = useState<StudioPrefill | null>(null);
  const value = useQuery({
    queryKey: ['proposal-studio', 'open', documentId || estimateId || token.current],
    queryFn: () => openStudio(documentId, estimateId, token.current, customer ?? prefill),
    enabled: Boolean(documentId || estimateId || customer),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (documentId || estimateId || !customer) return;
    const next = new URLSearchParams(params);
    if (value.data) {
      next.set('proposalId', value.data.document.id);
      next.delete('draftToken');
    } else next.set('draftToken', token.current);
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [documentId, estimateId, params, setParams, value.data, customer]);
  if (!documentId && !estimateId && !customer)
    return (
      <EstimateCustomerPicker
        initial={prefill}
        onSelect={setCustomer}
        onClose={onClose}
        canCreateCustomer={features.data?.canCreateCustomer}
      />
    );
  if (value.data)
    return <OpenedStudio value={value.data} features={features.data} onClose={onClose} />;
  return (
    <div className="p-6 space-y-4">
      <button type="button" onClick={onClose}>
        Back to estimates
      </button>
      {value.error ? (
        <>
          <p role="alert">{value.error.message}</p>
          <button
            type="button"
            onClick={() => {
              void value.refetch();
            }}
          >
            Try again
          </button>
        </>
      ) : (
        <p role="status">Opening your proposal…</p>
      )}
    </div>
  );
}

function positiveId(value?: string): number | null {
  if (!value) return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0)
    throw new Error('Select a valid CRM lead or customer.');
  return number;
}

async function openStudio(
  documentId?: string | null,
  estimateId?: string | null,
  token?: string,
  prefill?: StudioPrefill,
) {
  if (documentId) return transport.load(documentId);
  if (estimateId)
    return httpClient.request<StudioSnapshot>(
      `/admin/proposal-studio/by-estimate/${encodeURIComponent(estimateId)}`,
    );
  return httpClient.request<StudioSnapshot>('/admin/proposal-studio', {
    method: 'POST',
    body: JSON.stringify(creationPayload(token, prefill)),
  });
}

function creationPayload(token: string | undefined, prefill: StudioPrefill = {}) {
  return {
    token,
    customer: {
      clientId: positiveId(prefill.clientId),
      leadId: positiveId(prefill.leadId),
      name: prefill.clientName || '',
      email: prefill.email || '',
      phone: prefill.phone || '',
    },
    property: { address: prefill.address || '', city: prefill.city || '' },
  };
}

function OpenedStudio({
  value,
  features,
  onClose,
}: {
  value: StudioSnapshot;
  features: ReturnType<typeof useStudioFeatures>['data'];
  onClose: () => void;
}) {
  return (
    <ProposalStudio
      key={value.document.id}
      initial={value}
      transport={transport}
      onClose={onClose}
      canApproveCompany={features?.canApproveCompany ?? false}
      readOnly={!(value.permissions?.canEdit ?? features?.canCreate)}
      canShare={Boolean(value.permissions?.canSend)}
    />
  );
}
