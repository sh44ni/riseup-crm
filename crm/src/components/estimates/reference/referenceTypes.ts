import type { PhotoAsset, EstimateTemplateDef } from '@/types/estimateContractTypes';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export interface ReferencePhoto extends PhotoAsset {
  fit?: 'cover' | 'contain';
  linkedTo?: string | null;
  annotations?: PhotoAnnotation[];
}
export interface AnnotationPoint {
  x: number;
  y: number;
}
export interface PhotoAnnotation {
  id: string;
  kind: 'polygon' | 'polyline' | 'label';
  color: 'blue' | 'red' | 'yellow';
  points: AnnotationPoint[];
  stroke: number;
  text: string;
}
export interface ReferenceProposal {
  schemaVersion: 1;
  templateVersion: 1;
  templateId: string;
  proposalDate: string;
  client: {
    name: string;
    property: string;
    city: string;
    phone: string;
    email: string;
    leadId: string;
    clientId: string;
  };
  company: Record<string, string>;
  content: Record<string, string>;
  services: JsonValue[];
  stages: JsonValue[];
  payments: JsonValue[];
  photos: Record<string, ReferencePhoto | null>;
  captions: Record<string, string>;
  branding: Record<string, string>;
  pricingMode: 'alternative' | 'components';
  selectedServiceIds: string[];
  total: string | number | null;
  wizardStep: number;
}
export interface ReferenceSlot {
  id: string;
  label: string;
  page: number;
  aspectRatio?: number;
  clipPath?: string;
  fit?: 'cover' | 'contain';
}
export interface ReferenceDefaults {
  template: EstimateTemplateDef;
  proposalData: ReferenceProposal;
  photoSlots: ReferenceSlot[];
}
export interface ReferenceRecord {
  id: number;
  version: number;
  template_key: string;
  proposal_data: ReferenceProposal;
  status: string;
}
export interface StudioPrefill {
  clientName?: string;
  leadId?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  clientId?: string;
}
