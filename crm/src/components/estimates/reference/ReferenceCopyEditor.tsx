import { useState } from 'react';
import { Search } from 'lucide-react';
import { ContentFields } from './ContentFields';
import { referenceInput } from './referenceFormStyles';

export function ReferenceCopyEditor({
  value,
  onChange,
}: {
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  const [query, setQuery] = useState('');
  const fields = Object.fromEntries(
    Object.entries(value).filter(([key, text]) =>
      `${key.replace(/([A-Z])/g, ' $1')} ${text}`.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  return (
    <div className="space-y-5">
      <label className="relative block">
        <Search size={16} className="absolute left-3 top-3 text-slate-400" />
        <input
          type="search"
          aria-label="Find page wording"
          className={`${referenceInput} pl-10`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a heading, label or phrase"
        />
      </label>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Use | to separate items in a printed list.
      </p>
      {Object.keys(fields).length ? (
        <ContentFields
          value={fields}
          path="content"
          onChange={(next) => onChange({ ...value, ...(next as Record<string, string>) })}
        />
      ) : (
        <p className="text-sm text-slate-500">No wording matches your search.</p>
      )}
    </div>
  );
}
