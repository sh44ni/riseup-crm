import type { ProposalService } from './document.types';

export function newService(): ProposalService {
  return {
    id: crypto.randomUUID(),
    title: 'New service',
    catalog: null,
    requiredInputs: [],
    inputs: {},
    scope: [],
    pricingModel: 'fixed',
    quantity: null,
    unit: '',
    unitPriceCents: null,
    fixedPriceCents: null,
    discount: null,
    warrantyIds: [],
    noWarrantyConfirmed: false,
    materials: [],
    inclusions: [],
    exclusions: [],
    confirmed: false,
    locked: false,
  };
}
