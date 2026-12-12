import type {
  ScopeItem,
  VersionReference,
  WarrantySnapshot,
  PaymentSchedule,
} from './document.types';

export interface ServiceDefinition extends VersionReference {
  title: string;
  aliases: string[];
  scopeTemplate: ScopeItem[];
  pricingModel: 'fixed' | 'per_unit';
  defaultPriceCents: number | null;
  unit: string;
  requiredInputs: string[];
  materials: ScopeItem[];
  warranties: VersionReference[];
  compatibleAssetTypes: string[];
  inclusions: ScopeItem[];
  exclusions: ScopeItem[];
}
export type CatalogKind = 'service' | 'warranty' | 'payment';
export type CatalogEntry =
  | { kind: 'service'; approved: boolean; definition: ServiceDefinition }
  | { kind: 'warranty'; approved: boolean; definition: WarrantySnapshot }
  | {
      kind: 'payment';
      approved: boolean;
      definition: VersionReference & { title: string; schedule: PaymentSchedule };
    };
