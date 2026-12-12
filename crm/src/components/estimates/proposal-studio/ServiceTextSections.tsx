import type { ProposalService } from './document.types';
import { EditorField } from './EditorField';
import { scopeLines } from './editorValues';

const FIELDS = [
  ['materials', 'Materials / allowances'],
  ['inclusions', 'Project inclusions'],
  ['exclusions', 'Exclusions / conditions'],
] as const;
export function ServiceTextSections({
  service,
  update,
}: {
  service: ProposalService;
  update: (change: (value: ProposalService) => void) => void;
}) {
  return (
    <>
      {FIELDS.map(([field, label]) => (
        <EditorField
          key={field}
          label={label}
          value={service[field].map((item) => item.text).join('\n')}
          multiline
          maxLength={100000}
          onChange={(text) => {
            update((value) => {
              value[field] = scopeLines(text, value[field]);
              value.confirmed = false;
            });
          }}
        />
      ))}
    </>
  );
}
