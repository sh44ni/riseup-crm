import type { BackendClient, BackendLead } from '@/types/backendTypes';
// Rise Up CRM — Client 360 Adapter
// Bridges backend PostgreSQL records with frontend Client360Record UI schema

import {
  Client360Record,
  ClientStatus,
  TimelineEvent,
  RoofSpecs,
  BillingSummary,
  ClientInvoice,
  InvoiceLineItem,
  InvoicePaymentRecord,
  WarrantySummary,
  WarrantyCertificate,
  ClientTask,
  ClientQuote,
  ActiveJob,
  CompletedJob,
  LossPostMortem,
  ClientMediaItem,
} from '@/types/client360Types';
import { Client360ApiResponse } from '@/api/clientsApi';
import {
  normalizeStoriesValue,
  normalizeHoaValue,
  storiesToBackendPayload,
  hoaToBackendBoolean,
} from '@/utils/propertySpecsUtils';
import {
  formatPersonName,
  formatStreetAddress,
  formatCityName,
  formatStateCode,
  formatZipCode,
} from '@/utils/formatters';

interface RawInvoiceRecord {
  id: number | string;
  invoice_number?: string;
  created_at?: string;
  due_date?: string;
  amount?: number | string;
  balance?: number | string | null;
  status?: string;
  milestone_name?: string;
  description?: string;
  job_number?: string;
  payment_terms?: string;
  notes?: string;
  pdf_url?: string;
  sent_at?: string;
  sent_to_email?: string;
  line_items?: InvoiceLineItem[];
  payments?: Array<InvoicePaymentRecord & { amount?: number | string }>;
}

interface RawWarrantyRecord {
  id: number | string;
  warranty_type?: string;
  warranty_number?: string;
  certificate_number?: string;
  template_key?: 'combined_30_10' | 'material_30' | 'workmanship_10';
  project_title?: string;
  material_subtitle?: string;
  representative_name?: string;
  representative_email?: string;
  signature_type?: 'typed' | 'drawn';
  signature_data?: string | null;
  pdf_url?: string | null;
  sent_at?: string | null;
  sent_to_email?: string | null;
  start_date?: string;
  manufacturer?: string;
  provider?: string;
  workmanship_years?: number | string;
  materials_years?: number | string;
  duration_years?: number | string;
  coverage_summary?: string;
  coverage_details?: string;
  expiration_date?: string;
  expires_at?: string;
}

interface RawInspectionPhoto {
  id: number | string;
  title?: string;
  url: string;
  severity?: string;
  createdAt?: string;
}

interface RawTaskRecord {
  id: number | string;
  title?: string;
  description?: string;
  due_at?: string;
  completed_at?: string | null;
  assigned_to_name?: string;
  assigned_to?: string;
  assigned_to_user_id?: number | string | null;
  created_by_user_id?: number | string | null;
  priority?: string;
  event_type?: string;
}

interface RawActivityRecord {
  id: number | string;
  activity_type?: string;
  title?: string;
  created_at?: string;
  user_name?: string;
  performed_by?: string;
  description?: string;
  metadata?: { sentiment?: TimelineEvent['sentiment'] };
}

interface RawEstimateRecord {
  id: number | string;
  estimate_number?: string;
  title?: string;
  service_type?: string;
  total?: number | string;
  status?: ClientQuote['status'];
  created_at?: string;
}

interface RawDocumentRecord {
  id: number | string;
  file_url?: string;
  url?: string;
  name?: string;
  file_type?: string;
  doc_type?: string;
  file_size?: number | string;
  uploaded_by?: string;
  created_at?: string;
}

export function normalizeClientStatus(
  status?: string | null,
  category?: string | null,
  hasCompletedJob?: boolean,
  lostReason?: string | null
): { status: ClientStatus; label: string } {
  const s = (status || '').toLowerCase();
  const c = (category || '').toLowerCase();

  if (
    c === 'lost_lead' ||
    s === 'lost' ||
    s === 'closed_lost' ||
    Boolean(lostReason && String(lostReason).trim())
  ) {
    return { status: 'closed_lost', label: 'Closed Lost • Win-Back Opportunity' };
  }

  if (s === 'active_job' || s === 'in_progress' || s === 'scheduled') {
    return { status: 'active_job', label: 'Existing Client • Active Jobsite' };
  }

  if (s === 'completed' || s === 'repeat' || c === 'existing_client' || hasCompletedJob) {
    return { status: 'completed', label: 'Lifetime Client • 50-Year Warranty' };
  }

  if (c === 'new_client') {
    return { status: 'active_job', label: 'Existing Client • Active Jobsite' };
  }

  return { status: 'lead_review', label: 'Pipeline Prospect' };
}

