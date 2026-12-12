import type { PantherTurnResult } from './anthropic';
import type { UiPantherMessage } from '../../components/panther/PantherMessageList';

export interface RecordedConversation {
  id: string;
  status: 'active' | 'ended' | 'interrupted' | 'blocked';
  endedAt: string | null;
  photoCount: number;
  requestReceived?: { submissionId: string } | null;
  lead: { id: number; name: string; service: string; city: string | null } | null;
  outcome: string;
  messages: Array<{ id: string; turnId: string; role: 'user' | 'assistant' | 'system'; text: string;
    attachments: string[]; result: PantherTurnResult | null }>;
}

export async function pantherRequest<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/panther/${path}`, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
    signal: AbortSignal.timeout(path === 'chat' ? 130000 : 20000),
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json() as T & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Unable to restore your saved chat. Please try again.');
  return data;
}

export function restoredMessages(conversation: RecordedConversation): UiPantherMessage[] {
  return conversation.messages.filter(message => message.role !== 'system' || /CRM lead|Your request has been received/.test(message.text))
    .map(message => ({
      id: message.id, role: message.role === 'user' ? 'user' : 'assistant',
      text: message.role === 'system' ? 'Your request has been received. Rise Up will follow up.' : message.text,
      imagePreviews: message.attachments.map(id => `/api/panther/photos/${id}`),
      ballparkCard: message.result?.ballparkCard, visionSummary: message.result?.visionSummary,
      requestReceived: message.result?.requestReceived || (message.role === 'system' && /Your request has been received/.test(message.text) ? conversation.requestReceived : null),
      leadCaptured: message.result?.leadCaptured || (message.role === 'system' && conversation.lead ? {
        leadId: conversation.lead.id, merged: conversation.outcome === 'existing_lead',
        fullName: conversation.lead.name, serviceLabel: conversation.lead.service,
        city: conversation.lead.city, zip: '',
      } : null),
    }));
}
