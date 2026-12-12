import { useRef, useState } from 'react';
import type { PreparationController } from './useEstimatePreparation';
import type { StudioSnapshot } from './studio.types';
import { errorMessage } from './editorValues';

type FileKind = 'photo' | 'map' | 'reference';
export function usePreparationFiles(
  c: PreparationController,
  save: () => Promise<StudioSnapshot | null>,
  setUploading: (value: boolean) => void,
) {
  const [error, setError] = useState('');
  const tokens = useRef(new Map<string, string>());
  const upload = async (files: File[], kind: FileKind) => {
    if (!files.length) return;
    setUploading(true);
    setError('');
    try {
      if (!(await save())) return;
      for (const file of files) {
        const key = `${kind}:${file.name}:${String(file.size)}:${String(file.lastModified)}`;
        const token = tokens.current.get(key) ?? crypto.randomUUID();
        tokens.current.set(key, token);
        await attachFile(c, file, kind, token);
        tokens.current.delete(key);
      }
    } catch (cause) {
      setError(errorMessage(cause));
      await refresh(c);
    } finally {
      setUploading(false);
    }
  };
  const remove = async (id: string, reference: boolean) => {
    setUploading(true);
    setError('');
    try {
      const snapshot = await save();
      if (!snapshot) return;
      const result =
        reference && c.props.transport.removeReference
          ? await c.props.transport.removeReference(
              snapshot.document,
              id,
              snapshot.guidance?.version ?? 0,
            )
          : await c.props.transport.command(snapshot.document, {
              action: 'remove_image',
              placementId: id,
            });
      c.state.adopt(result, 'save');
      await refresh(c);
    } catch (cause) {
      setError(errorMessage(cause));
      await refresh(c);
    } finally {
      setUploading(false);
    }
  };
  return { upload, remove, fileError: error };
}

async function refresh(c: PreparationController) {
  try {
    c.state.adopt(await c.props.transport.load(c.state.draft.id), 'save');
  } catch {
    /* Preserve the actionable error for retry. */
  }
}

async function attachFile(c: PreparationController, file: File, kind: FileKind, token: string) {
  const snapshot = await c.state.save();
  if (!snapshot) throw new Error('Could not save the current brief.');
  if (kind === 'reference') {
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose a reference smaller than 5 MB.');
    if (!c.props.transport.attachReference) throw new Error('Reference uploads are unavailable.');
    c.state.adopt(
      await c.props.transport.attachReference(
        snapshot.document,
        file,
        token,
        snapshot.guidance?.version ?? 0,
      ),
      'save',
    );
  } else {
    await c.actions.upload({ file, purpose: kind, origin: 'property', requestId: token });
  }
  c.state.adopt(await c.props.transport.load(snapshot.document.id), 'save');
}
