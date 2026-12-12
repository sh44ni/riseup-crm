import { useRef, useState } from 'react';
import type { CatalogEntry } from './catalog.types';
import type { StudioTransport } from './studio.types';
import { EditorSelect } from './EditorSelect';
import { EditorField } from './EditorField';
import { errorMessage } from './editorValues';
import { CatalogKnowledgeFields } from './CatalogKnowledgeFields';
import { knowledgeLines } from './catalogSnapshots';
import { useCatalogEntries } from './useCatalogEntries';

export function CatalogSavePanel({
  entry,
  transport,
}: {
  entry: CatalogEntry;
  transport: StudioTransport;
}) {
  const c = useCatalogSave(entry, transport);
  return (
    <details className="ps-policy">
      <summary>
        Save this {entry.kind === 'service' ? 'service' : 'policy'} to the company library
      </summary>
      <p className="ps-help">
        This saves the current wording as a new shared version. Existing proposals retain their
        exact earlier snapshots.
      </p>
      <EditorField
        label="Shared definition name"
        value={c.title ?? entry.definition.title}
        onChange={c.setTitle}
      />
      {entry.kind === 'service' && (
        <CatalogKnowledgeFields value={c.knowledge} change={c.setKnowledge} />
      )}
      <EditorSelect
        label="Company definition to update"
        value={c.existingId}
        onChange={(event) => {
          c.setExistingId(event.target.value);
          c.setApproved(false);
        }}
      >
        <option value="">Create a new company definition</option>
        {c.entries.map((item) => (
          <option key={item.definition.id} value={item.definition.id}>
            {item.definition.title} · Version {item.definition.version}
          </option>
        ))}
      </EditorSelect>
      <CatalogSaveControls entry={entry} model={c} />
    </details>
  );
}

function CatalogSaveControls({
  entry,
  model: c,
}: {
  entry: CatalogEntry;
  model: ReturnType<typeof useCatalogSave>;
}) {
  return (
    <>
      {entry.kind === 'service' && (
        <label className="ps-check">
          <input
            type="checkbox"
            checked={c.includePrice}
            onChange={(event) => {
              c.setIncludePrice(event.target.checked);
            }}
          />
          Include the base price before discounts as a company rate
        </label>
      )}
      <label className="ps-check">
        <input
          type="checkbox"
          checked={c.approved}
          onChange={(event) => {
            c.setApproved(event.target.checked);
          }}
        />
        I reviewed this exact shared wording and approve this version
      </label>
      <button
        type="button"
        className="ps-add"
        disabled={c.busy}
        onClick={() => {
          void c.save();
        }}
      >
        {c.busy ? 'Saving company version…' : 'Save company version'}
      </button>
      {c.message && <p role="status">{c.message}</p>}
    </>
  );
}

function useCatalogSave(entry: CatalogEntry, transport: StudioTransport) {
  const library = useCatalogEntries(entry.kind, transport, true);
  const [existingId, setExistingId] = useState('');
  const [approved, setApproved] = useState(false);
  const [includePrice, setIncludePrice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [title, setTitle] = useState<string | null>(null);
  const [knowledge, setKnowledge] = useState({
    aliases: entry.kind === 'service' ? entry.definition.aliases.join('\n') : '',
    required: entry.kind === 'service' ? entry.definition.requiredInputs.join('\n') : '',
    images: entry.kind === 'service' ? entry.definition.compatibleAssetTypes.join('\n') : '',
  });
  const newId = useRef('company-' + crypto.randomUUID());
  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      const current = library.entries.find((item) => item.definition.id === existingId);
      const version = current?.definition.version ?? 0;
      const value = structuredClone(entry);
      value.definition.id = existingId || newId.current;
      value.definition.version = version + 1;
      value.definition.title = title ?? entry.definition.title;
      value.approved = approved;
      if (value.kind === 'service') {
        value.definition.aliases = knowledgeLines(knowledge.aliases);
        value.definition.requiredInputs = knowledgeLines(knowledge.required);
        value.definition.compatibleAssetTypes = knowledgeLines(knowledge.images);
        if (!includePrice) value.definition.defaultPriceCents = null;
      }
      const saved = await transport.appendCatalog(value, version);
      await library.refresh();
      setExistingId(saved.definition.id);
      setMessage(
        `Saved version ${String(saved.definition.version)}${approved ? ' for proposal authors.' : ' as an unapproved company draft.'}`,
      );
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return {
    ...library,
    existingId,
    setExistingId,
    approved,
    setApproved,
    includePrice,
    setIncludePrice,
    busy,
    message,
    title,
    setTitle,
    knowledge,
    setKnowledge,
    save,
  };
}
