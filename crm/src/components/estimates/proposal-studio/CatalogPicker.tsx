import { useState } from 'react';
import type { CatalogEntry, CatalogKind } from './catalog.types';
import type { ManualCommand, StudioTransport } from './studio.types';
import { EditorSelect } from './EditorSelect';
import { formatMoney } from './editorValues';
import { useCatalogEntries } from './useCatalogEntries';

export function CatalogPicker({
  kind,
  transport,
  command,
}: {
  kind: CatalogKind;
  transport: StudioTransport;
  command: (value: ManualCommand) => Promise<void>;
}) {
  const c = useCatalogPicker(kind, transport, command);
  return (
    <details className="ps-policy">
      <summary>
        Company{' '}
        {kind === 'service'
          ? 'services'
          : kind === 'warranty'
            ? 'warranty policies'
            : 'payment policies'}
      </summary>
      <EditorSelect
        label={`Approved ${kind}`}
        value={c.selected}
        onChange={(event) => {
          c.setSelected(event.target.value);
          c.setUsePrice(false);
        }}
      >
        <option value="">Choose reviewed company wording</option>
        {c.entries.map((item) => (
          <option key={item.definition.id} value={item.definition.id}>
            {item.definition.title} · Version {item.definition.version}
          </option>
        ))}
      </EditorSelect>
      {c.entry && <CatalogSummary entry={c.entry} />}
      {c.entry?.kind === 'service' && c.entry.definition.defaultPriceCents !== null && (
        <label className="ps-check">
          <input
            type="checkbox"
            checked={c.usePrice}
            onChange={(event) => {
              c.setUsePrice(event.target.checked);
            }}
          />
          Use the approved rate: {formatMoney(c.entry.definition.defaultPriceCents)}
        </label>
      )}
      <button
        type="button"
        className="ps-add"
        disabled={!c.entry}
        onClick={() => {
          void c.add();
        }}
      >
        Use this {kind === 'service' ? 'service' : 'policy'}
      </button>
      <button
        type="button"
        className="ps-text-button"
        onClick={() => {
          void c.refresh();
        }}
      >
        Refresh company library
      </button>
      {c.entries.length === 0 && (
        <p className="ps-help">
          No approved definitions are available. You can enter the project details manually.
        </p>
      )}
      {c.error && <p role="alert">{c.error}</p>}
    </details>
  );
}

function useCatalogPicker(
  kind: CatalogKind,
  transport: StudioTransport,
  command: (value: ManualCommand) => Promise<void>,
) {
  const library = useCatalogEntries(kind, transport);
  const [selected, setSelected] = useState('');
  const [usePrice, setUsePrice] = useState(false);
  const entry = library.entries.find((item) => item.definition.id === selected);
  const add = async () => {
    if (!entry) return;
    const reference = { id: entry.definition.id, version: entry.definition.version };
    await command(
      kind === 'service'
        ? {
            action: 'catalog_service',
            reference,
            serviceId: crypto.randomUUID(),
            useCatalogPricing: usePrice,
          }
        : { action: kind === 'warranty' ? 'catalog_warranty' : 'catalog_payment', reference },
    );
  };
  return { ...library, selected, setSelected, usePrice, setUsePrice, entry, add };
}

function CatalogSummary({ entry }: { entry: CatalogEntry }) {
  if (entry.kind === 'service')
    return (
      <div className="ps-help">
        <p>{entry.definition.scopeTemplate.map((item) => item.text).join(' ')}</p>
        {entry.definition.requiredInputs.length > 0 && (
          <p>Needs: {entry.definition.requiredInputs.join(', ')}</p>
        )}
        <p>
          {entry.definition.defaultPriceCents === null
            ? 'Enter the project price after adding.'
            : `Approved ${entry.definition.pricingModel === 'per_unit' ? `rate per ${entry.definition.unit}` : 'price'}: ${formatMoney(entry.definition.defaultPriceCents)}`}
        </p>
      </div>
    );
  if (entry.kind === 'warranty')
    return (
      <div className="ps-help">
        <p>
          {entry.definition.durationMonths === null
            ? 'Duration follows the exact terms below.'
            : `${String(entry.definition.durationMonths)} months`}
        </p>
        {entry.definition.terms.map((item) => (
          <p key={item.id}>{item.text}</p>
        ))}
      </div>
    );
  return (
    <div className="ps-help">
      {entry.definition.schedule.milestones.map((item) => (
        <p key={item.id}>
          {item.title}:{' '}
          {item.kind === 'balance'
            ? 'Remaining balance'
            : item.kind === 'fixed'
              ? formatMoney(item.amountCents)
              : `${String((item.basisPoints ?? 0) / 100)}%`}{' '}
          · {item.trigger}
        </p>
      ))}
    </div>
  );
}
