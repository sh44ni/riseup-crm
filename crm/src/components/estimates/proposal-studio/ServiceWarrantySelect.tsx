import type { ProposalService, WarrantySnapshot } from './document.types';

export function ServiceWarrantySelect({
  service,
  policies,
  update,
}: {
  service: ProposalService;
  policies: WarrantySnapshot[];
  update: (change: (value: ProposalService) => void) => void;
}) {
  return (
    <fieldset className="ps-policy-select">
      <legend>Service warranty</legend>
      {policies.length === 0 && <p>Add your coverage in Terms, or confirm no warranty below.</p>}
      {policies.map((policy) => (
        <label className="ps-check" key={policy.id}>
          <input
            type="checkbox"
            checked={service.warrantyIds.includes(policy.id)}
            onChange={(event) => {
              const checked = event.target.checked;
              update((value) => {
                value.warrantyIds = checked
                  ? [...value.warrantyIds, policy.id]
                  : value.warrantyIds.filter((id) => id !== policy.id);
                value.noWarrantyConfirmed = false;
                value.confirmed = false;
              });
            }}
          />
          {policy.title}
          {!policy.approved && ' · Needs review'}
        </label>
      ))}
    </fieldset>
  );
}
