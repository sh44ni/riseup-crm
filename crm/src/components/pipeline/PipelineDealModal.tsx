import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FileText } from 'lucide-react';
import { ContractWizardShell } from '@/components/contracts/wizard/ContractWizardShell';
import { ClaimLeadModal } from './ClaimLeadModal';
import { ReassignLeadModal } from './ReassignLeadModal';
import { ClientEditContactModal } from '@/components/clients/ClientEditContactModal';
import { normalizeStoriesValue, normalizeHoaValue } from '@/utils/propertySpecsUtils';
import { useAuth } from '@/context/AuthContext';
import { DealModalHeader } from './deal-modal/DealModalHeader';
import { DealSummaryTab } from './deal-modal/DealSummaryTab';
import { DealTimelineTab } from './deal-modal/DealTimelineTab';
import { DealNotesTab } from './deal-modal/DealNotesTab';
import { usePipelineDealData } from './deal-modal/usePipelineDealData';
import { ModalDeal, STAGE_TITLES, DEFAULT_BADGE_CLASS, formatRelativeTime } from './deal-modal/types';
import type { PipelineStageId } from './pipelineTypes';

export interface PipelineDealModalProps {
  deal: ModalDeal | null;
  isOpen: boolean;
  onClose: () => void;
  getServiceBadgeClass?: (color?: string) => string;
  onAdvanceStage?: (dealId: string, nextStage: PipelineStageId) => void;
  onUpdateDeal?: (updatedDeal: never) => void;
}

const TABS: Array<{ id: 'details' | 'timeline' | 'notes'; label: string }> = [
  { id: 'details', label: 'Lead Overview' },
  { id: 'timeline', label: 'Schedule & Activity' },
  { id: 'notes', label: 'Field Notes' },
];

