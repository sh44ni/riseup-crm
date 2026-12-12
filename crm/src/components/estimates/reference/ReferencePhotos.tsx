import { useRef, useState } from 'react';
import { referenceInput } from './referenceFormStyles';
import { PhotoFrameEditor } from '../wizard/PhotoFrameEditor';
import { PhotoAnnotations } from './PhotoAnnotations';
import { uploadReferencePhoto } from './referencePhotoUpload';
import type { ReferencePhoto, ReferenceProposal, ReferenceSlot } from './referenceTypes';

export function ReferencePhotos({
  data,
  slots,
  onChange,
  page,
}: {
  data: ReferenceProposal;
  slots: ReferenceSlot[];
  onChange: (photos: ReferenceProposal['photos'], captions?: ReferenceProposal['captions']) => void;
  page?: number;
}) {
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visibleSlots = page ? slots.filter((slot) => slot.page === page) : slots;
  const latest = useRef(data);
  latest.current = data;
  const upload = async (id: string, file?: File) => {
    if (!file) return;
    setUploading(id);
    setError(null);
    try {
      const image = await uploadReferencePhoto(file, slots.find((slot) => slot.id === id)?.fit);
      onChange({
        ...latest.current.photos,
        [id]: image,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo');
    } finally {
      setUploading(null);
    }
  };
  const galleries = [
    ...new Set(
      visibleSlots.filter((slot) => slot.id.startsWith('condition-')).map((slot) => slot.page),
    ),
  ];
  const uploadGallery = async (page: number, files: FileList | null) => {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    const targets = slots.filter(
      (slot) =>
        slot.page === page && slot.id.startsWith('condition-') && !latest.current.photos[slot.id],
    );
    if (selectedFiles.length > targets.length) {
      setError(
        `Choose up to ${targets.length} photographs for the empty frames on page ${page}. Replace occupied frames individually.`,
      );
      return;
    }
    setError(null);
    const uploaded: ReferenceProposal['photos'] = {};
    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        setUploading(`Gallery ${i + 1} of ${selectedFiles.length}`);
        uploaded[targets[i].id] = await uploadReferencePhoto(selectedFiles[i], targets[i].fit);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload gallery');
    } finally {
      if (Object.keys(uploaded).length) onChange({ ...latest.current.photos, ...uploaded });
      setUploading(null);
    }
  };
  return (
    <div className="space-y-6">
      {galleries.map((page) => (
        <label
          key={page}
          className="block text-sm modal-inner-tile border border-slate-200/80 dark:border-white/10 rounded-2xl p-4"
        >
          Upload gallery for page {page}
          <span className="block text-xs text-slate-500 my-2">
            Photographs fill empty numbered frames in the selected file order. Captions and crops
            can be edited below.
          </span>
          <input
            className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-sky-50 file:text-sky-700 file:font-bold dark:file:bg-sky-950/50 dark:file:text-sky-300 cursor-pointer"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif"
            disabled={uploading !== null}
            aria-label={`Upload gallery for page ${page}`}
            onChange={(event) => {
              void uploadGallery(page, event.target.files);
              event.target.value = '';
            }}
          />
        </label>
      ))}
      {uploading?.startsWith('Gallery') && (
        <p role="status">Uploading {uploading.toLowerCase()}…</p>
      )}
      {error && (
        <p role="alert" className="text-rose-600">
          {error}
        </p>
      )}
      {visibleSlots.map((slot) => {
        const placement = data.photos[slot.id];
        const source = placement?.linkedTo ? data.photos[placement.linkedTo] : placement;
        const displayed =
          placement && source
            ? {
                ...placement,
                url: source.url,
                filename: source.filename,
                width: source.width,
                height: source.height,
              }
            : null;
        return (
          <section
            key={slot.id}
            className="modal-inner-tile border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 space-y-3"
          >
            <h3 className="font-semibold text-sm">
              Page {slot.page} · {slot.label}
            </h3>
            <input
              aria-label={`Upload ${slot.label}`}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-sky-50 file:text-sky-700 file:font-bold dark:file:bg-sky-950/50 dark:file:text-sky-300 cursor-pointer"
              type="file"
              disabled={uploading !== null}
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(event) => {
                void upload(slot.id, event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            {uploading === slot.id && <p role="status">Uploading…</p>}
            <label className="block text-xs">
              Reuse another photograph
              <select
                disabled={uploading !== null}
                className={`${referenceInput} mt-1`}
                value={placement?.linkedTo ?? ''}
                onChange={(event) => {
                  const linkedTo = event.target.value;
                  onChange({
                    ...data.photos,
                    [slot.id]: linkedTo
                      ? { url: '', filename: '', x: 0, y: 0, zoom: 1, linkedTo }
                      : null,
                  });
                }}
              >
                <option value="">Independent upload</option>
                {slots
                  .filter(
                    (other) =>
                      other.id !== slot.id &&
                      data.photos[other.id]?.url &&
                      !data.photos[other.id]?.linkedTo,
                  )
                  .map((other) => (
                    <option value={other.id} key={other.id}>
                      {other.label}
                    </option>
                  ))}
              </select>
            </label>
            {displayed && (
              <>
                <PhotoFrameEditor
                  photo={displayed}
                  label={slot.label}
                  aspectRatio={slot.aspectRatio ?? (slot.id === 'diagram' ? 1 : 1.7)}
                  fit={placement?.fit ?? 'cover'}
                  clipPath={slot.clipPath}
                  onChange={(updated) => {
                    onChange({
                      ...data.photos,
                      [slot.id]: {
                        ...placement,
                        x: updated.x,
                        y: updated.y,
                        zoom: updated.zoom,
                      } as ReferencePhoto,
                    });
                  }}
                  onRemove={() => {
                    onChange({ ...data.photos, [slot.id]: null });
                  }}
                />
                <label className="text-xs block">
                  Fit{' '}
                  <select
                    className={`${referenceInput} mt-1`}
                    value={placement?.fit ?? 'cover'}
                    onChange={(event) => {
                      onChange({
                        ...data.photos,
                        [slot.id]: {
                          ...placement,
                          fit: event.target.value as 'cover' | 'contain',
                        } as ReferencePhoto,
                      });
                    }}
                  >
                    <option value="cover">Fill frame</option>
                    <option value="contain">Show full diagram / screenshot</option>
                  </select>
                </label>
              </>
            )}
            {displayed &&
              ['diagram', 'appendix', 'cover-aerial', 'scope-aerial'].includes(slot.id) && (
                <PhotoAnnotations
                  key={displayed.url}
                  photo={displayed}
                  onChange={(annotations, dimensions) => {
                    onChange({
                      ...latest.current.photos,
                      [slot.id]: {
                        ...latest.current.photos[slot.id],
                        annotations,
                        ...dimensions,
                      } as ReferencePhoto,
                    });
                  }}
                />
              )}
            <label className="block text-xs">
              Caption
              <input
                className={`${referenceInput} block mt-1`}
                value={data.captions[slot.id] ?? ''}
                onChange={(event) => {
                  onChange(data.photos, { ...data.captions, [slot.id]: event.target.value });
                }}
              />
            </label>
          </section>
        );
      })}
    </div>
  );
}
