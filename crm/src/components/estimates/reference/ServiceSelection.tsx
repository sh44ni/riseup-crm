import type { ReferenceProposal } from './referenceTypes';

export function ServiceSelection({
  data,
  onChange,
}: {
  data: ReferenceProposal;
  onChange: (ids: string[]) => void;
}) {
  const choices = data.services.flatMap((service) => {
    if (!service || typeof service !== 'object' || Array.isArray(service)) return [];
    return typeof service.id === 'string' && typeof service.title === 'string'
      ? [{ id: service.id, title: service.title }]
      : [];
  });
  return (
    <fieldset className="rounded-2xl modal-inner-tile border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
      <legend className="font-bold text-sm px-1">Included in the agreed total</legend>
      <p className="text-xs text-slate-500">
        {data.pricingMode === 'alternative'
          ? 'Choose one service or the complete package.'
          : 'Select the services included in this estimate.'}
      </p>
      {choices.map((choice) => (
        <label
          className={`flex items-start gap-3 text-sm p-3 rounded-xl border cursor-pointer transition-colors ${data.selectedServiceIds.includes(choice.id) ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/60' : 'border-slate-200/70 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'}`}
          key={choice.id}
        >
          <input
            type={data.pricingMode === 'alternative' ? 'radio' : 'checkbox'}
            name="included-services"
            className="mt-0.5 accent-sky-600 shrink-0"
            checked={data.selectedServiceIds.includes(choice.id)}
            onChange={(event) =>
              onChange(
                data.pricingMode === 'alternative'
                  ? [choice.id]
                  : event.target.checked
                    ? [...data.selectedServiceIds, choice.id]
                    : data.selectedServiceIds.filter((id) => id !== choice.id),
              )
            }
          />
          {choice.title}
        </label>
      ))}
    </fieldset>
  );
}
