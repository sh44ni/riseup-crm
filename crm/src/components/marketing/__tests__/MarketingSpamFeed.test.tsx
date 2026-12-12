import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MarketingSpamFeed } from '../MarketingSpamFeed';
import type { SpamAttemptItem } from '@/types/marketingTypes';

describe('MarketingSpamFeed Payload View', () => {
  const sampleAttempt: SpamAttemptItem = {
    id: 28,
    block_reason: 'spam_content',
    block_detail: 'spam_phrase_matched_interview business owners',
    form_type: 'contact',
    ip_address: '38.254.177.89',
    page_referer: '/contact',
    submitted_at: '2026-11-10T07:11:55.000Z',
    payload_snapshot: {
      fullName: 'Madison Sinclair',
      email: 'madison.sinclair@generation-freedom.org',
      phone: '(780) 940-8975',
      address: '',
      serviceType: 'residential',
      subject: null,
      message:
        'Hello, We have partnered with a CBS journalist to launch our Youtube channel which focuses on the story of Entrepreneurship and running a business.',
      formStartedAt: 1794294710000,
      business_fax: '',
      original_lead_id: 51,
    },
  };

  it('displays organized field groups, interprets values, wraps long text, and distinguishes missing fields', () => {
    render(<MarketingSpamFeed recentAttempts={[sampleAttempt]} />);

    // Open payload modal
    const payloadBtn = screen.getByRole('button', { name: /payload/i });
    fireEvent.click(payloadBtn);

    // Verify logical group headings
    expect(screen.getByText('Contact & Location Details')).toBeTruthy();
    expect(screen.getByText('Inquiry & Message Content')).toBeTruthy();
    expect(screen.getByText('Telemetry & Security Signals')).toBeTruthy();

    // Verify clear field labels and populated values
    expect(screen.getByText('Full Name')).toBeTruthy();
    expect(screen.getByText('Madison Sinclair')).toBeTruthy();
    expect(screen.getByText('Email Address')).toBeTruthy();
    expect(screen.getByText('madison.sinclair@generation-freedom.org')).toBeTruthy();
    expect(screen.getByText('Service Type')).toBeTruthy();
    expect(screen.getByText('Residential')).toBeTruthy();
    expect(screen.getByText('Relocated From Lead')).toBeTruthy();
    expect(screen.getByText('Lead #51')).toBeTruthy();

    // Verify long message is rendered with wrapping classes
    const msgEl = screen.getByText(/partnered with a CBS journalist/i);
    expect(msgEl.className).toContain('whitespace-pre-wrap');
    expect(msgEl.className).toContain('break-words');

    // Verify missing fields are clearly distinguished from populated ones
    expect(screen.getAllByText('Missing').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Not provided').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Empty (Decoy untouched)')).toBeTruthy();
  });
});
