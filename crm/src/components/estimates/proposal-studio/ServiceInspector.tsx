import { newService } from './serviceDefaults';
import { ServiceInputs } from './ServiceInputs';
import { EditorSelect } from './EditorSelect';
import { LockKeyhole, Plus, UnlockKeyhole } from 'lucide-react';
import type { ProposalDocument, ProposalService } from './document.types';
import type { EditDocument } from './studio.types';
import { EditorField, MoneyField } from './EditorField';
import { scopeLines } from './editorValues';
import { DiscountEditor } from './DiscountEditor';
import { ServiceTextSections } from './ServiceTextSections';
import { ServiceWarrantySelect } from './ServiceWarrantySelect';

export function ServiceList({
  document,
  onSelect,
  edit,
}: {
  document: ProposalDocument;
  onSelect: (id: string) => void;
  edit: EditDocument;
}) {
  return (
    <div className="ps-service-list">
      <h3>Included work & options</h3>
      <p>Each service has its own scope, price, and coverage.</p>
      {document.services.map((service, index) => (
        <button
          type="button"
          key={service.id}
          onClick={() => {
            onSelect(service.id);
          }}
        >
          <span>{String(index + 1).padStart(2, '0')}</span>
          <strong>{service.title || 'Untitled service'}</strong>
          {service.locked && <LockKeyhole size={14} />}
        </button>
      ))}
      <button
        type="button"
        className="ps-add"
        onClick={() => {
          const service = newService();
          edit((draft) => {
            draft.services.push(service);
          });
          onSelect(service.id);
        }}
      >
        <Plus size={15} /> Add a service
      </button>
    </div>
  );
}
interface ServiceInspectorProps {
  service: ProposalService;
  edit: EditDocument;
  policies: import('./document.types').WarrantySnapshot[];
}
export function ServiceInspector({ service, edit, policies }: ServiceInspectorProps) {
  const update = (change: (value: ProposalService) => void) => {
    edit((draft) => {
      const value = draft.services.find((item) => item.id === service.id);
      if (value) change(value);
    });
  };
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">SCOPE & INVESTMENT</span>
        <h3>{service.title || 'Service'}</h3>
      </div>
      <button
        type="button"
        className={`ps-lock ${service.locked ? 'is-locked' : ''}`}
        onClick={() => {
          update((value) => {
            value.locked = !value.locked;
          });
        }}
      >
        {service.locked ? <LockKeyhole size={15} /> : <UnlockKeyhole size={15} />}
        {service.locked ? 'Protected from assistant edits' : 'Lock from assistant edits'}
      </button>
      <EditorField
        label="Service name"
        value={service.title}
        onChange={(title) => {
          update((value) => {
            value.title = title;
            value.confirmed = false;
          });
        }}
      />
      <EditorField
        label="Work steps"
        value={service.scope.map((item) => item.text).join('\n')}
        multiline
        maxLength={200000}
        hint="One step per line. No sample scope is added."
        onChange={(text) => {
          update((value) => {
            value.scope = scopeLines(text, value.scope);
            value.confirmed = false;
          });
        }}
      />
      <ServicePricing service={service} update={update} />
      <ServiceInputs service={service} update={update} />
      <ServiceTextSections service={service} update={update} />
      <DiscountEditor
        discount={service.discount}
        onChange={(discount) => {
          update((value) => {
            value.discount = discount;
            value.confirmed = false;
          });
        }}
      />
      <ServiceWarrantySelect service={service} policies={policies} update={update} />
      <ServiceConfirmation service={service} update={update} />
    </div>
  );
}

function ServicePricing({
  service,
  update,
}: {
  service: ProposalService;
  update: (change: (value: ProposalService) => void) => void;
}) {
  return (
    <>
      {' '}
      <EditorSelect
        label="Pricing method"
        value={service.pricingModel}
        onChange={(event) => {
          const perUnit = event.target.value === 'per_unit';
          update((value) => {
            value.pricingModel = perUnit ? 'per_unit' : 'fixed';
            value.unitPriceCents = null;
            value.fixedPriceCents = null;
            value.confirmed = false;
          });
        }}
      >
        <option value="fixed">Fixed amount</option>
        <option value="per_unit">Per unit</option>
      </EditorSelect>
      <MoneyField
        label={service.pricingModel === 'fixed' ? 'Service price' : 'Price per unit'}
        cents={service.pricingModel === 'fixed' ? service.fixedPriceCents : service.unitPriceCents}
        onChange={(cents) => {
          update((value) => {
            if (value.pricingModel === 'fixed') value.fixedPriceCents = cents;
            else value.unitPriceCents = cents;
            value.confirmed = false;
          });
        }}
      />
      {service.pricingModel === 'per_unit' && (
        <div className="ps-field-pair">
          <EditorField
            label="Quantity"
            value={service.quantity === null ? '' : String(service.quantity)}
            onChange={(quantity) => {
              if (quantity === '' || /^\d{0,7}(\.\d{0,4})?$/.test(quantity))
                update((value) => {
                  value.quantity = quantity || null;
                  value.confirmed = false;
                });
            }}
          />
          <EditorField
            label="Unit"
            value={service.unit}
            onChange={(unit) => {
              update((value) => {
                value.unit = unit;
              });
            }}
          />
        </div>
      )}
    </>
  );
}

function ServiceConfirmation({
  service,
  update,
}: {
  service: ProposalService;
  update: (change: (value: ProposalService) => void) => void;
}) {
  return (
    <>
      {' '}
      <label className="ps-check">
        <input
          type="checkbox"
          checked={service.noWarrantyConfirmed}
          disabled={service.warrantyIds.length > 0}
          onChange={(event) => {
            const checked = event.target.checked;
            update((value) => {
              value.noWarrantyConfirmed = checked;
              value.confirmed = false;
            });
          }}
        />
        No warranty included for this service
      </label>
      <label className="ps-check ps-confirm">
        <input
          type="checkbox"
          checked={service.confirmed}
          onChange={(event) => {
            const checked = event.target.checked;
            update((value) => {
              value.confirmed = checked;
            });
          }}
        />
        I reviewed this scope and price
      </label>
    </>
  );
}
