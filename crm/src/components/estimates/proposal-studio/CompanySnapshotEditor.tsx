import type { CompanySnapshot } from './document.types';
import type { EditDocument } from './studio.types';
import { EditorField } from './EditorField';

const FIELDS = [
  ['name', 'Company name'],
  ['address', 'Company address'],
  ['phone', 'Company phone'],
  ['email', 'Company email'],
] as const;
export function CompanySnapshotEditor({
  company,
  edit,
}: {
  company: CompanySnapshot;
  edit: EditDocument;
}) {
  return (
    <details className="ps-policy-editor">
      <summary>Edit company details for this proposal</summary>
      {FIELDS.map(([field, label]) => (
        <EditorField
          key={field}
          label={label}
          value={company[field]}
          onChange={(text) => {
            edit((draft) => {
              draft.company[field] = text;
              draft.company.approved = false;
            });
          }}
        />
      ))}
      <EditorField
        label="License numbers"
        multiline
        maxLength={6000}
        value={company.licenseNumbers.join('\n')}
        hint="One verified license per line."
        onChange={(text) => {
          edit((draft) => {
            draft.company.licenseNumbers = lines(text);
            draft.company.approved = false;
          });
        }}
      />
      <EditorField
        label="Credentials"
        multiline
        maxLength={9000}
        value={company.credentials.join('\n')}
        hint="Only include claims you can verify. One per line."
        onChange={(text) => {
          edit((draft) => {
            draft.company.credentials = lines(text);
            draft.company.approved = false;
          });
        }}
      />
    </details>
  );
}
function lines(text: string): string[] {
  return text
    .split('\n')
    .map((value) => value.trim())
    .filter(Boolean);
}
