const REFERENCE_KEYS = new Set([
  'concrete_tile_leak_repair',
  'gutters_fascia_maintenance',
  'solar_tile_repair_maintenance',
  'roof_conversion_exterior',
]);
const LEGACY_KEYS = new Set([
  'two_options_estimate',
  'multi_option_proposal',
  'standard_roofing_estimate',
]);

export interface EstimateFormatRecord {
  template_key?: string | null;
  proposal_data?: unknown;
  pdf_url?: string | null;
}

export function estimateFormat(record: EstimateFormatRecord): 'studio' | 'legacy' | 'uploaded' {
  const data: unknown =
    typeof record.proposal_data === 'string'
      ? JSON.parse(record.proposal_data)
      : record.proposal_data;
  const value = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const key = record.template_key ?? 'multi_option_proposal';
  if (key === 'proposal_studio' || value.documentType === 'composed-proposal') {
    validateCanonicalPointer(key, value);
    return 'studio';
  }
  if (value.documentType) throw new Error('This proposal format is not supported by this version.');
  if (key === 'uploaded') return 'uploaded';
  if (LEGACY_KEYS.has(key) || REFERENCE_KEYS.has(key)) return 'legacy';
  throw new Error('This estimate format is not supported by this version.');
}

function validateCanonicalPointer(key: string, value: Record<string, unknown>) {
  if (
    key !== 'proposal_studio' ||
    value.documentType !== 'composed-proposal' ||
    typeof value.documentId !== 'string'
  )
    throw new Error('This proposal has an inconsistent document format.');
}
