import { useState } from 'react';
import { Check, Circle, FileCheck2, Loader2 } from 'lucide-react';
import type { ReferenceProposal, ReferenceSlot } from './referenceTypes';

export function ReferenceDraftReview({
  data,
  slots,
  onSectionChange,
  onSave,
}: {
  data: ReferenceProposal;
  slots: ReferenceSlot[];
  onSectionChange: (step: number) => void;
  onSave: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const filled = slots.filter((slot) => {
    let image = data.photos[slot.id];
    const visited = new Set<string>();
    while (image?.linkedTo && !visited.has(image.linkedTo)) {
      visited.add(image.linkedTo);
      image = data.photos[image.linkedTo];
    }
    return Boolean(image?.url);
  }).length;
  const checks = [
    {
      label: 'Client details',
      detail: data.client.name || 'Enter a client name',
      complete: Boolean(data.client.name && data.client.property && data.client.email),
      step: 0,
    },
    {
      label: 'Photographs',
      detail: `${filled} of ${slots.length} frames filled`,
      complete: filled === slots.length,
      step: 1,
    },
    {
      label: 'Scope & pricing',
      detail: `${data.selectedServiceIds.length} services selected`,
      complete:
        (data.total !== null && Number.isFinite(Number(data.total))) ||
        (data.selectedServiceIds.length > 0 &&
          data.selectedServiceIds.every((id) =>
            data.services.some(
              (service) =>
                service &&
                typeof service === 'object' &&
                !Array.isArray(service) &&
                service.id === id &&
                service.price !== null &&
                service.price !== undefined &&
                Number.isFinite(Number(service.price)),
            ),
          )),
      step: 2,
    },
    {
      label: 'Warranty & payment',
      detail: 'Review the coverage and payment entries',
      complete:
        data.payments.length > 0 &&
        data.payments.every(
          (stage) =>
            stage && typeof stage === 'object' && !Array.isArray(stage) && stage.kind !== 'blank',
        ),
      step: 3,
    },
  ];
  const save = async () => {
    setSaving(true);
    try {
      await onSave();
    } catch {
      /* The wizard shows the save error. */
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="rounded-2xl modal-inner-tile border border-slate-200/80 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/10">
        {checks.map((check) => (
          <button
            type="button"
            key={check.label}
            onClick={() => onSectionChange(check.step)}
            className="w-full text-left flex items-center gap-3 p-4 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <span className={check.complete ? 'text-emerald-500' : 'text-slate-400'}>
              {check.complete ? <Check size={18} /> : <Circle size={18} />}
            </span>
            <span className="flex-1">
              <strong className="block text-sm">{check.label}</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">{check.detail}</span>
            </span>
            <span className="text-xs font-bold text-brand-600 dark:text-sky-400">Review</span>
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 p-4 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
        This layout is in visual review. Download and sending become available after verification.
        You can save and continue editing your draft.
      </div>
      <button
        type="button"
        onClick={() => {
          void save();
        }}
        disabled={saving}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-50"
      >
        {saving ? <Loader2 size={16} className="animate-spin" /> : <FileCheck2 size={16} />}Save
        draft
      </button>
    </div>
  );
}
