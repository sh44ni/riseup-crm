import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { renderWithProviders } from '@/test/render';
import PantherChatsPage from './PantherChatsPage';
import { getConversation, getConversations } from './api';
import type { PantherDetail, PantherList } from './types';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';

vi.mock('./api', () => ({
  getConversations: vi.fn(),
  getConversation: vi.fn(),
  getConversationPhoto: vi.fn(),
}));
const first: PantherDetail = {
  id: 'chat-one',
  createdAt: '2026-12-03T18:00:00Z',
  lastActivityAt: '2026-12-03T18:03:00Z',
  endedAt: '2026-12-03T18:03:00Z',
  endReason: 'visitor_ended',
  status: 'ended',
  outcome: 'new_lead',
  lead: {
    id: 48,
    name: 'Jordan Miller',
    city: 'Oceanside',
    service: 'Roof Repair',
    stage: 'new_leads',
    assignedTo: null,
    brief: 'Tile roof leak. Inspection requested.',
  },
  entryPage: '/services/roof-repair',
  attribution: { lastTouch: { utmSource: 'google', utmMedium: 'organic' } },
  preview: 'My roof is leaking.',
  messageCount: 2,
  photoCount: 0,
  messages: [
    {
      id: 'one-user',
      turnId: 'one',
      role: 'user',
      text: 'My roof is leaking.',
      createdAt: '2026-12-03T18:00:00Z',
      attachments: [],
      result: null,
    },
    {
      id: 'one-ai',
      turnId: 'one',
      role: 'assistant',
      text: 'Your inspection request is saved.',
      createdAt: '2026-12-03T18:03:00Z',
      attachments: [],
      result: null,
    },
  ],
};
const second: PantherDetail = {
  ...first,
  id: 'chat-two',
  lead: null,
  outcome: 'no_lead',
  preview: 'Metal roof question.',
  messages: [{ ...first.messages[0], text: 'Do metal roofs suit coastal homes?' }],
};
function Location() {
  return (
    <output aria-label="Current route">
      {useLocation().pathname}
      {useLocation().search}
    </output>
  );
}
beforeEach(() => {
  server.use(http.get('*/api/admin/me/customizations', () => HttpResponse.json({ slots: {} })));
  vi.mocked(getConversations).mockResolvedValue({
    items: [first, second],
    total: 2,
    page: 1,
    perPage: 20,
    counts: { new_lead: 1, no_lead: 1 },
    services: ['Roof Repair'],
    assignees: ['Unassigned'],
  } satisfies PantherList);
  vi.mocked(getConversation).mockImplementation(async (id) => (id === second.id ? second : first));
});
describe('CRM Panther inbox', () => {
  it('shows recorded messages, independent outcome/status badges and linked lead navigation', async () => {
    renderWithProviders(
      <>
        <PantherChatsPage />
        <Location />
      </>,
      { route: '/marketing/chats' },
    );
    const detail = await screen.findByRole('region', { name: 'Conversation detail' });
    expect(within(detail).getByText('New lead created')).toBeInTheDocument();
    expect(within(detail).getByText('Ended')).toBeInTheDocument();
    expect(within(detail).getByText('Your inspection request is saved.')).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('tab', { name: 'Summary & source' }));
    expect(within(detail).getByText('google / organic')).toBeInTheDocument();
    expect(within(detail).getByText('Tile roof leak. Inspection requested.')).toBeInTheDocument();
    expect(within(detail).getByRole('link', { name: 'Open lead' })).toHaveAttribute(
      'href',
      '/leads?leadId=48',
    );
  });
  it('selects a conversation without a lead and preserves selection in the URL', async () => {
    renderWithProviders(
      <>
        <PantherChatsPage />
        <Location />
      </>,
      { route: '/marketing/chats' },
    );
    const inbox = screen.getByRole('region', { name: 'Conversation inbox' });
    fireEvent.click(await within(inbox).findByRole('button', { name: /Metal roof question/ }));
    await screen.findByText('Do metal roofs suit coastal homes?');
    expect(screen.getByLabelText('Current route')).toHaveTextContent('conversation=chat-two');
    expect(screen.queryByRole('link', { name: 'Open lead' })).not.toBeInTheDocument();
  });
  it('restores a deep-linked conversation even when it is outside the current list page', async () => {
    renderWithProviders(<PantherChatsPage />, { route: '/marketing/chats?conversation=chat-two' });
    await screen.findByText('Do metal roofs suit coastal homes?');
    expect(getConversation).toHaveBeenCalledWith('chat-two');
  });
  it('renders a useful empty state', async () => {
    vi.mocked(getConversations).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      perPage: 20,
      counts: {},
    });
    renderWithProviders(<PantherChatsPage />, { route: '/marketing/chats' });
    await screen.findByText('No recorded conversations');
    await waitFor(() =>
      expect(screen.queryByText('Loading conversations…')).not.toBeInTheDocument(),
    );
  });

  it('applies the existing CRM service filter to the inbox query', async () => {
    renderWithProviders(<PantherChatsPage />, { route: '/marketing/chats' });
    await screen.findByRole('region', { name: 'Conversation detail' });
    fireEvent.click(screen.getByLabelText('Service'));
    fireEvent.click(await screen.findByRole('option', { name: 'Roof Repair' }));
    await waitFor(() =>
      expect(getConversations).toHaveBeenLastCalledWith(
        expect.objectContaining({ service: 'Roof Repair', page: 1 }),
      ),
    );
  });
});
