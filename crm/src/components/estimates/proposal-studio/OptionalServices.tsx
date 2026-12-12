import type { ProposalDocument, ProposalOffer } from './document.types';
import type { EditDocument } from './studio.types';

export function OptionalServices({
  document,
  offer,
  edit,
}: {
  document: ProposalDocument;
  offer: ProposalOffer;
  edit: EditDocument;
}) {
  const available = document.services.filter((service) => !offer.serviceIds.includes(service.id));
  if (!available.length) return null;
  return (
    <fieldset className="ps-policy-select">
      <legend>Optional upgrades for this offer</legend>
      {available.map((service) => (
        <div key={service.id}>
          <label className="ps-check">
            <input
              type="checkbox"
              checked={offer.optionalServiceIds.includes(service.id)}
              onChange={(event) => {
                const checked = event.target.checked;
                edit((draft) => {
                  const value = draft.offers.find((item) => item.id === offer.id);
                  if (value)
                    value.optionalServiceIds = checked
                      ? [...value.optionalServiceIds, service.id]
                      : value.optionalServiceIds.filter((id) => id !== service.id);
                });
              }}
            />
            Offer {service.title} as an optional upgrade
          </label>
          {offer.optionalServiceIds.includes(service.id) &&
            document.selection.offerId === offer.id && (
              <label className="ps-check">
                <input
                  type="checkbox"
                  checked={document.selection.addonServiceIds.includes(service.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    edit((draft) => {
                      draft.selection.addonServiceIds = checked
                        ? [...draft.selection.addonServiceIds, service.id]
                        : draft.selection.addonServiceIds.filter((id) => id !== service.id);
                    });
                  }}
                />
                Include this upgrade in the agreed total
              </label>
            )}
        </div>
      ))}
    </fieldset>
  );
}
