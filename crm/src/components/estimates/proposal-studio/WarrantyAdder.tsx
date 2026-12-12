import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { EditDocument } from './studio.types';
import { EditorField } from './EditorField';
import { scopeLines } from './editorValues';

export function WarrantyAdder({ edit }: { edit: EditDocument }) {
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');
  const [terms, setTerms] = useState('');
  const validDuration = /^\d{1,4}$/.test(duration) && Number(duration) <= 1200;
  const ready = title.trim() && terms.trim() && validDuration;
  const add = () => {
    if (!ready) return;
    edit((draft) => {
      draft.warranties.push({
        id: crypto.randomUUID(),
        version: 1,
        title: title.trim(),
        durationMonths: Number(duration),
        terms: scopeLines(terms, []),
        approved: false,
      });
    });
    setTitle('');
    setDuration('');
    setTerms('');
  };
  return (
    <details className="ps-policy-editor">
      <summary>Add your warranty terms</summary>
      <p>
        Use the exact coverage offered for this project. Assign the policy to services after adding
        it.
      </p>
      <EditorField label="Warranty title" value={title} onChange={setTitle} />
      <EditorField
        label="Duration in months"
        value={duration}
        onChange={setDuration}
        hint="Enter the actual duration, up to 1,200 months."
      />
      <EditorField
        label="Coverage terms"
        value={terms}
        onChange={setTerms}
        multiline
        maxLength={100000}
        hint="One term per line. No coverage is added automatically."
      />
      <button type="button" className="ps-add" disabled={!ready} onClick={add}>
        <Plus size={14} /> Add policy for review
      </button>
    </details>
  );
}
