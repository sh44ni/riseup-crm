import type { ProposalService, WarrantySnapshot, PaymentSchedule } from './document.types';
import type { CatalogEntry } from './catalog.types';

export function catalogService(service: ProposalService): CatalogEntry {
  return {
    kind: 'service',
    approved: false,
    definition: {
      id: service.catalog?.id ?? service.id,
      version: 1,
      title: service.title,
      aliases: [],
      scopeTemplate: service.scope,
      pricingModel: service.pricingModel,
      defaultPriceCents:
        service.pricingModel === 'fixed' ? service.fixedPriceCents : service.unitPriceCents,
      unit: service.unit,
      requiredInputs: service.requiredInputs,
      materials: service.materials,
      warranties: [],
      compatibleAssetTypes: [],
      inclusions: service.inclusions,
      exclusions: service.exclusions,
    },
  };
}
export function catalogWarranty(policy: WarrantySnapshot): CatalogEntry {
  return { kind: 'warranty', approved: false, definition: structuredClone(policy) };
}
export function catalogPayment(schedule: PaymentSchedule): CatalogEntry {
  return {
    kind: 'payment',
    approved: false,
    definition: {
      id: schedule.policy?.id ?? 'payment-policy',
      version: 1,
      title: 'Project payment policy',
      schedule: structuredClone(schedule),
    },
  };
}

export function knowledgeLines(value: string): string[] {
  return [
    ...new Set(
      value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}
