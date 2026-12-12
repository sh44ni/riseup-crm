import { useState } from 'react';
import { Modal } from '../../../shared/ui/Modal';
import type { StudioSnapshot, StudioTransport } from './studio.types';
import { errorMessage } from './editorValues';

export function SnapshotRecovery({
  id,
  transport,
  adopt,
}: {
  id: string;
  transport: StudioTransport;
  adopt: (value: StudioSnapshot) => void;
}) {
  const [latest, setLatest] = useState<StudioSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inspect = async () => {
    setBusy(true);
    setError('');
    try {
      setLatest(await transport.load(id));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="ps-recovery-button"
        disabled={busy}
        onClick={() => {
          void inspect();
        }}
      >
        Review saved revision
      </button>
      {error && <span role="alert">{error}</span>}
      <Modal
        className="ps-studio-modal"
        isOpen={latest !== null}
        onClose={() => {
          setLatest(null);
        }}
        title="Review the saved revision"
        subtitle="Loading it keeps your unsaved version in Undo. No changes are saved automatically."
        maxWidth="lg"
      >
        {latest && (
          <RecoveryBody
            latest={latest}
            adopt={adopt}
            onClose={() => {
              setLatest(null);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function RecoveryBody({
  latest,
  adopt,
  onClose,
}: {
  latest: StudioSnapshot;
  adopt: (value: StudioSnapshot) => void;
  onClose: () => void;
}) {
  return (
    <>
      {' '}
      <div className="ps-recovery">
        <strong>
          Revision {latest.document.revision} · {latest.document.title || 'Untitled proposal'}
        </strong>
        <p>
          {latest.document.customer.name} · {latest.document.property.address}
        </p>
        <p>
          {latest.document.services.length} services · {latest.document.pages.length} pages
        </p>
        <ul>
          {latest.document.services.map((service) => (
            <li key={service.id}>{service.title}</li>
          ))}
        </ul>
        <p>
          After loading, use Undo to bring back your unsaved version so you can copy or reapply its
          changes.
        </p>
        <div className="ps-leave-actions">
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
          >
            Keep editing my draft
          </button>
          <button
            type="button"
            onClick={() => {
              adopt(latest);
              onClose();
            }}
          >
            Load saved revision
          </button>
        </div>
      </div>
    </>
  );
}
