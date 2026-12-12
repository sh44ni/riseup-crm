import { EditorField } from './EditorField';

export interface KnowledgeFields {
  aliases: string;
  required: string;
  images: string;
}
export function CatalogKnowledgeFields({
  value,
  change,
}: {
  value: KnowledgeFields;
  change: (value: KnowledgeFields) => void;
}) {
  return (
    <>
      <EditorField
        label="Common service names"
        multiline
        value={value.aliases}
        hint="One company-approved name per line."
        onChange={(aliases) => {
          change({ ...value, aliases });
        }}
      />
      <EditorField
        label="Required project inputs"
        multiline
        value={value.required}
        hint="One input per line. Future proposals must provide each value before sharing."
        onChange={(required) => {
          change({ ...value, required });
        }}
      />
      <EditorField
        label="Compatible image types"
        multiline
        value={value.images}
        hint="Use the image categories that suit this service, one per line."
        onChange={(images) => {
          change({ ...value, images });
        }}
      />
    </>
  );
}
