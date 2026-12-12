import type { ProposalDocument } from './document.types';
import type { CatalogKind, CatalogEntry } from './catalog.types';

export interface Issue {
  code: string;
  path: string;
  message: string;
}
export interface Evaluation {
  totalCents: number | null;
  offers: Array<{ offerId: string; totalCents: number | null }>;
  paymentAmountsCents: Record<string, number>;
  errors: Issue[];
}
export interface StudioSnapshot {
  sourceFiles?: Array<{
    assetId: string;
    filename: string;
    purpose: 'photo' | 'map';
    origin: string;
  }>;
  guidance?: GuidedState;
  document: ProposalDocument;
  evaluation: Evaluation;
  conversation?: ChatMessage[];
  resume?: { request: AiRequest; receipt: AiReceipt } | null;
  permissions?: { canEdit: boolean; canApproveCompany: boolean; canSend?: boolean };
  businessStatus?: string;
  accepted?: {
    revision: number;
    offerTitle: string;
    totalCents: number;
    signatureName: string;
    acceptedAt: string;
    services: { id: string; title: string }[];
    payments: { id: string; title: string; trigger: string; amountCents: number }[];
  };
}
export interface Revision {
  revision: number;
  summary: string;
  actorKind: string;
  createdAt: string;
}
export interface AiEvent {
  sequence: number;
  tool: string;
  status: 'started' | 'completed' | 'rejected';
  detail: string;
}
export interface AiReceipt {
  turnId: string;
  status: 'pending' | 'completed' | 'needs_input' | 'failed';
  revision: number | null;
  reply: string;
  questions: string[];
  events: AiEvent[];
  errorCode: string | null;
}
export interface AiRequest {
  mode?: 'edit' | 'prepare' | 'generate';
  guidedVersion?: number;
  turnId: string;
  message: string;
  expectedRevision: number;
  targetPageId: string | null;
  targetServiceId: string | null;
  targetPlacementId?: string | null;
}
export interface LayoutChoice {
  id: string;
  version: number;
  category: string;
  label: string;
  minServices: number;
  maxServices: number;
  minPhotos: number;
  maxPhotos: number;
  minOffers: number;
  maxOffers: number;
  minWarranties: number;
  maxWarranties: number;
  minPayments: number;
  maxPayments: number;
  maxFindings: number;
}
export interface UploadRequest {
  file: File;
  purpose: 'photo' | 'map';
  origin: 'property' | 'manufacturer' | 'stock';
  requestId: string;
  replacePlacementId?: string;
}
export type ManualCommand =
  | {
      action: 'catalog_service';
      reference: { id: string; version: number };
      serviceId: string;
      useCatalogPricing: boolean;
    }
  | { action: 'catalog_warranty' | 'catalog_payment'; reference: { id: string; version: number } }
  | { action: 'remove_service'; serviceId: string }
  | { action: 'remove_offer'; offerId: string; removeExclusiveServices: boolean }
  | { action: 'group_services'; serviceIds: string[]; title: string }
  | { action: 'remove_image'; placementId: string }
  | { action: 'duplicate_image'; placementId: string }
  | { action: 'remove_warranty'; warrantyId: string }
  | { action: 'move_image'; placementId: string; pageId: string; serviceId: string | null };
export interface StudioTransport {
  saveBrief?(document: ProposalDocument, brief: string, version: number): Promise<StudioSnapshot>;
  attachReference?(
    document: ProposalDocument,
    file: File,
    token: string,
    version: number,
  ): Promise<StudioSnapshot>;
  removeReference?(
    document: ProposalDocument,
    id: string,
    version: number,
  ): Promise<StudioSnapshot>;
  navigate?(
    document: ProposalDocument,
    pageId: string,
    expectedVersion: number,
  ): Promise<GuidedState>;
  catalog(kind: CatalogKind, includeDrafts?: boolean): Promise<CatalogEntry[]>;
  appendCatalog(entry: CatalogEntry, expectedVersion: number): Promise<CatalogEntry>;
  load(id: string): Promise<StudioSnapshot>;
  save(document: ProposalDocument): Promise<StudioSnapshot>;
  preview(document: ProposalDocument, pageId: string): Promise<string>;
  thumbnail(document: ProposalDocument, pageId: string): Promise<Blob>;
  revisions(id: string): Promise<Revision[]>;
  restore(id: string, revision: number, expectedRevision: number): Promise<StudioSnapshot>;
  runAi(id: string, request: AiRequest): Promise<AiReceipt>;
  pollAi(id: string, turnId: string): Promise<AiReceipt>;
  cancelAi(id: string, turnId: string): Promise<void>;
  upload(document: ProposalDocument, request: UploadRequest): Promise<StudioSnapshot>;
  command(document: ProposalDocument, command: ManualCommand): Promise<StudioSnapshot>;
  image(documentId: string, assetId: string): Promise<Blob>;
  layouts(): Promise<LayoutChoice[]>;
  exportPdf(id: string, revision: number): Promise<Blob>;
}
export interface GuidedState {
  stage?: 'preparation' | 'review';
  brief?: string;
  answers?: string[];
  missingQuestions?: string[];
  referenceSources?: Array<{ id: string; filename: string; text: string; warning: string }>;
  version: number;
  activePageId: string | null;
  proposedPageId: string | null;
  proposalReason: string;
  pageReviews: Record<string, 'draft' | 'reviewed' | 'changed'>;
  reviews: Record<string, string>;
}
export type Selection =
  | { kind: 'project' }
  | { kind: 'page' | 'service' | 'image'; id: string }
  | { kind: 'section'; id: 'details' | 'work' | 'media' | 'offers' | 'terms' | 'review' };
export type EditDocument = (edit: (draft: ProposalDocument) => void) => void;
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface ProposalStudioProps {
  initial: StudioSnapshot;
  transport: StudioTransport;
  onClose: () => void;
  canApproveCompany: boolean;
  readOnly?: boolean;
  canShare?: boolean;
}
