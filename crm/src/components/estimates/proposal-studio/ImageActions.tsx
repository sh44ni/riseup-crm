import { EditorSelect } from './EditorSelect';
import { useRef, useState } from 'react';
import { ArrowRightLeft, ImagePlus, Trash2 } from 'lucide-react';
import type { ImagePlacement, ProposalDocument } from './document.types';
import type { ManualCommand, UploadRequest } from './studio.types';

interface Props {
  document: ProposalDocument;
  placement: ImagePlacement;
  command: (value: ManualCommand) => Promise<void>;
  upload: (value: UploadRequest) => Promise<void>;
}
export function ImageActions({ document, placement, command, upload }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const asset = document.assets.find((item) => item.id === placement.assetId);
  const replace = async (file: File) => {
    if (!asset) return;
    try {
      await upload({
        file,
        purpose: asset.classification === 'property_map' ? 'map' : 'photo',
        origin: asset.origin,
        requestId: crypto.randomUUID(),
        replacePlacementId: placement.id,
      });
      setError('');
    } catch {
      setError('The image could not be replaced. The original is still in place.');
    }
  };
  return (
    <div className="ps-image-actions">
      <PlacementDestination document={document} placement={placement} command={command} />
      <button
        type="button"
        className="ps-text-button"
        onClick={() => {
          void command({ action: 'duplicate_image', placementId: placement.id });
        }}
      >
        Reuse image in a new placement
      </button>
      <button
        type="button"
        className="ps-text-button"
        onClick={() => {
          input.current?.click();
        }}
      >
        <ImagePlus size={14} />
        Replace image & reset crop
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void replace(file);
          event.target.value = '';
        }}
      />
      <button
        type="button"
        className="ps-remove"
        onClick={() => {
          void command({ action: 'remove_image', placementId: placement.id });
        }}
      >
        <Trash2 size={14} />
        Remove placement
      </button>
      <p className="ps-help">Earlier revisions retain the original image and crop.</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function PlacementDestination({
  document,
  placement,
  command,
}: Pick<Props, 'document' | 'placement' | 'command'>) {
  const [pageId, setPageId] = useState('');
  const pages = document.pages.filter((page) =>
    ['gallery', 'map', 'cover', 'inspection', 'scope'].includes(page.category),
  );
  return (
    <>
      {' '}
      <EditorSelect
        label="Move this placement to"
        value={pageId}
        onChange={(event) => {
          setPageId(event.target.value);
        }}
      >
        <option value="">Choose a page</option>
        {pages.map((page, index) => (
          <option key={page.id} value={page.id}>
            {index + 1}. {page.title || page.category}
          </option>
        ))}
      </EditorSelect>
      <button
        type="button"
        className="ps-text-button"
        disabled={!pageId}
        onClick={() => {
          void command({
            action: 'move_image',
            placementId: placement.id,
            pageId,
            serviceId: placement.serviceId,
          });
        }}
      >
        <ArrowRightLeft size={14} />
        Move placement
      </button>
    </>
  );
}
