import { describe, it, expect } from 'vitest';
import { resolveDisplayValue } from '../dealValue';

describe('resolveDisplayValue', () => {
  it('resolves direct estimatedValue in pre-estimate stages without roofSqf', () => {
    const res = resolveDisplayValue({
      estimatedValue: 12500,
      roofSqf: null,
      stageId: 'cold_lead',
    });
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(12500);
    expect(res?.source).toBe('sqft_estimate');
    expect(res?.label).toBe('Deal Value');
  });

  it('resolves direct estimatedValue in post-estimate stages when no formal estimate is sent', () => {
    const res = resolveDisplayValue({
      estimatedValue: 18400,
      roofSqf: null,
      stageId: 'estimate_sent',
      proposalSentAt: null,
    });
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(18400);
    expect(res?.source).toBe('sqft_estimate');
    expect(res?.label).toBe('Deal Value');
  });

  it('prioritizes formal CRM estimate over estimatedValue when proposalSentAt is set', () => {
    const res = resolveDisplayValue({
      estimatedValue: 12500,
      estimateTotal: 19850,
      stageId: 'estimate_sent',
      proposalSentAt: '2026-10-15T12:00:00Z',
      isUploadedEstimate: false,
    });
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(19850);
    expect(res?.source).toBe('estimate_sent');
    expect(res?.label).toBe('Estimate Amount');
  });

  it('prioritizes signed contractValue over all other values', () => {
    const res = resolveDisplayValue({
      contractValue: 22000,
      estimateTotal: 19850,
      estimatedValue: 12500,
      stageId: 'contract_signed',
      isContractSigned: true,
    });
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(22000);
    expect(res?.source).toBe('contract');
    expect(res?.label).toBe('Contract Value');
  });

  it('falls back to roofSqf calculation only when estimatedValue is not set', () => {
    const res = resolveDisplayValue({
      estimatedValue: null,
      roofSqf: 2000,
      stageId: 'cold_lead',
    });
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(13000);
    expect(res?.source).toBe('sqft_estimate');
  });

  it('returns unavailable when no value is available', () => {
    const res = resolveDisplayValue({
      estimatedValue: null,
      roofSqf: null,
      estimateTotal: null,
      contractValue: null,
      stageId: 'cold_lead',
    });
    expect(res?.source).toBe('unavailable');
    expect(res?.amount).toBeUndefined();
  });

  it('resolves updated deal value in active_jobs stage even when a prior estimateTotal exists', () => {
    const res = resolveDisplayValue({
      estimatedValue: 26870,
      estimateTotal: 16025,
      contractValue: null,
      proposalSentAt: '2026-10-15T12:00:00Z',
      stageId: 'active_jobs',
    });
    expect(res.amount).toBe(26870);
    expect(res.source).toBe('contract');
  });
});
