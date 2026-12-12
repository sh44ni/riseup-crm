export type ClientStatus = 'active_job' | 'completed' | 'closed_lost' | 'lead_review';

interface AssignedRep {
  name: string;
  role: string;
  badge: string;
  avatar?: string;
}

export interface RoofSpecs {
  address: string;
  cityZip: string;
  roofMaterial: string;
  roofAreaSqFt: number;
  roofSquares: number;
  stories: string;
  roofAgeYears: number;
  hoaCommunity: string;
  originRepName: string;
  pitch?: string;
  deckingCondition?: string;
  valleysCount?: number;
  solarPresent?: boolean;
}

export interface ActiveJob {
  id?: number;
  jobId: string;
  title: string;
  stage: string;
  contractValue: number;
  crewLead: string;
  scheduledStart: string;
  progressPct?: number;
  targetCompletion?: string;
}

export interface LossPostMortem {
  opportunityId: string;
  title: string;
  proposedValue: number;
  lossReason: string;
  lossReasonKey: 'competitor_price' | 'ghosted' | 'postponed' | 'diy_handyman' | 'financing_denied' | 'out_of_area';
  lostDate: string;
  daysAgo: number;
  competitorName?: string;
  competitorBid?: number;
  autopsyNotes: string;
  riskVulnerabilities: string[];
  winBackDate: string;
  winBackStrategy: string;
  canReactivate: boolean;
}

export interface CompletedJob {
  jobId: string;
  title: string;
  totalPaid: number;
  installedDate: string;
  warrantyType: string;
  warrantyCertNumber: string;
  warrantyExpires?: string;
  nextAnnualInspectionDate: string;
}

export type InvoiceItemType = 'service' | 'material' | 'labor' | 'fee' | 'discount';

export interface InvoiceLineItem {
  id?: string;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  unit?: string;
  item_type?: InvoiceItemType;
  taxable?: boolean;
  notes?: string;
}

export interface InvoicePaymentRecord {
  id: number | string;
  amount: number;
  payment_method: string;
  transaction_id?: string | null;
  status: string;
  payment_date: string;
  recorded_by_name?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface ClientInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  dueDate?: string;
  amount: number;
  balance?: number;
  status: 'paid' | 'pending' | 'partially_paid' | 'overdue' | 'sent' | 'draft' | 'cancelled';
  description: string;
  milestoneName?: string;
  jobNumber?: string;
  paymentTerms?: string;
  notes?: string;
  pdfUrl?: string | null;
  sentAt?: string | null;
  sentToEmail?: string | null;
  lineItems?: InvoiceLineItem[];
  payments?: InvoicePaymentRecord[];
}

export interface BillingSummary {
  totalBilled: number;
  collectedCash: number;
  pendingDeposit: number;
  invoicesOnFileCount: number;
  paymentHealthStatus: 'current_and_paid' | 'deposit_pending' | 'overdue' | 'no_billing_archived';
  paymentHealthMessage: string;
  invoices: ClientInvoice[];
}

export type WarrantyTemplateKey = 'combined_30_10' | 'material_30' | 'workmanship_10';

export interface WarrantyCertificate {
  id: string;
  type: string;
  certNumber: string;
  issuer: string;
  termYears: number;
  coverage: string;
  validUntil: string;
  startDate?: string;
  templateKey?: WarrantyTemplateKey;
  projectTitle?: string;
  materialSubtitle?: string;
  representativeName?: string;
  representativeEmail?: string;
  signatureType?: 'typed' | 'drawn';
  signatureData?: string | null;
  pdfUrl?: string | null;
  sentAt?: string | null;
  sentToEmail?: string | null;
  certificateNumber?: string;
  provider?: string;
  durationYears?: number;
  coverageDetails?: string;
  expiresAt?: string;
}

interface InspectionPhoto {
  id: string;
  title: string;
  url: string;
  severity: string;
  createdAt?: string;
}

export interface WarrantySummary {
  warrantiesCount: number;
  hasCertificate: boolean;
  statusText: string;
  certificates: WarrantyCertificate[];
  inspectionPhotos?: InspectionPhoto[];
}

export interface ClientTask {
  id: string;
  title: string;
  description?: string;
  dueDate: string;
  completed: boolean;
  assignedTo: string;
  assignedToUserId?: number;
  createdByUserId?: number;
  isWinBackTask?: boolean;
  priority: 'high' | 'medium' | 'low';
}

export interface TimelineEvent {
  id: string;
  type: 'call' | 'sms' | 'email' | 'meeting' | 'estimate' | 'inspection' | 'note' | 'system' | 'loss_autopsy';
  title: string;
  date: string;
  author: string;
  details: string;
  sentiment?: 'positive' | 'neutral' | 'negative' | 'urgent';
}

export interface ClientQuote {
  id: string;
  quoteNumber: string;
  title: string;
  amount: number;
  status: 'approved' | 'sent' | 'draft' | 'declined';
  date: string;
  tierOptions?: { name: string; price: number; selected: boolean }[];
}

export interface ClientMediaItem {
  id: string;
  name: string;
  url: string;
  fileType: string;
  fileSize: string;
  uploadedBy: string;
  createdAt: string;
  mediaType: 'photo' | 'video';
}

export interface Client360Record {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state?: string;
  zip: string;
  status: ClientStatus;
  statusLabel: string;
  assignedRep: AssignedRep;
  originSource: string;
  roofSpecs: RoofSpecs;
  activeJob?: ActiveJob;
  lossPostMortem?: LossPostMortem;
  completedJob?: CompletedJob;
  billingSummary: BillingSummary;
  warrantySummary: WarrantySummary;
  inspectionPhotos?: InspectionPhoto[];
  media?: ClientMediaItem[];
  tasks: ClientTask[];
  timeline: TimelineEvent[];
  quotes: ClientQuote[];
  jobs?: any[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  totalRevenue?: number;
}

export function isClientLost(client: Client360Record): boolean {
  return (
    client.status === 'closed_lost' ||
    Boolean(client.lossPostMortem) ||
    Boolean(client.statusLabel && client.statusLabel.toLowerCase().includes('lost'))
  );
}

export type ClientSortField =
  | 'name'
  | 'status'
  | 'assignedRep'
  | 'createdAt'
  | 'revenue'
  | 'city'
  | 'roofArea';

export type SortDirection = 'asc' | 'desc';

export interface ClientSortConfig {
  field: ClientSortField;
  direction: SortDirection;
}
