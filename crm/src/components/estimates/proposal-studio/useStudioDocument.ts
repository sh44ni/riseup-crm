import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { ProposalDocument } from './document.types';
import type { EditDocument, StudioSnapshot, StudioTransport } from './studio.types';
import { errorMessage } from './editorValues';
import { repairDraftBindings } from './repairDraftBindings';
import { useIsMounted } from './useIsMounted';

interface DraftHistory {
  draft: ProposalDocument;
  past: ProposalDocument[];
  future: ProposalDocument[];
}
type AdoptMode = 'save' | 'change';

export function useStudioDocument(initial: StudioSnapshot, transport: StudioTransport) {
  const [snapshot, setSnapshot] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const history = useLocalHistory(initial.document, inFlight);
  const { draft, edit, undo, redo, replace } = history;
  const current = useRef(draft);
  const saved = useRef(snapshot);
  current.current = draft;
  const alive = useIsMounted();
  const dirty = JSON.stringify(draft) !== JSON.stringify(snapshot.document);
  const adopt = useCallback(
    (value: StudioSnapshot, mode: AdoptMode = 'change') => {
      if (!alive()) return;
      value = { ...saved.current, ...value, guidance: value.guidance ?? saved.current.guidance };
      setSnapshot(value);
      saved.current = value;
      current.current = value.document;
      replace(value.document, mode);
      setError('');
    },
    [alive, replace],
  );
  const save = useCallback(async (): Promise<StudioSnapshot | null> => {
    if (inFlight.current) return null;
    if (JSON.stringify(current.current) === JSON.stringify(saved.current.document))
      return saved.current;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      return await persistDraft(
        transport,
        current.current,
        (value) => {
          adopt(value, 'save');
        },
        setError,
      );
    } finally {
      inFlight.current = false;
      if (alive()) setBusy(false);
    }
  }, [transport, adopt, alive]);
  useUnloadGuard(dirty, busy);
  return {
    snapshot,
    draft,
    dirty,
    busy,
    error,
    edit,
    save,
    adopt,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    setError,
  };
}

function useLocalHistory(initial: ProposalDocument, inFlight: RefObject<boolean>) {
  const [history, setHistory] = useState<DraftHistory>({ draft: initial, past: [], future: [] });
  const edit: EditDocument = useCallback(
    (change) => {
      if (inFlight.current) return;
      setHistory((previous) => {
        const next = structuredClone(previous.draft);
        change(next);
        repairDraftBindings(next);
        if (JSON.stringify(next) === JSON.stringify(previous.draft)) return previous;
        return { draft: next, past: [...previous.past.slice(-29), previous.draft], future: [] };
      });
    },
    [inFlight],
  );
  const replace = useCallback((document: ProposalDocument, mode: AdoptMode) => {
    setHistory((previous) => adoptHistory(previous, document, mode));
  }, []);
  const undo = () => {
    if (inFlight.current) return;
    setHistory((previous) => {
      const next = previous.past.at(-1);
      return next
        ? {
            draft: next,
            past: previous.past.slice(0, -1),
            future: [previous.draft, ...previous.future],
          }
        : previous;
    });
  };
  const redo = () => {
    if (inFlight.current) return;
    setHistory((previous) => {
      const next = previous.future.at(0);
      return next
        ? {
            draft: next,
            past: [...previous.past, previous.draft],
            future: previous.future.slice(1),
          }
        : previous;
    });
  };
  return { ...history, edit, replace, undo, redo };
}

function useUnloadGuard(dirty: boolean, busy: boolean) {
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (dirty || busy) event.preventDefault();
    };
    window.addEventListener('beforeunload', prevent);
    return () => {
      window.removeEventListener('beforeunload', prevent);
    };
  }, [dirty, busy]);
}

async function persistDraft(
  transport: StudioTransport,
  document: ProposalDocument,
  adopt: (value: StudioSnapshot) => void,
  onError: (message: string) => void,
): Promise<StudioSnapshot | null> {
  try {
    const value = await transport.save(document);
    adopt(value);
    return value;
  } catch (cause) {
    onError(errorMessage(cause));
    return null;
  }
}

function adoptHistory(
  previous: DraftHistory,
  document: ProposalDocument,
  mode: AdoptMode,
): DraftHistory {
  const rebase = (value: ProposalDocument) => ({ ...value, revision: document.revision });
  const past = mode === 'save' ? previous.past : [...previous.past.slice(-29), previous.draft];
  return {
    draft: document,
    past: past.map(rebase),
    future: mode === 'save' ? previous.future.map(rebase) : [],
  };
}
