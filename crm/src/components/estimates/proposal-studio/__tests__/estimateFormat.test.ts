import { describe, expect, it } from 'vitest';
import { estimateFormat } from '../estimateFormat';

describe('saved estimate format routing', () => {
  it('opens canonical pointers through the Studio adapter', () => {
    expect(
      estimateFormat({
        template_key: 'proposal_studio',
        proposal_data: { documentType: 'composed-proposal', documentId: 'synthetic-document' },
      }),
    ).toBe('studio');
  });
  it.each([
    'two_options_estimate',
    'multi_option_proposal',
    'standard_roofing_estimate',
    'concrete_tile_leak_repair',
    'gutters_fascia_maintenance',
    'solar_tile_repair_maintenance',
    'roof_conversion_exterior',
  ])('preserves legacy %s routing', (template_key) => {
    expect(estimateFormat({ template_key })).toBe('legacy');
  });
  it('retains uploaded PDFs', () => {
    expect(estimateFormat({ template_key: 'uploaded' })).toBe('uploaded');
  });
  it.each([
    { template_key: 'unknown_format' },
    { template_key: 'multi_option_proposal', proposal_data: { documentType: 'future-format' } },
    {
      template_key: 'multi_option_proposal',
      proposal_data: { documentType: 'composed-proposal', documentId: 'synthetic-document' },
    },
    { template_key: 'proposal_studio', proposal_data: {} },
  ])('rejects unsupported or inconsistent discriminators', (record) => {
    expect(() => estimateFormat(record)).toThrow();
  });
});
