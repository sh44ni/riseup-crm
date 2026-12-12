import { httpClient } from '@/shared/api/client';
import type { ChatOutcome, ChatStatus, PantherDetail, PantherList } from './types';

export interface ConversationFilters {
  service?: string;
  assignee?: string;
  page: number;
  days: string;
  search: string;
  outcome: ChatOutcome | '';
  status: ChatStatus | '';
  leadId?: string;
}
export function getConversations(filters: ConversationFilters) {
  const params = new URLSearchParams({
    page: String(filters.page),
    days: filters.days,
    per_page: '20',
  });
  if (filters.search) params.set('search', filters.search);
  if (filters.outcome) params.set('outcome', filters.outcome);
  if (filters.status) params.set('status', filters.status);
  if (filters.leadId) params.set('lead_id', filters.leadId);
  if (filters.service) params.set('service', filters.service);
  if (filters.assignee) params.set('assignee', filters.assignee);
  return httpClient.get<PantherList>(`/admin/panther/conversations?${params}`, { headers: { 'X-CRM-Screening-Version': '1' } });
}
export function getConversation(id: string) {
  return httpClient.get<PantherDetail>(`/admin/panther/conversations/${encodeURIComponent(id)}`, { headers: { 'X-CRM-Screening-Version': '1' } });
}
export function getConversationPhoto(conversationId: string, attachmentId: string) {
  return httpClient.getBlob(
    `/admin/panther/conversations/${encodeURIComponent(conversationId)}/photos/${encodeURIComponent(attachmentId)}`,
  );
}
