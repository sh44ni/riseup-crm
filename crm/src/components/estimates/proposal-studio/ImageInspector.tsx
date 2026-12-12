import { EditorSelect } from './EditorSelect';
import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ImagePlacement, ProposalDocument } from './document.types';
import type { EditDocument, ManualCommand, StudioTransport, UploadRequest } from './studio.types';
import { EditorField } from './EditorField';
import { ImageActions } from './ImageActions';

interface ImageInspectorProps {
  onBack: () => void;
  document: ProposalDocument;
  placement: ImagePlacement;
  edit: EditDocument;
  transport: StudioTransport;
  command: (value: ManualCommand) => Promise<void>;
  upload: (value: UploadRequest) => Promise<void>;
}
export function ImageInspector({
  document,
  placement,
  edit,
  transport,
  command,
  upload,
  onBack,
}: ImageInspectorProps) {
  const asset = document.assets.find((item) => item.id === placement.assetId);
  const [url, setUrl] = useState('');
  const [imageError, setImageError] = useState('');
  useEffect(() => {
    let active = true;
    let localUrl = '';
    setUrl('');
    setImageError('');
    void transport
      .image(document.id, placement.assetId)
      .then((blob) => {
        if (active) {
          localUrl = URL.createObjectURL(blob);
          setUrl(localUrl);
        }
      })
      .catch(() => {
        if (active) setImageError('Image unavailable. The original is still attached.');
      });
    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [document.id, placement.assetId, transport]);
  const update = (change: (value: ImagePlacement) => void) => {
    edit((draft) => {
      const value = draft.placements.find((item) => item.id === placement.id);
      if (value) change(value);
    });
  };
  return (
    <div className="ps-inspector-fields">
      <button type="button" className="ps-text-button" onClick={onBack}>
        All photos & maps
      </button>
      <div className="ps-inspector-intro">
        <span className="ps-kicker">IMAGE PLACEMENT</span>
        <h3>{asset?.classification === 'property_map' ? 'Uploaded map' : 'Photo & crop'}</h3>
        <p>Each placement keeps its own crop. The original stays intact.</p>
      </div>
      {url && (
        <div className="ps-crop-preview">
          <img
            src={url}
            alt={placement.caption || 'Selected uploaded image'}
            style={{
              objectFit: placement.fit,
              objectPosition: `${String(placement.x * 100)}% ${String(placement.y * 100)}%`,
              transform: `scale(${String(placement.zoom)})`,
            }}
          />
        </div>
      )}
      {imageError && <p role="alert">{imageError}</p>}
      <CropControls placement={placement} update={update} />
      <EditorField
        label="Caption"
        value={placement.caption}
        onChange={(caption) => {
          update((value) => {
            value.caption = caption;
          });
        }}
      />
      <ImageServiceSelect document={document} placement={placement} update={update} />
      <ImageFacts asset={asset} edit={edit} />
      <ImageActions document={document} placement={placement} command={command} upload={upload} />
    </div>
  );
}

function CropControls({
  placement,
  update,
}: {
  placement: ImagePlacement;
  update: (change: (value: ImagePlacement) => void) => void;
}) {
  return (
    <>
      {' '}
      <div className="ps-segment" aria-label="Image fit">
        {(['contain', 'cover'] as const).map((fit) => (
          <button
            type="button"
            key={fit}
            aria-pressed={placement.fit === fit}
            onClick={() => {
              update((value) => {
                value.fit = fit;
              });
            }}
          >
            {fit === 'contain' ? 'Show full image' : 'Fill frame'}
          </button>
        ))}
      </div>
      {(['x', 'y', 'zoom'] as const).map((field) => (
        <label className="ps-field" key={field}>
          {{ x: 'Horizontal position', y: 'Vertical position', zoom: 'Zoom' }[field]}
          <input
            type="range"
            min={field === 'zoom' ? 1 : 0}
            max={field === 'zoom' ? 8 : 1}
            step={0.01}
            value={placement[field]}
            onChange={(event) => {
              const number = Number(event.target.value);
              update((value) => {
                value[field] = number;
              });
            }}
          />
        </label>
      ))}
      <button
        type="button"
        className="ps-text-button"
        onClick={() => {
          update((value) => {
            value.x = 0.5;
            value.y = 0.5;
            value.zoom = 1;
          });
        }}
      >
        <RotateCcw size={14} /> Reset crop
      </button>
    </>
  );
}

function ImageFacts({
  asset,
  edit,
}: {
  asset: ProposalDocument['assets'][number] | undefined;
  edit: EditDocument;
}) {
  return (
    <>
      {' '}
      {asset && (
        <div className="ps-image-facts">
          <span>
            {asset.width} × {asset.height} px ·{' '}
            {asset.origin === 'property' ? 'Property image' : `${asset.origin} reference`}
          </span>
          <label className="ps-check">
            <input
              type="checkbox"
              checked={asset.classificationConfirmed}
              onChange={(event) => {
                const confirmed = event.target.checked;
                edit((draft) => {
                  const value = draft.assets.find((item) => item.id === asset.id);
                  if (value) value.classificationConfirmed = confirmed;
                });
              }}
            />
            I confirmed the image type: {asset.classification.replaceAll('_', ' ') || 'photo'}
          </label>
        </div>
      )}
    </>
  );
}

function ImageServiceSelect({
  document,
  placement,
  update,
}: {
  document: ProposalDocument;
  placement: ImagePlacement;
  update: (change: (value: ImagePlacement) => void) => void;
}) {
  return (
    <>
      {' '}
      <EditorSelect
        label="Related service"
        value={placement.serviceId ?? ''}
        onChange={(event) => {
          const id = event.target.value;
          update((value) => {
            value.serviceId = id || null;
          });
        }}
      >
        <option value="">Whole project</option>
        {document.services.map((service) => (
          <option key={service.id} value={service.id}>
            {service.title}
          </option>
        ))}
      </EditorSelect>
    </>
  );
}