export function PipelineDealModal({
  deal,
  isOpen,
  onClose,
  getServiceBadgeClass = DEFAULT_BADGE_CLASS,
  onAdvanceStage: _onAdvanceStage,
  onUpdateDeal,
}: PipelineDealModalProps) {
  const { can, isOwner } = useAuth();
  const canViewFinances = can('finances.view');
  const canClaimLead = isOwner || can('leads.claim');
  const canReassignLead = isOwner || can('leads.reassign');

  const [activeTab, setActiveTab] = useState<'details' | 'timeline' | 'notes'>('details');
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [isEditContactOpen, setIsEditContactOpen] = useState(false);
  const [showContractBuilder, setShowContractBuilder] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('details');
      if (scrollBodyRef.current) {
        scrollBodyRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, deal?.id]);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const {
    leadDetail, resolvedClientId, activities, isLoadingDetails, notes, isClaiming,
    localContact, fetchLeadData, handleClaim, handleSaveContact, handleSaveSpecs,
    handleUpdateDealValue, handleUpdateSqft, handleScheduleAppointment,
    handleCancelAppointment, handleLogTouchpoint, handleAddNote, handleEditNote,
  } = usePipelineDealData(deal, isOpen, onUpdateDeal);

  if (!isOpen || !deal) return null;

  const rawDeal = deal as unknown as Record<string, unknown>;
  const displayName = localContact.name || leadDetail?.full_name || ('customerName' in deal ? deal.customerName : undefined) || deal.name;
  const displayPhone = localContact.phone || leadDetail?.phone || deal.phone || '';
  const displayEmail = localContact.email || leadDetail?.email || deal.email || '';
  const displayAddress = localContact.address || leadDetail?.address || deal.address || '';
  const rawCity = (localContact.city || leadDetail?.city || deal.city || 'Oceanside').trim();
  const displayCity = rawCity.replace(/,\s*CA$/i, '').trim() || 'Oceanside';
  const displayZip = localContact.zip || leadDetail?.zip || deal.zip || '';
  const displayLocation = displayCity ? `${displayCity}, CA` : (deal.location || 'Oceanside, CA').replace(/,\s*CA,\s*CA$/i, ', CA');
  const displayService = leadDetail?.service_type || deal.service || 'Roofing';
  const displayId = String(deal.id);
  const displayStories = localContact.stories || normalizeStoriesValue(
    leadDetail?.stories ?? (rawDeal.stories as string | number | null | undefined),
    leadDetail?.property_type ?? (rawDeal.propertyType as string | undefined) ?? (rawDeal.property_type as string | undefined)
  );
  const displayHoaCommunity = localContact.hoaCommunity || normalizeHoaValue(
    leadDetail?.hoa ?? (rawDeal.hoaCommunity as string | undefined) ?? (rawDeal.hoa as boolean | string | undefined)
  );
  const displayRoofType = localContact.roofType || leadDetail?.roof_type || (rawDeal.roofType as string | undefined) || (rawDeal.roof_type as string | undefined) || 'Not specified';
  const displayRoofAge = localContact.roofAge || (leadDetail?.roof_age != null && Number(leadDetail.roof_age) > 0 ? `${leadDetail.roof_age} Years` : 'Not specified');

  const displayStageKey = (leadDetail?.granular_stage || leadDetail?.pipeline_stage || deal.stageId || 'cold_lead').toLowerCase();
  const displayStageTitle = STAGE_TITLES[displayStageKey] || STAGE_TITLES[leadDetail?.pipeline_stage || ''] || deal.stageTitle || 'Active Deal';
  const stagePillClass = deal.stagePillClass || 'bg-sky-500/15 border-sky-500/30 text-sky-700';

  const rawScheduledAt = leadDetail?.site_visit_scheduled_at || deal.siteVisitScheduledAt;
  const scheduledDateObj = rawScheduledAt ? new Date(rawScheduledAt) : null;
  const realAppointmentDate = scheduledDateObj && !isNaN(scheduledDateObj.getTime())
    ? scheduledDateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : null;
  const realAppointmentTime = scheduledDateObj && !isNaN(scheduledDateObj.getTime())
    ? scheduledDateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    : null;

  const isUnassigned = !deal.assignedToUserId || deal.estimator?.name === 'Unassigned' || (leadDetail && !leadDetail.assigned_to_user_id);
  const latestMoveActivity = activities.find((a) => a.activity_type === 'stage_changed');
  const displayRelativeTime = formatRelativeTime(leadDetail?.updated_at || leadDetail?.created_at);
  const effectiveClientId = resolvedClientId || deal.clientId || deal.client_id || leadDetail?.client_id;

  return (
    <>
      {createPortal(
        <div
          onClick={onClose}
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-md modal-backdrop-enter"
        >
          {/* Ambient Caustic Light Orbs */}
          <div className="fixed top-1/4 left-1/3 w-96 h-96 bg-sky-400/20 rounded-full blur-[110px] pointer-events-none" />
          <div className="fixed bottom-1/4 right-1/3 w-80 h-80 bg-indigo-400/15 rounded-full blur-[100px] pointer-events-none" />

          <div
            className="relative w-full max-w-xl rounded-3xl modal-glass-shell modal-spring-enter p-6 space-y-4 max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white dark:via-white/25 to-transparent pointer-events-none" />

            <DealModalHeader
              displayName={displayName}
              displayLocation={displayLocation}
              displayStageTitle={displayStageTitle}
              stagePillClass={stagePillClass}
              displayId={displayId}
              isLoadingDetails={isLoadingDetails}
              isUnassigned={Boolean(isUnassigned)}
              canClaimLead={canClaimLead}
              isClaiming={isClaiming}
              canReassignLead={canReassignLead}
              onOpenClaimModal={() => setIsClaimModalOpen(true)}
              onOpenEditContact={() => setIsEditContactOpen(true)}
              onOpenReassignModal={() => setIsReassignModalOpen(true)}
              onClose={onClose}
            />

            <div className="flex items-center gap-1 bg-slate-900/[0.05] dark:bg-white/[0.06] p-1 rounded-xl border border-slate-900/[0.06] dark:border-white/[0.08] text-xs font-bold shrink-0">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? 'btn-alive-sheen bg-gradient-to-r from-sky-600 to-sky-500 text-white shadow-sm shadow-sky-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div ref={scrollBodyRef} className="overflow-y-auto pr-1 flex-1 space-y-4">
              {activeTab === 'details' && (
                <DealSummaryTab
                  dealId={deal.id}
                  dealName={displayName}
                  canViewFinances={canViewFinances}
                  resolvedRoofSqf={localContact.roofSqf ?? leadDetail?.roof_sqf ?? deal.roofSqf ?? deal.roof_sqf}
                  resolvedEstimateTotal={leadDetail?.estimate_total ?? deal.estimateTotal}
                  resolvedContractValue={leadDetail?.contract_value ?? deal.contractValue}
                  resolvedEstimatedValue={leadDetail?.raw_estimated_value ?? leadDetail?.estimated_value ?? deal.estimatedValue}
                  resolvedProposalSentAt={leadDetail?.proposal_sent_at ?? deal.proposalSentAt}
                  resolvedIsUploadedEstimate={leadDetail?.is_uploaded_estimate ?? deal.isUploadedEstimate}
                  resolvedEstimateTemplateKey={leadDetail?.estimate_template_key ?? deal.estimateTemplateKey}
                  resolvedIsContractSigned={Boolean(leadDetail?.is_contract_signed || leadDetail?.contract_signed_at || deal.isContractSigned)}
                  displayStageKey={displayStageKey}
                  displayService={displayService}
                  displayPhone={displayPhone}
                  displayEmail={displayEmail}
                  displayAddress={displayAddress}
                  displayCity={displayCity}
                  displayZip={displayZip}
                  displayLocation={displayLocation}
                  displayStories={displayStories}
                  displayHoaCommunity={displayHoaCommunity}
                  displayRoofType={displayRoofType}
                  displayRoofAge={displayRoofAge}
                  rawScheduledAt={rawScheduledAt}
                  realAppointmentDate={realAppointmentDate}
                  realAppointmentTime={realAppointmentTime}
                  latestMoveActivity={latestMoveActivity}
                  getServiceBadgeClass={getServiceBadgeClass}
                  serviceColor={deal.serviceColor}
                  onOpenEditContact={() => setIsEditContactOpen(true)}
                  onSaveSpecs={handleSaveSpecs}
                  onUpdateDealValue={handleUpdateDealValue}
                  onUpdateSqft={handleUpdateSqft}
                  onScheduleAppointment={handleScheduleAppointment}
                  onCancelAppointment={handleCancelAppointment}
                />
              )}
              {activeTab === 'timeline' && (
                <DealTimelineTab activities={activities} onLogTouchpoint={handleLogTouchpoint} />
              )}
              {activeTab === 'notes' && (
                <DealNotesTab notes={notes} onAddNote={handleAddNote} onEditNote={handleEditNote} />
              )}
            </div>

            {displayStageKey === 'contract_sent' && (
              <div className="px-0 pt-0 pb-1 shrink-0">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40">
                  <FileText size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    Contract Sent — Awaiting Client Signature
                  </span>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="text-[11px] text-slate-400 font-medium">
                Last modified: <strong className="text-slate-600 dark:text-slate-300">{displayRelativeTime}</strong>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-xl liquid-glass-btn text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shadow-2xs transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showContractBuilder && deal && (
        <ContractWizardShell
          contractId={null}
          onBack={() => setShowContractBuilder(false)}
          onSuccess={() => {
            setShowContractBuilder(false);
            if (onUpdateDeal) onUpdateDeal(deal as never);
          }}
          prefill={{
            leadId: String(deal.id),
            clientId: deal.clientId ? String(deal.clientId) : deal.client_id ? String(deal.client_id) : undefined,
            clientName: displayName, phone: displayPhone, email: displayEmail,
            address: displayAddress, city: displayCity, service: displayService,
            value: typeof deal.value === 'number' ? deal.value : undefined,
          }}
        />
      )}

      <ClaimLeadModal
        isOpen={isClaimModalOpen} leadId={deal.id} leadName={displayName}
        service={displayService} value={deal.value}
        location={`${displayAddress}, ${displayLocation}`}
        onClose={() => setIsClaimModalOpen(false)} onConfirm={handleClaim}
      />
      {deal && (
        <ReassignLeadModal
          isOpen={isReassignModalOpen} leadId={deal.id} leadName={displayName}
          currentAssigneeId={deal.assignedToUserId || leadDetail?.assigned_to_user_id}
          currentAssigneeName={(deal.assignedToName || deal.estimator?.name || leadDetail?.assigned_to_name) ?? undefined}
          onClose={() => setIsReassignModalOpen(false)}
          onSuccess={async () => {
            await fetchLeadData(deal.id);
            if (onUpdateDeal) onUpdateDeal(deal as never);
          }}
        />
      )}
      {isEditContactOpen && (
        <ClientEditContactModal
          isOpen={isEditContactOpen}
          onClose={() => setIsEditContactOpen(false)}
          clientName={displayName}
          clientId={effectiveClientId ?? undefined}
          initialData={{
            name: displayName, email: displayEmail, phone: displayPhone,
            address: displayAddress, city: displayCity, zip: displayZip,
            stories: displayStories, hoaCommunity: displayHoaCommunity,
            roofMaterial: displayRoofType,
            roofAreaSqFt: localContact.roofSqf ?? leadDetail?.roof_sqf ?? deal.roofSqf ?? deal.roof_sqf ?? 0,
            roofAgeYears: parseInt(displayRoofAge, 10) || 0,
          }}
          onSave={handleSaveContact}
        />
      )}
    </>
  );
}


