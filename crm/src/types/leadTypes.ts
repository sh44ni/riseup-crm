// Rise Up CRM - Unified Lead Types

export interface Lead {
  aiReviewStatus?: string | null;
  aiReviewReason?: string | null;
  id: string | number;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  zip: string;
  clientId?: number | string;
  client_id?: number | string;
  service: string;
  serviceColor: 'sky' | 'amber' | 'blue' | 'coral' | 'purple' | 'emerald' | 'indigo';
  score?: number;
  status: 'new_lead' | 'contacted' | 'inspection_scheduled' | 'proposal_sent' | 'contract_won' | 'lost';
  stageId?: string;
  pipelineStage?: string;
  source: string;
  sourceLabel: string;
  leadSourceDetail?: string;
  attributedChannel?: string | null;
  utmCampaign?: string | null;
  isClaimed?: boolean;
  claimedBy?: string;
  createdByName?: string;
  value: number;
  roofSqf?: number | null;
  contractValue?: number | null;
  estimateTotal?: number | null;
  estimatedValue?: number | null;
  isUploadedEstimate?: boolean;
  estimateTemplateKey?: string | null;
  proposalSentAt?: string | null;
  isContractSigned?: boolean;
  squares?: number;
  pitch?: string;
  assignedRep: string;
  repInitials: string;
  createdAt: string;
  createdDate?: string;
  speedToCall?: string;
  lossReason?: 'competitor_price' | 'ghosted' | 'postponed' | 'diy_handyman' | 'financing_denied' | 'out_of_area';
  lossNotes?: string;
  lostDate?: string;
  tags?: string[];
  notes?: string;
}

type LeadStatus = Lead['status'];
type LeadLossReason = NonNullable<Lead['lossReason']>;
