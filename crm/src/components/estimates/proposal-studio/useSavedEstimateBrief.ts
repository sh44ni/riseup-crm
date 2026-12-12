import { useEffect, useRef, useState } from 'react';
import type { PreparationController } from './useEstimatePreparation';
import type { StudioSnapshot } from './studio.types';
import { errorMessage } from './editorValues';

const cacheKey = (id: string) => `estimate-brief:${id}`;
function recover(id: string, fallback: string) {
  try {
    return sessionStorage.getItem(cacheKey(id)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function useSavedEstimateBrief(c: PreparationController, uploading: boolean) {
  const initial = c.state.snapshot.guidance?.brief ?? '';
  const [brief, setBrief] = useState(() => recover(c.state.draft.id, initial));
  const current = useRef(brief),
    saved = useRef(initial);
  const pending = useRef<Promise<StudioSnapshot | null> | null>(null);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  const dirty = brief !== saved.current;
  const changeBrief = (value: string) => {
    current.current = value;
    setBrief(value);
    setError('');
    try {
      sessionStorage.setItem(cacheKey(c.state.draft.id), value);
    } catch {
      /* Server saving remains available. */
    }
  };
  const save = async (): Promise<StudioSnapshot | null> => {
    // Queue before the first await so autosave, generation and Back cannot race.
    if (pending.current) {
      if (!(await pending.current)) return null;
      return save();
    }
    const task = persistLatest(c, current, saved)
      .catch((cause: unknown) => {
        setError(errorMessage(cause));
        return null;
      })
      .finally(() => {
        pending.current = null;
        setSaving(false);
      });
    pending.current = task;
    setSaving(true);
    setError('');
    return task;
  };
  const latestSave = useRef(save);
  latestSave.current = save;
  useEffect(() => {
    if (!dirty || c.busy || uploading || saving || error || c.props.readOnly) return;
    const timer = window.setTimeout(() => {
      void latestSave.current();
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [brief, dirty, c.busy, uploading, saving, error, c.props.readOnly]);
  return { brief, changeBrief, save, saving, dirty, error };
}

async function persist(
  c: PreparationController,
  current: { current: string },
  saved: { current: string },
) {
  const snapshot = await c.state.save();
  if (!snapshot || current.current === saved.current) return snapshot;
  if (!c.props.transport.saveBrief)
    throw new Error('Brief saving is unavailable. Reload the estimate.');
  const value = current.current;
  const result = await c.props.transport.saveBrief(
    snapshot.document,
    value,
    snapshot.guidance?.version ?? 0,
  );
  c.state.adopt(result, 'save');
  saved.current = value;
  if (current.current === value) {
    try {
      sessionStorage.removeItem(cacheKey(c.state.draft.id));
    } catch {
      /* No recovery cache. */
    }
  }
  return result;
}

async function persistLatest(
  c: PreparationController,
  current: { current: string },
  saved: { current: string },
) {
  let result = await persist(c, current, saved);
  while (result && current.current !== saved.current) result = await persist(c, current, saved);
  return result;
}
