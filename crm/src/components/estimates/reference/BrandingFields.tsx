import { useRef, useState } from 'react';
import { api, API_ORIGIN } from '@/lib/api';

const slots = [
  { id: 'logo', label: 'Company logo' },
  { id: 'partner', label: 'Preferred contractor artwork' },
  { id: 'local', label: 'Locally owned artwork' },
  { id: 'bbb', label: 'Rating artwork' },
];

export function BrandingFields({
  value,
  onChange,
}: {
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  const latest = useRef(value);
  latest.current = value;
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const upload = async (key: string, file?: File) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await api.request<{ url: string }>('/admin/estimates/upload-photo', {
        method: 'POST',
        body,
      });
      onChange({ ...latest.current, [key]: response.url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };
  return (
    <fieldset className="space-y-4 modal-inner-tile border border-slate-200/80 dark:border-white/10 rounded-2xl p-4">
      <legend className="font-bold text-sm px-1">Logos & credentials</legend>
      {error && <p role="alert">{error}</p>}
      {slots.map((slot) => (
        <label key={slot.id} className="block text-sm">
          {slot.label}
          <input
            type="file"
            className="block w-full mt-2 text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-sky-50 file:text-sky-700 file:font-bold dark:file:bg-sky-950/50 dark:file:text-sky-300 cursor-pointer"
            disabled={uploading}
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              void upload(slot.id, event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {value[slot.id] && (
            <>
              <img
                alt={slot.label}
                className="h-16 max-w-40 object-contain bg-white mt-2"
                src={`${API_ORIGIN}${value[slot.id]}`}
              />
              <button
                type="button"
                className="text-xs text-sky-600"
                onClick={() => {
                  const next = { ...value };
                  delete next[slot.id];
                  onChange(next);
                }}
              >
                Restore reference artwork
              </button>
            </>
          )}
        </label>
      ))}
    </fieldset>
  );
}
