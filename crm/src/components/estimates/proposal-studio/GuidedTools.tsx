import { useRef, useState } from 'react';
import { ImagePlus, Map, Paperclip, Library } from 'lucide-react';
import type { useStudioController } from './useStudioController';

export function GuidedTools({ c }: { c: ReturnType<typeof useStudioController> }) {
  const { image, notes, purpose, disabled, error, upload, attachNotes } = useGuidedAttachments(c);
  return (
    <div className="ps-guided-tools">
      <div role="group" aria-label="Assistant tools">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            purpose.current = 'photo';
            image.current?.click();
          }}
        >
          <ImagePlus size={15} /> Photo
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            purpose.current = 'map';
            image.current?.click();
          }}
        >
          <Map size={15} /> Map image
        </button>
        <button type="button" disabled={disabled} onClick={() => notes.current?.click()}>
          <Paperclip size={15} /> Job notes
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            void c.assistant.send(
              'Look for relevant approved company knowledge for this page and suggest what to use.',
            );
          }}
        >
          <Library size={15} /> Company knowledge
        </button>
      </div>
      <input
        ref={image}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="ps-sr"
        aria-label="Upload estimate image"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
        }}
      />
      <input
        ref={notes}
        type="file"
        accept=".txt,.md,text/plain,text/markdown"
        className="ps-sr"
        aria-label="Attach job notes"
        onChange={(e) => {
          void attachNotes(e.target.files?.[0]);
        }}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function useGuidedAttachments(c: ReturnType<typeof useStudioController>) {
  const image = useRef<HTMLInputElement>(null);
  const notes = useRef<HTMLInputElement>(null);
  const purpose = useRef<'photo' | 'map'>('photo');
  const pendingUpload = useRef<{ key: string; token: string } | null>(null);
  const [error, setError] = useState('');
  const disabled = c.busy || Boolean(c.props.readOnly);
  const upload = async (file?: File) => {
    if (!file || disabled) return;
    const uploadPurpose = purpose.current;
    const key = `${file.name}:${String(file.size)}:${String(file.lastModified)}:${uploadPurpose}`;
    if (pendingUpload.current?.key !== key)
      pendingUpload.current = { key, token: crypto.randomUUID() };
    setError('');
    try {
      await c.actions.upload({
        file,
        purpose: uploadPurpose,
        origin: 'property',
        requestId: pendingUpload.current.token,
      });
      pendingUpload.current = null;
      await c.assistant.send(
        uploadPurpose === 'map'
          ? 'I uploaded a marked property map image. Preserve all its markings and labels, use contain, and prepare it for this estimate. Ask me where it belongs if needed.'
          : 'I uploaded a property photo. Help me use it on the current page if appropriate; otherwise suggest where it belongs.',
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed. Please try again.');
    } finally {
      if (image.current) image.current.value = '';
    }
  };
  const attachNotes = async (file?: File) => {
    if (!file || disabled) return;
    setError('');
    try {
      if (file.size > 80_000) throw new Error('Choose a text note smaller than 80 KB.');
      const text = await file.text();
      if (text.length > 17_000) throw new Error('Please shorten this note to 17,000 characters.');
      await c.assistant.send(
        `Use these attached job notes as reference material. Ask before treating any suggested commercial terms as confirmed.\n\n${text}`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read notes.');
    } finally {
      if (notes.current) notes.current.value = '';
    }
  };

  return { image, notes, purpose, disabled, error, upload, attachNotes };
}