export function backendClientToClient360(
  raw: BackendClient, detail?: Partial<Client360ApiResponse>
): Client360Record {
  const warranties = (detail?.warranties || []) as RawWarrantyRecord[];
  const invoices = (detail?.invoices || []) as RawInvoiceRecord[];
  const jobs = detail?.jobs || [];
  const estimates = (detail?.estimates || []) as RawEstimateRecord[];
  const activities = (detail?.activities || []) as RawActivityRecord[];
  const tasks = (detail?.tasks || []) as RawTaskRecord[];

  const hasCompletedJob =
    jobs.some((j) => j.status === 'completed') ||
    raw.status === 'completed' ||
    warranties.length > 0;

  const effectiveLostReason = raw.lost_reason || raw.lead_lost_reason;
  const { status, label: statusLabel } = normalizeClientStatus(
    raw.status,
    raw.client_category,
    hasCompletedJob,
    effectiveLostReason
  );

  const repName = raw.acquired_by_name || raw.assigned_to_name || 'Staff';
  const repRole = raw.acquired_by_role || 'Sales Rep';

  const cleanName = formatPersonName(raw.full_name) || 'Homeowner';
  const rawAddrTrimmed = (raw.address || '').trim();
  const isPendingAddr = !rawAddrTrimmed || rawAddrTrimmed.toLowerCase() === 'address pending';
  const cleanAddress = isPendingAddr ? 'Address pending' : formatStreetAddress(rawAddrTrimmed);
  const cleanCity = formatCityName(raw.city) || 'Oceanside';
  const cleanState = formatStateCode(raw.state) || 'CA';
  const cleanZip = formatZipCode(raw.zip || raw.zip_code) || '92054';

  // Roof Specs
  const roofSpecs: RoofSpecs = {
    address: cleanAddress,
    cityZip: `${cleanCity}, ${cleanState} ${cleanZip}`.trim(),
    roofMaterial: raw.roof_type || 'Not Specified',
    roofAreaSqFt: raw.roof_sqf || 0,
    roofSquares: raw.roof_sqf ? Math.round(raw.roof_sqf / 100) : 0,
    stories: normalizeStoriesValue(raw.stories, raw.property_type),
    roofAgeYears: raw.roof_age || 0,
    hoaCommunity: normalizeHoaValue(raw.hoa),
    originRepName: repName,
  };

  // Active Job (if present)
  let activeJob: ActiveJob | undefined = undefined;
  const inProgressJob = jobs.find((j) => j.status !== 'completed' && j.status !== 'cancelled');
  const latestLead: BackendLead | null = detail?.leads && detail.leads.length > 0 ? detail.leads[0] : null;
  const rawPipelineStage = String(raw.lead_pipeline_stage || latestLead?.pipeline_stage || '').trim();
  const stageDisplayMap: Record<string, string> = {
    cold_lead: 'COLD LEAD',
    initial_call: 'CONTACTED',
    contacted: 'CONTACTED',
    estimate_scheduled: 'ESTIMATE SCHEDULED',
    inspection_scheduled: 'ESTIMATE SCHEDULED',
    inspection_completed: 'INSPECTION COMPLETED',
    estimate_building: 'DRAFTING ESTIMATE',
    estimate_sent: 'ESTIMATE SENT',
    follow_up: 'FOLLOW-UP • WIN-BACK',
    contract_sent: 'CONTRACT SENT',
    contract_signed: 'CONTRACT SIGNED',
    active_jobs: 'ACTIVE INSTALLATION',
  };
  if (inProgressJob) {
    activeJob = {
      id: Number(inProgressJob.id) || undefined,
      jobId: inProgressJob.job_number || `JOB-${inProgressJob.id}`,
      title: inProgressJob.name || (raw.roof_type ? `${raw.roof_type} Installation` : 'Active Roofing Project'),
      stage: inProgressJob.status ? inProgressJob.status.replace(/_/g, ' ').toUpperCase() : 'In Progress',
      contractValue: Number(
        inProgressJob.contract_value ||
          inProgressJob.contract_amount ||
          raw.active_job_contract_value ||
          raw.lead_estimated_value ||
          latestLead?.estimated_value ||
          raw.total_revenue ||
          raw.latest_estimate_total ||
          0
      ),
      crewLead: inProgressJob.foreman_name || 'Assigned Soon',
      scheduledStart: inProgressJob.start_date ? new Date(inProgressJob.start_date).toLocaleDateString() : 'Active',
      progressPct: inProgressJob.progress_pct ?? 0,
    };
  } else if (status === 'active_job') {
    const resolvedStageLabel =
      stageDisplayMap[rawPipelineStage] ||
      (rawPipelineStage ? rawPipelineStage.replace(/_/g, ' ').toUpperCase() : 'ACTIVE');
    activeJob = {
      jobId: `JOB-${raw.id}`,
      title: raw.roof_type ? `${raw.roof_type} Installation` : 'Active Roofing Project',
      stage: resolvedStageLabel,
      contractValue: Number(
        raw.active_job_contract_value ||
          raw.lead_estimated_value ||
          latestLead?.estimated_value ||
          raw.total_revenue ||
          raw.latest_estimate_total ||
          0
      ),
      crewLead: repName,
      scheduledStart: 'Active Pipeline',
      progressPct: rawPipelineStage === 'active_jobs' ? 50 : rawPipelineStage === 'contract_signed' ? 25 : 15,
    };
  }

  // Completed Job (if present)
  let completedJob: CompletedJob | undefined = undefined;
  const finishedJob = jobs.find((j) => j.status === 'completed');
  if (finishedJob || status === 'completed') {
    const firstWarranty: Partial<RawWarrantyRecord> = warranties[0] || {};
    completedJob = {
      jobId: finishedJob?.job_number || `JOB-${raw.id}`,
      title: finishedJob?.name || (raw.roof_type ? `Full ${raw.roof_type} Replacement` : 'Completed Roofing Project'),
      totalPaid: Number(raw.total_paid || raw.total_revenue || 0),
      installedDate: finishedJob?.completed_at ? new Date(finishedJob.completed_at).toLocaleDateString() : 'Completed',
      warrantyType: firstWarranty.warranty_type || '50-Year Golden Pledge & Manufacturer Lifetime',
      warrantyCertNumber:
        firstWarranty.warranty_number ||
        firstWarranty.certificate_number ||
        `RUP-CERT-${raw.id}`,
      warrantyExpires: firstWarranty.expiration_date || firstWarranty.expires_at,
      nextAnnualInspectionDate: 'Annual Routine',
    };
  }

  // Loss Post Mortem (if lost)
  let lossPostMortem: LossPostMortem | undefined = undefined;
  if (status === 'closed_lost' || effectiveLostReason) {
    const lostReason = effectiveLostReason || 'Lost Opportunity';
    const updatedDate = raw.updated_at ? new Date(raw.updated_at) : null;
    const daysAgo = updatedDate ? Math.max(0, Math.floor((Date.now() - updatedDate.getTime()) / (1000 * 60 * 60 * 24))) : 0;

    lossPostMortem = {
      opportunityId: `OPP-${raw.id}`,
      title: raw.roof_type ? `${raw.roof_type} Project Scope` : 'Roof Replacement Opportunity',
      proposedValue: Number(raw.latest_estimate_total || raw.lead_estimated_value || 0),
      lossReason: lostReason,
      lossReasonKey: 'competitor_price',
      lostDate: updatedDate ? updatedDate.toLocaleDateString() : 'Recently',
      daysAgo,
      autopsyNotes: raw.notes || 'Homeowner chose an alternate proposal or postponed work.',
      riskVulnerabilities: [lostReason],
      winBackDate: 'Next 30 Days',
      winBackStrategy: 'Re-engage homeowner with updated pricing or warranty incentives.',
      canReactivate: true,
    };
  }

  // Invoices & Billing Summary
  const invoiceList: ClientInvoice[] = invoices.map((inv) => {
    const rawLines = Array.isArray(inv.line_items) ? inv.line_items : [];
    const invAmount = Number(inv.amount || 0);
    const payments = Array.isArray(inv.payments) ? inv.payments : [];
    const paidSum = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const balance =
      inv.balance !== undefined && inv.balance !== null
        ? Number(inv.balance)
        : Math.max(0, invAmount - paidSum);
    const resolvedStatus: ClientInvoice['status'] =
      (inv.status && ['sent', 'draft'].includes(inv.status)
        ? 'pending'
        : (inv.status as ClientInvoice['status'])) || (balance <= 0 ? 'paid' : 'pending');

    return {
      id: String(inv.id),
      invoiceNumber: inv.invoice_number || `INV-${inv.id}`,
      date: inv.created_at
        ? new Date(inv.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : 'Recent',
      dueDate: inv.due_date
        ? new Date(inv.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : undefined,
      amount: invAmount,
      balance,
      status: resolvedStatus,
      description: inv.milestone_name || inv.description || 'Roofing Materials & Labor',
      milestoneName: inv.milestone_name || 'Roofing Scope & Services',
      jobNumber: inv.job_number,
      paymentTerms: inv.payment_terms || 'Due Upon Receipt',
      notes: inv.notes,
      pdfUrl: inv.pdf_url,
      sentAt: inv.sent_at,
      sentToEmail: inv.sent_to_email,
      lineItems: rawLines,
      payments,
    };
  });

  const totalBilled = raw.total_billed ?? invoiceList.reduce((sum, i) => sum + i.amount, 0);
  const computedPaidFromInvoices = invoiceList.reduce(
    (sum, i) => sum + Math.max(0, i.amount - (i.balance ?? i.amount)),
    0
  );
  const totalPaid = raw.total_paid ?? raw.total_revenue ?? computedPaidFromInvoices;
  const balanceDue = raw.balance_due ?? Math.max(0, totalBilled - totalPaid);

  const billingSummary: BillingSummary = {
    totalBilled,
    collectedCash: totalPaid,
    pendingDeposit: balanceDue,
    invoicesOnFileCount: invoiceList.length,
    paymentHealthStatus: balanceDue > 0 ? 'deposit_pending' : invoiceList.length === 0 ? 'no_billing_archived' : 'current_and_paid',
    paymentHealthMessage: balanceDue > 0 ? `$${balanceDue.toLocaleString()} Balance Pending` : invoiceList.length === 0 ? 'No active invoices on file' : 'All Accounts Current & Settled',
    invoices: invoiceList,
  };

  // Warranty Summary
  const certificates: WarrantyCertificate[] = warranties.map((w) => {
    const certificateNumber = w.warranty_number || w.certificate_number || `RUP-CERT-${raw.id}`;
    const provider = w.manufacturer || w.provider || 'Rise Up Roofing & Construction';
    const inferredYears =
      w.template_key === 'workmanship_10'
        ? 10
        : w.template_key === 'combined_30_10' || w.template_key === 'material_30' || (w.warranty_type || '').includes('30-Year')
        ? 30
        : 50;
    const durationYears = Number(w.workmanship_years ?? w.materials_years ?? w.duration_years ?? inferredYears);
    const coverageDetails = w.coverage_summary || w.coverage_details || 'Labor & Materials Coverage';
    const expiresAt = w.expiration_date || w.expires_at || 'Active';
    return {
      id: String(w.id),
      type: w.warranty_type || '30-Year Material + 10-Year Workmanship Warranty',
      certNumber: certificateNumber,
      certificateNumber,
      issuer: provider,
      provider,
      termYears: durationYears,
      durationYears,
      coverage: coverageDetails,
      coverageDetails,
      validUntil: expiresAt,
      expiresAt,
      startDate: w.start_date,
      templateKey: w.template_key || 'combined_30_10',
      projectTitle: w.project_title,
      materialSubtitle: w.material_subtitle,
      representativeName: w.representative_name,
      representativeEmail: w.representative_email,
      signatureType: w.signature_type === 'drawn' ? 'drawn' : 'typed',
      signatureData: w.signature_data || null,
      pdfUrl: w.pdf_url,
      sentAt: w.sent_at,
      sentToEmail: w.sent_to_email,
    };
  });

  const inspectionPhotos = ((detail?.inspection_photos || []) as RawInspectionPhoto[]).map((p) => ({
    id: String(p.id),
    title: p.title || 'Inspection Photo',
    url: p.url,
    severity: p.severity || 'Inspected',
    createdAt: p.createdAt,
  }));

  const warrantySummary: WarrantySummary = {
    warrantiesCount: certificates.length,
    hasCertificate: certificates.length > 0,
    statusText: certificates.length > 0 ? 'Active Protection Certificate' : 'No warranty certificate issued yet',
    certificates,
    inspectionPhotos,
  };

  // Tasks
  const clientTasks: ClientTask[] = tasks.map((t) => ({
    id: String(t.id),
    title: t.title || 'Task Reminder',
    description: t.description ?? undefined,
    dueDate: t.due_at ? new Date(t.due_at).toLocaleDateString() : 'Upcoming',
    completed: Boolean(t.completed_at),
    assignedTo: t.assigned_to_name || t.assigned_to || repName,
    assignedToUserId: t.assigned_to_user_id != null ? Number(t.assigned_to_user_id) : undefined,
    createdByUserId: t.created_by_user_id != null ? Number(t.created_by_user_id) : undefined,
    priority: (t.priority === 'normal' ? 'medium' : t.priority || 'medium') as 'high' | 'medium' | 'low',
    isWinBackTask: Boolean(
      t.event_type === 'win_back' || /win[-\s]?back/i.test(String(t.title || ''))
    ),
  }));

  // Timeline Events
  const timeline: TimelineEvent[] = activities.map((act) => ({
    id: String(act.id),
    type: (act.activity_type || 'note') as TimelineEvent['type'],
    title: act.title || 'Activity Logged',
    date: act.created_at ? new Date(act.created_at).toLocaleString() : 'Recently',
    author: act.user_name || act.performed_by || 'Staff',
    details: act.description || '',
    sentiment: act.metadata?.sentiment || 'neutral',
  }));

  // Estimates / Quotes
  const quotes: ClientQuote[] = estimates.map((est) => ({
    id: String(est.id),
    quoteNumber: est.estimate_number || `EST-${est.id}`,
    title: est.title || (est.service_type ? `${est.service_type} Estimate` : 'Roof Replacement Estimate'),
    amount: Number(est.total || 0),
    status: est.status || 'sent',
    date: est.created_at ? new Date(est.created_at).toLocaleDateString() : 'Recently',
  }));

  // Media (Photos & Videos)
  const rawDocuments = (detail?.documents || detail?.media || raw.documents || raw.media || []) as RawDocumentRecord[];
  const mediaList: ClientMediaItem[] = rawDocuments.map((doc) => {
    const url = doc.file_url || doc.url || '';
    const name = doc.name || 'Media File';
    const fileType = doc.file_type || '';
    const isVideo =
      doc.doc_type === 'video' ||
      fileType.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(name) ||
      /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(url);

    const rawSize = Number(doc.file_size);
    let formattedSize = '';
    if (!isNaN(rawSize) && rawSize > 0) {
      if (rawSize >= 1048576) {
        formattedSize = `${(rawSize / 1048576).toFixed(1)} MB`;
      } else if (rawSize >= 1024) {
        formattedSize = `${Math.round(rawSize / 1024)} KB`;
      } else {
        formattedSize = `${rawSize} B`;
      }
    } else if (typeof doc.file_size === 'string') {
      formattedSize = doc.file_size;
    }

    return {
      id: String(doc.id),
      name,
      url,
      fileType: fileType || (isVideo ? 'video/mp4' : 'image/jpeg'),
      fileSize: formattedSize,
      uploadedBy: doc.uploaded_by || 'Staff',
      createdAt: doc.created_at ? new Date(doc.created_at).toISOString() : new Date().toISOString(),
      mediaType: isVideo ? 'video' : 'photo',
    };
  });

  return {
    id: String(raw.id),
    name: cleanName,
    phone: raw.phone || 'No phone',
    email: raw.email || 'No email',
    address: cleanAddress,
    city: cleanCity,
    state: cleanState,
    zip: cleanZip,
    status,
    statusLabel,
    assignedRep: {
      name: repName,
      role: repRole,
      badge: 'Certified',
      avatar: raw.acquired_by_avatar || undefined,
    },
    originSource: raw.lead_source_detail || (raw.source_type === 'team_member' ? 'Sales Rep Outreach' : 'Website Inbound'),
    roofSpecs,
    activeJob,
    completedJob,
    lossPostMortem,
    billingSummary,
    warrantySummary,
    inspectionPhotos,
    media: mediaList,
    tasks: clientTasks,
    timeline,
    quotes,
    jobs,
    notes: raw.notes || '',
    createdAt: raw.created_at || '',
    updatedAt: raw.updated_at || '',
    totalRevenue: Number(raw.total_revenue || raw.total_paid || 0),
  };
}

export function roofSpecsToBackendPayload(specs: Partial<RoofSpecs>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (specs.address !== undefined) payload.address = formatStreetAddress(specs.address);
  if (specs.roofMaterial !== undefined) payload.roof_type = specs.roofMaterial;
  if (specs.roofAreaSqFt !== undefined) payload.roof_sqf = specs.roofAreaSqFt;
  if (specs.roofAgeYears !== undefined) payload.roof_age = specs.roofAgeYears;
  if (specs.stories !== undefined) {
    const { stories, property_type } = storiesToBackendPayload(String(specs.stories));
    payload.stories = stories;
    payload.property_type = property_type;
  }
  if (specs.hoaCommunity !== undefined) {
    payload.hoa = hoaToBackendBoolean(specs.hoaCommunity);
  }
  if (specs.cityZip) {
    const tokens = specs.cityZip.trim().split(/\s+/);
    const lastToken = tokens[tokens.length - 1];
    if (tokens.length > 1 && /^\d+/.test(lastToken)) {
      payload.zip = formatZipCode(lastToken);
      payload.city = formatCityName(tokens.slice(0, -1).join(' '));
    } else {
      payload.city = formatCityName(specs.cityZip.trim());
    }
  }
  return payload;
}


