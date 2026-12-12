import { useEffect, useState } from 'react';
import { errorMessage } from './editorValues';
import {
  estimateSharing,
  savedEstimateEmail,
  persistEstimateEmail,
  type EstimateDelivery,
  type SavedEstimateEmail,
} from './estimateSharing';

export function useEstimateEmail(
  documentId: string,
  revision: number,
  email: string,
  onShared: () => void,
) {
  const [attempt, setAttempt] = useState(() => savedEstimateEmail(documentId));
  const [fields, setFields] = useState(() => ({
    recipient: attempt?.request.recipient ?? email,
    subject: attempt?.request.subject ?? '',
    message: attempt?.request.message ?? '',
  }));
  const [receipt, setReceipt] = useState<EstimateDelivery | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  usePendingReceipt(documentId, receipt, setReceipt, onShared);
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      let value: SavedEstimateEmail | null = attempt;
      if (!value) {
        const publication = await estimateSharing.publish(documentId, revision, 'email');
        value = {
          revision,
          request: {
            requestId: crypto.randomUUID(),
            publicationId: publication.publicationId,
            ...fields,
          },
        };
        persistEstimateEmail(documentId, value);
        setAttempt(value);
      }
      const result = await estimateSharing.send(documentId, value.request);
      setReceipt(result);
      if (result.status === 'sent') onShared();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  const reset = () => {
    persistEstimateEmail(documentId, null);
    setAttempt(null);
    setReceipt(null);
    setError('');
  };
  return { attempt, fields, setFields, receipt, busy, error, send, reset };
}

function usePendingReceipt(
  documentId: string,
  receipt: EstimateDelivery | null,
  update: (value: EstimateDelivery) => void,
  onShared: () => void,
) {
  useEffect(() => {
    if (receipt?.status !== 'pending') return;
    let active = true;
    const timer = window.setInterval(() => {
      void estimateSharing
        .receipt(documentId, receipt.id)
        .then((value) => {
          if (!active) return;
          update(value);
          if (value.status === 'sent') onShared();
        })
        .catch(() => {
          /* Retain the durable attempt for explicit retry. */
        });
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [documentId, receipt, update, onShared]);
}
