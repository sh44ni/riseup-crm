import { useState } from 'react';
import { Layers3 } from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type { ManualCommand } from './studio.types';
import { EditorField } from './EditorField';

export function ServiceGrouping({
  document,
  command,
}: {
  document: ProposalDocument;
  command: (value: ManualCommand) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  return (
    <details className="ps-policy-editor ps-grouping">
      <summary>Group services on a page</summary>
      <p>Choose two to four services. Long scope can continue on extra pages.</p>
      {document.services.map((service) => (
        <label className="ps-check" key={service.id}>
          <input
            type="checkbox"
            checked={selected.includes(service.id)}
            disabled={service.locked || (selected.length >= 4 && !selected.includes(service.id))}
            onChange={(event) => {
              const checked = event.target.checked;
              setSelected((ids) =>
                checked ? [...ids, service.id] : ids.filter((id) => id !== service.id),
              );
            }}
          />
          {service.title}
        </label>
      ))}
      <EditorField label="Group page heading" value={title} onChange={setTitle} />
      <button
        type="button"
        className="ps-text-button"
        disabled={selected.length < 2}
        onClick={() => {
          void command({ action: 'group_services', serviceIds: selected, title });
        }}
      >
        <Layers3 size={14} />
        Group selected services
      </button>
    </details>
  );
}
