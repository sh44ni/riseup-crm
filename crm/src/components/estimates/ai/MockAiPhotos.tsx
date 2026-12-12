import { useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import type { MockPhoto } from './mockAiEstimate';

interface Props {
  photos: MockPhoto[];
  onChange: (photos: MockPhoto[]) => void;
  disabled: boolean;
}

export function MockAiPhotos({ photos, onChange, disabled }: Props) {
  const urls = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const allocated = urls.current;
    return () => allocated.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const additions: MockPhoto[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      if (photos.length + additions.length >= 6) {
        errors.push('Up to 6 photos can be included.');
        break;
      }
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 10 * 1024 * 1024
      ) {
        errors.push(`${file.name}: use JPG, PNG, or WebP up to 10 MB.`);
        continue;
      }
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      additions.push({ id: url, name: file.name, url });
    }
    onChange([...photos, ...additions]);
    setError(errors.join(' '));
    if (input.current) input.current.value = '';
  };

  return (
    <section className="space-y-3" aria-label="Project photos">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold">
          Project photos{' '}
          <span className="text-slate-400 font-normal">{photos.length}/6 · optional</span>
        </h3>
        <button
          type="button"
          disabled={disabled || photos.length >= 6}
          onClick={() => input.current?.click()}
          className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 rounded-lg p-2 hover:bg-sky-50 dark:hover:bg-sky-950/50 disabled:opacity-40"
        >
          <ImagePlus size={15} /> Add photos
        </button>
        <input
          ref={input}
          type="file"
          aria-label="Upload project photos"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={disabled}
          className="sr-only"
          onChange={(event) => addPhotos(event.target.files)}
        />
      </div>
      {photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="relative min-w-0 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10"
            >
              <img src={photo.url} alt={photo.name} className="w-full h-24 object-cover" />
              <button
                type="button"
                aria-label={`Remove ${photo.name}`}
                disabled={disabled}
                onClick={() => {
                  URL.revokeObjectURL(photo.url);
                  urls.current.delete(photo.url);
                  onChange(photos.filter((item) => item.id !== photo.id));
                }}
                className="absolute top-1 right-1 rounded-full p-1 bg-slate-900/80 text-white hover:bg-rose-600 disabled:opacity-40"
              >
                <X size={13} />
              </button>
              <p
                className="truncate px-2 py-1.5 text-[10px] bg-white dark:bg-slate-800"
                title={photo.name}
              >
                {photo.name}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-slate-200 dark:border-white/15 p-5 flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400 hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-sky-950/20 transition-colors"
        >
          <ImagePlus size={24} />
          <span className="text-xs font-semibold">Add site photos to your concept</span>
          <span className="text-[11px]">JPG, PNG, WebP · up to 10 MB each</span>
        </button>
      )}
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Photos stay in this demo session and appear on page 2. Image analysis is simulated.
      </p>
      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </section>
  );
}
