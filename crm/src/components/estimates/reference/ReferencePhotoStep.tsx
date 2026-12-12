import { useState } from 'react';
import { ReferencePhotos } from './ReferencePhotos';
import type { ReferenceDefaults, ReferenceProposal } from './referenceTypes';

export function ReferencePhotoStep({
  data,
  defaults,
  onChange,
  onPageChange,
}: {
  data: ReferenceProposal;
  defaults: ReferenceDefaults;
  onChange: (photos: ReferenceProposal['photos'], captions?: ReferenceProposal['captions']) => void;
  onPageChange: (page: number) => void;
}) {
  const [page, setPage] = useState(1);
  return (
    <div className="space-y-5">
      <div
        className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/10"
        aria-label="Photo pages"
      >
        {defaults.template.pages
          .filter((item) => defaults.photoSlots.some((slot) => slot.page === item.number))
          .map((item) => {
            const slots = defaults.photoSlots.filter((slot) => slot.page === item.number);
            const filled = slots.filter((slot) =>
              Boolean(data.photos[slot.id]?.url || data.photos[slot.id]?.linkedTo),
            ).length;
            return (
              <button
                type="button"
                key={item.number}
                aria-pressed={page === item.number}
                onClick={() => {
                  setPage(item.number);
                  onPageChange(item.number);
                }}
                className={`flex-1 min-w-16 px-3 py-2 rounded-lg text-xs font-bold transition-all ${page === item.number ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-sky-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
              >
                Page {item.number}
                <span className="block text-[10px] opacity-70 mt-0.5">
                  {filled}/{slots.length} photos
                </span>
              </button>
            );
          })}
      </div>
      <ReferencePhotos data={data} slots={defaults.photoSlots} page={page} onChange={onChange} />
    </div>
  );
}
