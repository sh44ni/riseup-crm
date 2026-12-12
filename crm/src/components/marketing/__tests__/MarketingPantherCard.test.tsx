import React from 'react';
import { describe, it, expect } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { MarketingPantherCard } from '../MarketingPantherCard';
import { MarketingActivityFeed } from '../MarketingActivityFeed';
import type { ActivityFeedItem } from '@/types/marketingTypes';

describe('CRM Panther Telemetry UI', () => {
  it('renders RiseUp Panther v1.0 AI Chat & Vision KPIs cleanly', () => {
    render(
      <MemoryRouter>
        <MarketingPantherCard
          aiChat={{
            sessionsOpened: 18,
            messagesSent: 64,
            visionPhotosAnalyzed: 9,
            ballparksQuoted: 11,
            leadsCaptured: 5,
            chatConversionRate: 27.8,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/RiseUp Panther v1\.0/)).toBeTruthy();
    expect(screen.getByText('18')).toBeTruthy();
    expect(screen.getByText('64')).toBeTruthy();
    expect(screen.getByText('9')).toBeTruthy();
    expect(screen.getByText('11')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('27.8%')).toBeTruthy();
  });

  it('filters activity stream to AI Panther events cleanly', () => {
    const feed: ActivityFeedItem[] = [
      {
        id: 1,
        session_id: 's1',
        event_type: 'ai_vision_upload',
        page_path: '/services/tile-roofing',
        label: 'Roof Photo Analyzed (1)',
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        session_id: 's2',
        event_type: 'pageview',
        page_path: '/about',
        created_at: new Date().toISOString(),
      },
    ];
    render(<MarketingActivityFeed activityFeed={feed} />);
    expect(screen.getByText('/about')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'AI Panther' }));
    expect(screen.queryByText('/about')).toBeNull();
    expect(screen.getByText('Panther Vision')).toBeTruthy();
  });
});
