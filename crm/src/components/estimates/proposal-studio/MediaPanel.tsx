import { EditorSelect } from './EditorSelect';
import { useRef, useState } from 'react';
import { ImagePlus, Map, UploadCloud } from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type { UploadRequest, StudioTransport } from './studio.types';
import { errorMessage } from './editorValues';
import { MediaThumbnail } from './MediaThumbnail';

interface QueuedUpload extends UploadRequest {
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  error: string;
}
export function MediaPanel({
  document,
  disabled,
  upload,
  onSelect,
  transport,
}: {
  document: ProposalDocument;
  disabled: boolean;
  upload: (request: UploadRequest) => Promise<void>;
  onSelect: (id: string) => void;
  transport: StudioTransport;
}) {
  const [purpose, setPurpose] = useState<'photo' | 'map'>('photo');
  const [origin, setOrigin] = useState<'property' | 'manufacturer' | 'stock'>('property');
  const [queue, setQueue] = useState<QueuedUpload[]>([]);
  const [working, setWorking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const submit = async (items: QueuedUpload[]) => {
    if (working || disabled) return;
    setWorking(true);
    for (const item of items) {
      markUpload(setQueue, item.requestId, 'uploading');
      try {
        await upload(item);
        markUpload(setQueue, item.requestId, 'done');
      } catch (cause) {
        markUpload(setQueue, item.requestId, 'failed', errorMessage(cause));
      }
    }
    setWorking(false);
  };
  const add = (files: File[]) => {
    if (working || disabled) return;
    const items: QueuedUpload[] = files.slice(0, 20).map((file) => ({
      file,
      purpose,
      origin: purpose === 'map' ? 'property' : origin,
      requestId: crypto.randomUUID(),
      status: 'waiting',
      error: '',
    }));
    setQueue((previous) => [...previous, ...items]);
    void submit(items);
  };
  return (
    <section className="ps-media-panel" aria-label="Photos and maps">
      <h3>Photos & maps</h3>
      <p>Add your property images. Marked maps stay exactly as supplied.</p>
      <MediaOptions
        purpose={purpose}
        setPurpose={setPurpose}
        origin={origin}
        setOrigin={setOrigin}
      />
      <MediaDropzone
        purpose={purpose}
        working={working}
        disabled={disabled}
        fileInput={fileInput}
        add={add}
      />
      <MediaUploadList
        transport={transport}
        queue={queue}
        working={working}
        disabled={disabled}
        submit={submit}
        document={document}
        onSelect={onSelect}
      />
    </section>
  );
}

function MediaDropzone({
  purpose,
  working,
  disabled,
  fileInput,
  add,
}: {
  purpose: 'map' | 'photo';
  working: boolean;
  disabled: boolean;
  fileInput: React.RefObject<HTMLInputElement | null>;
  add: (files: File[]) => void;
}) {
  return (
    <>
      {' '}
      <div
        className="ps-dropzone"
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          add(Array.from(event.dataTransfer.files));
        }}
      >
        <UploadCloud size={25} />
        <strong>{purpose === 'map' ? 'Upload the marked map' : 'Drop photos here'}</strong>
        <span>JPEG, PNG, WebP · up to 15 MB each</span>
        <button
          type="button"
          disabled={working || disabled}
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          Choose {purpose === 'map' ? 'map images' : 'photos'}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(event) => {
            add(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
      </div>
    </>
  );
}

function MediaUploadList({
  queue,
  working,
  disabled,
  submit,
  document,
  onSelect,
  transport,
}: {
  queue: QueuedUpload[];
  working: boolean;
  disabled: boolean;
  submit: (items: QueuedUpload[]) => Promise<void>;
  document: ProposalDocument;
  onSelect: (id: string) => void;
  transport: StudioTransport;
}) {
  return (
    <>
      {' '}
      <ul className="ps-upload-list" aria-live="polite">
        {queue.map((item) => (
          <li key={item.requestId}>
            <span>{item.file.name}</span>
            <small>
              {item.status === 'done'
                ? 'Attached'
                : item.status === 'failed'
                  ? item.error
                  : item.status === 'uploading'
                    ? 'Uploading…'
                    : 'Queued'}
            </small>
            {item.status === 'failed' && (
              <button
                type="button"
                disabled={working || disabled}
                onClick={() => {
                  void submit([item]);
                }}
              >
                Retry
              </button>
            )}
          </li>
        ))}
      </ul>
      {document.placements.map((placement, index) => (
        <button
          type="button"
          className="ps-media-row"
          key={placement.id}
          onClick={() => {
            onSelect(placement.id);
          }}
        >
          <MediaThumbnail documentId={document.id} placement={placement} transport={transport} />
          <span>{placement.caption || `Image ${String(index + 1)}`}</span>
          <small>{placement.fit === 'contain' ? 'Full image' : 'Cropped'}</small>
        </button>
      ))}
    </>
  );
}

function MediaOptions({
  purpose,
  setPurpose,
  origin,
  setOrigin,
}: {
  purpose: 'photo' | 'map';
  setPurpose: React.Dispatch<React.SetStateAction<'photo' | 'map'>>;
  origin: UploadRequest['origin'];
  setOrigin: React.Dispatch<React.SetStateAction<UploadRequest['origin']>>;
}) {
  return (
    <>
      {' '}
      <div className="ps-segment">
        <button
          type="button"
          aria-pressed={purpose === 'photo'}
          onClick={() => {
            setPurpose('photo');
          }}
        >
          <ImagePlus size={14} /> Photos
        </button>
        <button
          type="button"
          aria-pressed={purpose === 'map'}
          onClick={() => {
            setPurpose('map');
          }}
        >
          <Map size={14} /> Map image
        </button>
      </div>
      {purpose === 'photo' && (
        <EditorSelect
          label="Image source"
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value as typeof origin);
          }}
        >
          <option value="property">This property</option>
          <option value="manufacturer">Manufacturer reference</option>
          <option value="stock">Stock reference</option>
        </EditorSelect>
      )}
    </>
  );
}

function markUpload(
  setQueue: React.Dispatch<React.SetStateAction<QueuedUpload[]>>,
  token: string,
  status: QueuedUpload['status'],
  error = '',
) {
  setQueue((previous) =>
    previous.map((value) => (value.requestId === token ? { ...value, status, error } : value)),
  );
}
