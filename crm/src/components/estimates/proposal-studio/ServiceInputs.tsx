import type { ProposalService } from './document.types';
import { EditorField } from './EditorField';

export function ServiceInputs({
  service,
  update,
}: {
  service: ProposalService;
  update: (change: (value: ProposalService) => void) => void;
}) {
  return (
    <>
      {service.requiredInputs.map((name) => (
        <EditorField
          key={name}
          label={name}
          value={service.inputs[name] || ''}
          hint="Internal intake value. Put details the customer needs in Work steps or Materials."
          onChange={(text) => {
            update((value) => {
              value.inputs[name] = text;
              value.confirmed = false;
            });
          }}
        />
      ))}
    </>
  );
}
