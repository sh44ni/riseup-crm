import { EditorSelect } from './EditorSelect';
import { Plus } from 'lucide-react';
import type { ProposalDocument, ProposalOffer } from './document.types';
import type { EditDocument, ManualCommand } from './studio.types';
import { DiscountEditor } from './DiscountEditor';
import { OptionalServices } from './OptionalServices';
import { PercentField } from './PercentField';
import { EditorField, MoneyField } from './EditorField';

export function OfferInspector({
  document,
  edit,
  command,
}: {
  document: ProposalDocument;
  edit: EditDocument;
  command: (value: ManualCommand) => Promise<void>;
}) {
  const update = (id: string, change: (offer: ProposalOffer) => void) => {
    edit((draft) => {
      const offer = draft.offers.find((item) => item.id === id);
      if (offer) change(offer);
    });
  };
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">PROJECT OPTIONS</span>
        <h3>Offers & pricing</h3>
        <p>Offers are alternatives. Only the selected offer contributes to the agreed total.</p>
      </div>
      {document.offers.map((offer) => (
        <OfferCard
          key={offer.id}
          document={document}
          offer={offer}
          edit={edit}
          update={update}
          command={command}
        />
      ))}
      <AddOfferButton document={document} edit={edit} />
    </div>
  );
}

function OfferServices({
  document,
  offer,
  update,
}: {
  document: ProposalDocument;
  offer: ProposalOffer;
  update: (id: string, change: (offer: ProposalOffer) => void) => void;
}) {
  return (
    <>
      {' '}
      <fieldset>
        <legend>Included services</legend>
        {document.services.map((service) => (
          <label className="ps-check" key={service.id}>
            <input
              type="checkbox"
              checked={offer.serviceIds.includes(service.id)}
              disabled={offer.serviceIds.length === 1 && offer.serviceIds.includes(service.id)}
              onChange={(event) => {
                const checked = event.target.checked;
                update(offer.id, (value) => {
                  value.serviceIds = checked
                    ? [...value.serviceIds, service.id]
                    : value.serviceIds.filter((id) => id !== service.id);
                  value.optionalServiceIds = value.optionalServiceIds.filter(
                    (id) => id !== service.id,
                  );
                  if (value.pricingBasis === 'package') value.packagePriceCents = null;
                });
              }}
            />
            {service.title}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function AddOfferButton({ document, edit }: { document: ProposalDocument; edit: EditDocument }) {
  return (
    <>
      {' '}
      <button
        type="button"
        className="ps-add"
        disabled={document.services.length === 0}
        onClick={() => {
          edit((draft) => {
            draft.offers.push({
              id: crypto.randomUUID(),
              title: `Option ${String(draft.offers.length + 1)}`,
              serviceIds: draft.services.map((service) => service.id),
              optionalServiceIds: [],
              pricingBasis: 'sum_services',
              packagePriceCents: null,
              discount: null,
              taxBasisPoints: 0,
            });
          });
        }}
      >
        <Plus size={15} /> Add an alternative offer
      </button>
    </>
  );
}

function OfferPricing({
  offer,
  update,
}: {
  offer: ProposalOffer;
  update: (id: string, change: (offer: ProposalOffer) => void) => void;
}) {
  return (
    <>
      {' '}
      <EditorSelect
        label="Offer pricing"
        value={offer.pricingBasis}
        onChange={(event) => {
          const packagePrice = event.target.value === 'package';
          update(offer.id, (value) => {
            value.pricingBasis = packagePrice ? 'package' : 'sum_services';
            value.packagePriceCents = null;
          });
        }}
      >
        <option value="sum_services">Sum of included services</option>
        <option value="package">Explicit package price</option>
      </EditorSelect>
      {offer.pricingBasis === 'package' && (
        <MoneyField
          label="Package amount"
          cents={offer.packagePriceCents}
          onChange={(amount) => {
            update(offer.id, (value) => {
              value.packagePriceCents = amount;
            });
          }}
        />
      )}
    </>
  );
}

function OfferCard({
  document,
  offer,
  edit,
  update,
  command,
}: {
  document: ProposalDocument;
  offer: ProposalOffer;
  edit: EditDocument;
  update: (id: string, change: (offer: ProposalOffer) => void) => void;
  command: (value: ManualCommand) => Promise<void>;
}) {
  return (
    <section className="ps-offer">
      <button
        type="button"
        className="ps-remove"
        onClick={() => {
          void command({
            action: 'remove_offer',
            offerId: offer.id,
            removeExclusiveServices: false,
          });
        }}
      >
        Remove this offer
      </button>
      <EditorField
        label="Offer name"
        value={offer.title}
        onChange={(title) => {
          update(offer.id, (value) => {
            value.title = title;
          });
        }}
      />
      <label className="ps-check">
        <input
          type="radio"
          name="ps-offer"
          checked={document.selection.offerId === offer.id}
          onChange={() => {
            edit((draft) => {
              draft.selection = { offerId: offer.id, addonServiceIds: [] };
            });
          }}
        />
        Use this offer for the agreed total
      </label>
      <OfferServices document={document} offer={offer} update={update} />
      <OptionalServices document={document} offer={offer} edit={edit} />
      <PercentField
        label="Sales tax percentage"
        basisPoints={offer.taxBasisPoints}
        onChange={(tax) => {
          update(offer.id, (value) => {
            value.taxBasisPoints = tax;
          });
        }}
      />
      <DiscountEditor
        discount={offer.discount}
        onChange={(discount) => {
          update(offer.id, (value) => {
            value.discount = discount;
          });
        }}
      />
      <OfferPricing offer={offer} update={update} />
    </section>
  );
}
