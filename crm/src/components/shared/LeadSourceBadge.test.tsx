import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { leadsApi } from '@/api/leadsApi';
import { api } from '@/lib/api';
import { LeadSourceBadge } from './LeadSourceBadge';

describe('Google Ads attribution on lead badges', () => {
  it('shows the mapped campaign alongside the existing intake badge', async () => {
    const getLeads = vi.spyOn(api, 'getLeads').mockResolvedValueOnce({
      leads: [{
        id: 1,
        full_name: 'Test Homeowner',
        lead_source: 'website_contact',
        lead_source_detail: 'Website Contact Form',
        attributed_channel: 'google_ads',
        utm_campaign: 'oceanside_roof_repair_search',
      }],
    });

    try {
      const { leads } = await leadsApi.listLeads();
      render(<LeadSourceBadge dealOrLead={leads[0]} />);
      expect(screen.getByText(/Contact Form/)).toBeInTheDocument();
      expect(screen.getByText('Google Ads')).toHaveAttribute('title', 'Google Ads · oceanside_roof_repair_search');
    } finally {
      getLeads.mockRestore();
    }
  });

  it('keeps an organic lead separate from paid Google traffic', () => {
    render(<LeadSourceBadge dealOrLead={{ source: 'website', attributedChannel: 'google_organic' }} />);
    expect(screen.getByText(/Website/)).toBeInTheDocument();
    expect(screen.queryByText('Google Ads')).toBeNull();
  });
});
