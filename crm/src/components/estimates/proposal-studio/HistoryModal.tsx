import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { Modal } from '../../../shared/ui/Modal';
import type { Revision, StudioSnapshot, StudioTransport } from './studio.types';
import { errorMessage } from './editorValues';

export function HistoryModal({
  open,
  onClose,
  id,
  revision,
  transport,
  save,
  adopt,
  readOnly,
}: {
  open: boolean;
  onClose: () => void;
  id: string;
  revision: number;
  transport: StudioTransport;
  save: () => Promise<StudioSnapshot | null>;
  adopt: (snapshot: StudioSnapshot) => void;
  readOnly?: boolean;
}) {
  const { items, error, setError } = useRevisionList(open, id, transport);
  const [busy, setBusy] = useState(false);
  const restore = async (source: number) => {
    setBusy(true);
    setError('');
    try {
      const current = await save();
      if (!current) {
        setError('Save your current work before restoring a revision.');
        return;
      }
      const next = await transport.restore(id, source, current.document.revision);
      adopt(next);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      className="ps-studio-modal"
      isOpen={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Proposal history"
      subtitle="Restoring creates a new revision. Earlier versions remain available."
      icon={<History size={18} />}
      maxWidth="lg"
      closeOnBackdrop={!busy}
    >
      <div className="ps-history">
        {error && <p role="alert">{error}</p>}
        {items.length === 0 && !error && <p role="status">Loading revisions…</p>}
        <RevisionList
          items={items}
          revision={revision}
          busy={busy || Boolean(readOnly)}
          restore={restore}
        />
      </div>
    </Modal>
  );
}

function RevisionList({
  items,
  revision,
  busy,
  restore,
}: {
  items: Revision[];
  revision: number;
  busy: boolean;
  restore: (revision: number) => Promise<void>;
}) {
  return (
    <>
      {' '}
      {items.map((item) => (
        <div key={item.revision}>
          <div>
            <strong>
              Revision {item.revision}
              {item.revision === revision ? ' · Current' : ''}
            </strong>
            <p>{item.summary}</p>
            <small>
              {new Date(item.createdAt).toLocaleString()} ·{' '}
              {item.actorKind === 'ai' ? 'Assistant edit' : 'Manual edit'}
            </small>
          </div>
          <button
            type="button"
            disabled={busy || item.revision === revision}
            onClick={() => {
              void restore(item.revision);
            }}
          >
            <RotateCcw size={14} />
            Restore
          </button>
        </div>
      ))}
    </>
  );
}

function useRevisionList(open: boolean, id: string, transport: StudioTransport) {
  const [items, setItems] = useState<Revision[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError('');
    void transport
      .revisions(id)
      .then((values) => {
        if (active) setItems(values);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [open, id, transport]);
  return { items, error, setError };
}
