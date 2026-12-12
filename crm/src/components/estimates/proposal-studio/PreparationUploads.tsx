import { useEffect, useRef, useState } from 'react';
import { FileText, ImagePlus, Map, Paperclip, X } from 'lucide-react';
import type { StudioTransport } from './studio.types';
import type { PreparationParts } from './useEstimatePreparation';

export function PreparationUploads({ c, p, disabled }: PreparationParts) {
  const photos = useRef<HTMLInputElement>(null),
    maps = useRef<HTMLInputElement>(null),
    references = useRef<HTMLInputElement>(null);
  return (
    <section className="ps-brief-section" aria-label="Estimate materials">
      <h3>Photos, maps & references</h3>
      <p className="ps-brief-hint">
        Add all the materials the AI should consider. Marked maps stay as supplied images.
      </p>
      <div className="ps-brief-upload-actions">
        <button type="button" disabled={disabled} onClick={() => photos.current?.click()}>
          <ImagePlus size={15} /> Project photos
        </button>
        <button type="button" disabled={disabled} onClick={() => maps.current?.click()}>
          <Map size={15} /> Marked map images
        </button>
        <button type="button" disabled={disabled} onClick={() => references.current?.click()}>
          <Paperclip size={15} /> References / job notes
        </button>
      </div>
      <input
        ref={photos}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="ps-sr"
        aria-label="Upload project photos"
        onChange={(e) => {
          void p.upload(Array.from(e.target.files ?? []), 'photo');
          e.target.value = '';
        }}
      />
      <input
        ref={maps}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="ps-sr"
        aria-label="Upload marked map images"
        onChange={(e) => {
          void p.upload(Array.from(e.target.files ?? []), 'map');
          e.target.value = '';
        }}
      />
      <input
        ref={references}
        type="file"
        multiple
        accept=".pdf,.txt,.md"
        className="ps-sr"
        aria-label="Upload references or job notes"
        onChange={(e) => {
          void p.upload(Array.from(e.target.files ?? []), 'reference');
          e.target.value = '';
        }}
      />
      <PreparationFiles c={c} p={p} disabled={disabled} />
      {p.uploading && (
        <p role="status" className="ps-brief-hint">
          Saving your materials…
        </p>
      )}
      <p className="ps-brief-hint">
        Images: up to 15 MB each. References: PDF, TXT or MD, up to 5 MB each. Scanned reference
        pages can be supplied as images.
      </p>
    </section>
  );
}

function PreparationFiles({ c, p, disabled }: PreparationParts) {
  const sources = c.state.snapshot.sourceFiles ?? [];
  return (
    <div className="ps-brief-files">
      {c.state.draft.placements.map((placement) => {
        const source = sources.find((s) => s.assetId === placement.assetId);
        return (
          <div className="ps-brief-file" key={placement.id}>
            <SourceThumbnail
              transport={c.props.transport}
              documentId={c.state.draft.id}
              assetId={placement.assetId}
            />
            <div>
              <strong>{source?.filename || 'Uploaded image'}</strong>
              <span>{source?.purpose === 'map' ? 'Marked map image' : 'Project photo'}</span>
            </div>
            <button
              type="button"
              aria-label={`Remove ${source?.filename || 'image'}`}
              disabled={disabled}
              onClick={() => {
                void p.remove(placement.id, false);
              }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {(c.state.snapshot.guidance?.referenceSources ?? []).map((source) => (
        <div className="ps-brief-file" key={source.id}>
          <FileText size={24} />
          <div>
            <strong>{source.filename}</strong>
            <span>{source.warning || 'Reference text available to the AI'}</span>
          </div>
          <button
            type="button"
            aria-label={`Remove ${source.filename}`}
            disabled={disabled}
            onClick={() => {
              void p.remove(source.id, true);
            }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function SourceThumbnail({
  transport,
  documentId,
  assetId,
}: {
  transport: StudioTransport;
  documentId: string;
  assetId: string;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true,
      value = '';
    void transport
      .image(documentId, assetId)
      .then((blob) => {
        value = URL.createObjectURL(blob);
        if (active) setUrl(value);
        else URL.revokeObjectURL(value);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (value) URL.revokeObjectURL(value);
    };
  }, [transport, documentId, assetId]);
  return url ? <img src={url} alt="Attached project material" /> : <ImagePlus size={24} />;
}
