import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { referenceInput, referenceLabel } from './referenceFormStyles';
import type { JsonValue } from './referenceTypes';

const labelFor = (key: string) =>
  key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .replace(/^./, (s) => s.toUpperCase());
const identifiers = new Set([
  'id',
  'leadId',
  'clientId',
  'photoSlot',
  'productSlot',
  'secondaryProductSlot',
]);
function itemTitle(value: JsonValue, index: number, path: string): string {
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.title === 'string'
  )
    return value.title.replace(/\s+/g, ' ').trim();
  return `${path === 'payments' ? 'Payment' : path === 'stages' ? 'Stage' : 'Service'} ${String(index + 1)}`;
}

export function ContentFields({
  value,
  onChange,
  path = '',
}: {
  value: JsonValue;
  onChange: (value: JsonValue) => void;
  path?: string;
}) {
  if (Array.isArray(value))
    return (
      <div className="space-y-3">
        {value.map((item, index) =>
          typeof item === 'string' ? (
            <div key={index} className="flex items-start gap-2">
              <span className="text-[10px] font-bold text-slate-400 pt-3 w-4 shrink-0">
                {index + 1}
              </span>
              <ContentFields
                value={item}
                path={`${path}.${String(index)}`}
                onChange={(next) => onChange(value.map((old, i) => (i === index ? next : old)))}
              />
              <button
                type="button"
                aria-label={`Remove line ${String(index + 1)}`}
                className="p-2.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ) : (
            <details
              key={index}
              open={index === 0}
              className="group rounded-2xl modal-inner-tile border border-slate-200/80 dark:border-white/10 overflow-hidden"
            >
              <summary className="flex items-center gap-3 p-4 cursor-pointer list-none text-sm font-bold text-slate-800 dark:text-slate-100">
                <span className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-brand-600 dark:text-sky-400 flex items-center justify-center text-xs shrink-0">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="flex-1">{itemTitle(item, index, path)}</span>
                <ChevronDown
                  size={15}
                  className="text-slate-400 group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="p-4 pt-1 border-t border-slate-100 dark:border-white/5">
                <ContentFields
                  value={item}
                  path={`${path}.${String(index)}`}
                  onChange={(next) => onChange(value.map((old, i) => (i === index ? next : old)))}
                />
              </div>
            </details>
          ),
        )}
        {value.every((item) => typeof item === 'string') && (
          <button
            type="button"
            className="flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-sky-400 px-3 py-2 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/30"
            onClick={() => onChange([...value, ''])}
          >
            <Plus size={14} />
            Add line
          </button>
        )}
      </div>
    );
  if (value !== null && typeof value === 'object')
    return (
      <div className="space-y-5">
        {Object.entries(value)
          .filter(
            ([key]) =>
              !identifiers.has(key) &&
              (!['secondaryAllowance', 'allowanceNote'].includes(key) ||
                Boolean(value.secondaryProductSlot)),
          )
          .map(([key, item]) => {
            const nested = item !== null && typeof item === 'object';
            return (
              <div key={key} className="space-y-1.5">
                {nested ? (
                  <h4 className={referenceLabel}>{labelFor(key)}</h4>
                ) : (
                  <label className={`block ${referenceLabel}`} htmlFor={`field-${path}.${key}`}>
                    {labelFor(key)}
                  </label>
                )}
                <ContentFields
                  value={item}
                  path={`${path}.${key}`}
                  onChange={(next) => onChange({ ...value, [key]: next })}
                />
              </div>
            );
          })}
      </div>
    );
  const field = path.split('.').at(-1) ?? '';
  const numeric =
    typeof value === 'number' || ['price', 'originalPrice', 'value', 'total'].includes(field);
  if (field === 'kind')
    return (
      <select
        id={`field-${path}`}
        aria-label="Payment type"
        className={referenceInput}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
      >
        {['blank', 'fixed', 'percent', 'balance'].map((kind) => (
          <option key={kind} value={kind} className="bg-white dark:bg-slate-900">
            {kind === 'blank'
              ? 'Choose payment type'
              : kind === 'fixed'
                ? 'Fixed amount'
                : kind === 'percent'
                  ? 'Percentage of total'
                  : 'Remaining balance'}
          </option>
        ))}
      </select>
    );
  const multiline =
    !numeric &&
    (path.startsWith('content.') ||
      /bullets|description|allowance|warranty|title|subtitle|Note/i.test(path) ||
      String(value ?? '').includes('\n'));
  const props = {
    id: `field-${path}`,
    'aria-label': /^\d+$/.test(field) ? `Line ${String(Number(field) + 1)}` : labelFor(field),
    className: `${referenceInput} ${multiline ? 'resize-y min-h-11' : ''}`,
    value: value === null ? '' : String(value),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(numeric && event.target.value === '' ? null : event.target.value),
  };
  return multiline ? (
    <textarea {...props} rows={Math.min(5, Math.max(2, String(value ?? '').split('\n').length))} />
  ) : (
    <input {...props} type="text" inputMode={numeric ? 'decimal' : undefined} />
  );
}
