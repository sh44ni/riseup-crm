import { describe, it, expect } from 'vitest';
import { getLeadSourceBadgeInfo, getSourceBadges } from '../leadHelpers';
import { Lead } from '@/types/leadTypes';

describe('getSourceBadges', () => {
  it('handles website source type', () => {
    const lead = { source: 'website', leadSourceDetail: 'Google Ads' } as Lead;
    const result = getSourceBadges(lead);
    expect(result.type).toBe('website');
    expect(result.mainLabel).toBe('Website Lead');
    expect(result.detailLabel).toBe('Google Ads');
  });

  it('handles manual/referral source type', () => {
    const lead = { source: 'manual', sourceLabel: 'Referral', leadSourceDetail: 'Referral' } as Lead;
    const result = getSourceBadges(lead);
    expect(result.type).toBe('manual');
    expect(result.mainLabel).toBe('Referral');
    expect(result.detailLabel).toBeNull();
  });

  it('handles missing leadSourceDetail gracefully', () => {
    const lead = { source: 'website' } as Lead;
    const result = getSourceBadges(lead);
    expect(result.type).toBe('website');
    expect(result.detailLabel).toBeNull();
  });

  it('never throws for empty input', () => {
    const lead = {} as Lead;
    const result = getSourceBadges(lead);
    expect(result.type).toBe('manual');
    expect(result.mainLabel).toBe('Manual Entry');
  });
});

describe('getLeadSourceBadgeInfo', () => {
  it('classifies RiseUp Panther AI and Vision leads cleanly', () => {
    const plain = getLeadSourceBadgeInfo({
      formType: 'ai_panther',
      leadSource: 'website_ai_panther',
      leadSourceDetail: '🐾 RiseUp Panther AI',
    });
    expect(plain.category).toBe('ai_panther');
    expect(plain.label).toBe('🐾 Panther AI');

    const vision = getLeadSourceBadgeInfo({
      formType: 'ai_panther',
      leadSource: 'website_ai_panther',
      leadSourceDetail: '🐾 RiseUp Panther AI (📸 Vision)',
    });
    expect(vision.category).toBe('ai_panther');
    expect(vision.label).toBe('🐾 Panther Vision');
  });
});
