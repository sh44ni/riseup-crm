import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/render';
import * as marketingApi from '@/api/marketingApi';
import type { AttributionFunnelResponse } from '@/types/marketingTypes';
import { MarketingAttributionFunnelCard } from './MarketingAttributionFunnelCard';

const LAST_TOUCH_DATA: AttributionFunnelResponse = {
  days: 30,
  touch: 'last',
  channels: [
    {
      channel: 'google_ads',
      sessions: 120,
      leads: 12,
      wonJobs: 4,
      revenue: 64000,
      conversionRatePct: 10.0,
      winRatePct: 33.3,
    },
    {
      channel: 'google_business_profile',
      sessions: 80,
      leads: 9,
      wonJobs: 3,
      revenue: 42000,
      conversionRatePct: 11.3,
      winRatePct: 33.3,
    },
  ],
  topCampaigns: [
    {
      campaign: 'sd_roof_replacement_2026',
      channel: 'google_ads',
      sessions: 90,
      leads: 10,
      wonJobs: 3,
      revenue: 51000,
    },
  ],
  totals: {
    sessions: 200,
    leads: 21,
    wonJobs: 7,
    revenue: 106000,
  },
};

const FIRST_TOUCH_DATA: AttributionFunnelResponse = {
  days: 30,
  touch: 'first',
  channels: [
    {
      channel: 'google_organic',
      sessions: 140,
      leads: 15,
      wonJobs: 5,
      revenue: 78500,
      conversionRatePct: 10.7,
      winRatePct: 33.3,
    },
  ],
  topCampaigns: [],
  totals: {
    sessions: 140,
    leads: 15,
    wonJobs: 5,
    revenue: 78500,
  },
};

describe('MarketingAttributionFunnelCard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Last-Touch attribution funnel and re-fetches on First-Touch toggle', async () => {
    const spy = vi
      .spyOn(marketingApi, 'fetchAttributionFunnel')
      .mockResolvedValueOnce(LAST_TOUCH_DATA)
      .mockResolvedValueOnce(FIRST_TOUCH_DATA);

    renderWithProviders(<MarketingAttributionFunnelCard days={30} />);

    await waitFor(() => {
      expect(screen.getByText('Google Ads (CPC)')).toBeTruthy();
    });

    expect(spy).toHaveBeenCalledWith({ days: 30, touch: 'last' });
    expect(screen.getByText('Google Business Profile')).toBeTruthy();
    expect(screen.getByText('$64,000')).toBeTruthy();
    expect(screen.getByText('sd_roof_replacement_2026 (10)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'First Touch' }));

    await waitFor(() => {
      expect(screen.getByText('Google Organic Search')).toBeTruthy();
    });

    expect(spy).toHaveBeenCalledWith({ days: 30, touch: 'first' });
    expect(screen.getAllByText('$78,500').length).toBeGreaterThanOrEqual(1);
  });

  it('shows error state and retries on click', async () => {
    const spy = vi
      .spyOn(marketingApi, 'fetchAttributionFunnel')
      .mockRejectedValueOnce(new Error('Attribution endpoint unavailable'))
      .mockResolvedValueOnce(LAST_TOUCH_DATA);

    renderWithProviders(<MarketingAttributionFunnelCard days={30} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });
    expect(screen.getByText('Attribution endpoint unavailable')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Google Ads (CPC)')).toBeTruthy();
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
