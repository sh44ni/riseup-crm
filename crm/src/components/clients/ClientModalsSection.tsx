import React from 'react';
import { Client360Record, TimelineEvent, RoofSpecs } from '@/types/client360Types';
import { ClientLogModal } from '@/components/clients/ClientLogModal';
import { ClientEditContactModal, ClientContactData } from '@/components/clients/ClientEditContactModal';
import { ClientEditSpecsModal } from '@/components/clients/ClientEditSpecsModal';
import { CreateExistingClientModal } from '@/components/clients/CreateExistingClientModal';
import { CreateClientModal } from '@/components/clients/CreateClientModal';
import { MarkLeadLostModal } from '@/components/leads/MarkLeadLostModal';
import { PromptDialog } from '@/components/common/PromptDialog';
import { ClientReactivateWinBackModal } from '@/components/clients/ClientReactivateWinBackModal';
import {
  CreateClientPayload,
  CreateExistingClientPayload,
  ReactivateClientOptions,
} from '@/api/clientsApi';

interface ClientModalsSectionProps {
  currentClient: Client360Record | null;
  editingClient: Client360Record | null;
  isLogModalOpen: boolean;
  onCloseLogModal: () => void;
  onSaveActivity: (event: Omit<TimelineEvent, 'id'>) => Promise<void>;
  isEditSpecsOpen: boolean;
  onCloseEditSpecs: () => void;
  onSaveSpecs: (specs: RoofSpecs) => Promise<void>;
  isEditContactOpen: boolean;
  onCloseEditContact: () => void;
  onSaveContact: (data: ClientContactData) => Promise<void>;
  isCreateExistingModalOpen: boolean;
  onCloseCreateExistingModal: () => void;
  onSaveExistingClient: (payload: CreateExistingClientPayload) => Promise<unknown>;
  isCreateModalOpen: boolean;
  onCloseCreateModal: () => void;
  onSaveCreateClient: (payload: CreateClientPayload) => Promise<unknown>;
  showMarkLostModal: boolean;
  onCloseMarkLostModal: () => void;
  onConfirmMarkLost: (reason: string, notes?: string) => Promise<void>;
  isAddTaskDialogOpen: boolean;
  onConfirmAddTask: (title: string) => Promise<void>;
  onCloseAddTaskDialog: () => void;
  isReactivateConfirmOpen: boolean;
  reactivateModalMode?: 'reactivate' | 'win_back';
  onConfirmReactivateDeal: (options?: ReactivateClientOptions) => Promise<void>;
  onCloseReactivateConfirm: () => void;
}

export function ClientModalsSection({
  currentClient,
  editingClient,
  isLogModalOpen,
  onCloseLogModal,
  onSaveActivity,
  isEditSpecsOpen,
  onCloseEditSpecs,
  onSaveSpecs,
  isEditContactOpen,
  onCloseEditContact,
  onSaveContact,
  isCreateExistingModalOpen,
  onCloseCreateExistingModal,
  onSaveExistingClient,
  isCreateModalOpen,
  onCloseCreateModal,
  onSaveCreateClient,
  showMarkLostModal,
  onCloseMarkLostModal,
  onConfirmMarkLost,
  isAddTaskDialogOpen,
  onConfirmAddTask,
  onCloseAddTaskDialog,
  isReactivateConfirmOpen,
  reactivateModalMode = 'reactivate',
  onConfirmReactivateDeal,
  onCloseReactivateConfirm,
}: ClientModalsSectionProps) {
  const selectedClient = editingClient || currentClient;

  return (
    <>
      {currentClient && (
        <ClientLogModal
          isOpen={isLogModalOpen}
          onClose={onCloseLogModal}
          onSave={onSaveActivity}
          clientName={currentClient.name}
          isLostClient={currentClient.status === 'closed_lost'}
        />
      )}

      {selectedClient && (
        <ClientEditContactModal
          isOpen={isEditContactOpen}
          onClose={onCloseEditContact}
          clientName={selectedClient.name || ''}
          clientId={selectedClient.id}
          initialData={{
            name: selectedClient.name || '',
            email: selectedClient.email || '',
            phone: selectedClient.phone || '',
            address: selectedClient.roofSpecs?.address || selectedClient.address || '',
            city: selectedClient.city || '',
            zip: selectedClient.zip || '',
            stories: selectedClient.roofSpecs?.stories,
            hoaCommunity: selectedClient.roofSpecs?.hoaCommunity,
            roofMaterial: selectedClient.roofSpecs?.roofMaterial,
            roofAreaSqFt: selectedClient.roofSpecs?.roofAreaSqFt,
            roofAgeYears: selectedClient.roofSpecs?.roofAgeYears,
            pitch: selectedClient.roofSpecs?.pitch,
            deckingCondition: selectedClient.roofSpecs?.deckingCondition,
            dealValue: selectedClient.status === 'active_job' ? (selectedClient.activeJob?.contractValue ?? 0) : undefined,
          }}
          onSave={onSaveContact}
        />
      )}

      {selectedClient && (
        <ClientEditSpecsModal
          isOpen={isEditSpecsOpen}
          onClose={onCloseEditSpecs}
          clientName={selectedClient.name}
          specs={selectedClient.roofSpecs}
          onSave={onSaveSpecs}
        />
      )}

      {isCreateExistingModalOpen && (
        <CreateExistingClientModal
          isOpen={isCreateExistingModalOpen}
          onClose={onCloseCreateExistingModal}
          onSave={onSaveExistingClient}
        />
      )}

      {isCreateModalOpen && (
        <CreateClientModal
          isOpen={isCreateModalOpen}
          onClose={onCloseCreateModal}
          onSave={onSaveCreateClient}
        />
      )}

      {currentClient && (
        <MarkLeadLostModal
          lead={showMarkLostModal ? ({
            id: currentClient.id,
            name: currentClient.name,
            city: currentClient.city,
            value: (currentClient.roofSpecs as any)?.estimatedValue ?? 0,
          } as any) : null}
          onClose={onCloseMarkLostModal}
          onConfirm={onConfirmMarkLost}
        />
      )}

      <PromptDialog
        isOpen={isAddTaskDialogOpen}
        title="Add Task / Reminder"
        message="Enter task or reminder description for this client schedule:"
        placeholder="e.g. Follow up on shingle color selection..."
        onConfirm={onConfirmAddTask}
        onCancel={onCloseAddTaskDialog}
      />

      <ClientReactivateWinBackModal
        isOpen={isReactivateConfirmOpen}
        client={currentClient}
        initialMode={reactivateModalMode}
        onClose={onCloseReactivateConfirm}
        onConfirm={(options) => onConfirmReactivateDeal(options)}
      />
    </>
  );
}
