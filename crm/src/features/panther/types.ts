export type ChatStatus = 'active' | 'ended' | 'interrupted' | 'blocked';
export type ChatOutcome = 'new_lead' | 'existing_lead' | 'pending' | 'no_lead' | 'capture_failed' | 'screening_pending' | 'spam_filtered';
export interface PantherLead {
  id: number;
  name: string;
  city: string | null;
  service: string | null;
  stage: string | null;
  assignedTo: string | null;
  brief: string | null;
}
export interface PantherConversation {
  id: string;
  createdAt: string;
  lastActivityAt: string;
  endedAt: string | null;
  endReason: string | null;
  status: ChatStatus;
  outcome: ChatOutcome;
  lead: PantherLead | null;
  entryPage: string;
  attribution: Record<string, Record<string, string>>;
  preview: string;
  messageCount: number;
  photoCount: number;
}
export interface PantherMessage {
  id: string;
  turnId: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt: string;
  attachments: string[];
  result: {
    ballparkCard?: { serviceLabel: string; low: number; high: number; monthly: number } | null;
    visionSummary?: { summary: string; urgency: string; tags: string[] } | null;
    degraded?: boolean;
  } | null;
}
export interface PantherDetail extends PantherConversation {
  messages: PantherMessage[];
}
export interface PantherList {
  services?: string[];
  assignees?: string[];
  items: PantherConversation[];
  total: number;
  page: number;
  perPage: number;
  counts: Partial<Record<ChatOutcome, number>>;
}
