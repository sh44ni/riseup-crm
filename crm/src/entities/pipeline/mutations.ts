import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import {
  updatePipelineDealStage,
  setDealOutcome,
  toggleChecklistItem,
  logDealFollowUp,
  claimLead,
  reassignLead,
  type PipelineDealItem,
} from '@/api/pipelineApi';

export function useUpdatePipelineStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      leadId,
      newStage,
      notes,
      authorInfo,
    }: {
      leadId: string | number;
      newStage: string;
      notes?: string;
      authorInfo?: { plainNote?: string; authorName?: string; authorRole?: string };
    }) => updatePipelineDealStage(leadId, newStage, notes, authorInfo),

    // Sub-16ms instant optimistic update on pipeline deals cache
    onMutate: async ({ leadId, newStage }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.pipeline.deals() });
      await queryClient.cancelQueries({ queryKey: queryKeys.pipeline.kanban() });

      const prevDeals = queryClient.getQueryData<{ deals: PipelineDealItem[]; summary?: unknown }>(queryKeys.pipeline.deals());

      if (prevDeals?.deals) {
        const nextDeals =
          newStage === 'closed_lost' || newStage === 'lost'
            ? prevDeals.deals.filter((deal) => String(deal.id) !== String(leadId))
            : prevDeals.deals.map((deal) =>
                String(deal.id) === String(leadId)
                  ? { ...deal, stageId: newStage as PipelineDealItem['stageId'], updatedAt: new Date().toISOString() }
                  : deal
              );
        queryClient.setQueryData(queryKeys.pipeline.deals(), {
          ...prevDeals,
          deals: nextDeals,
        });
      }

      return { prevDeals };
    },

    onError: (_err, _vars, context) => {
      if (context?.prevDeals) {
        queryClient.setQueryData(queryKeys.pipeline.deals(), context.prevDeals);
      }
    },

    onSettled: (_data, _err, { leadId }) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}

function useSetDealOutcome() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      leadId,
      outcome,
      payload,
    }: {
      leadId: string | number;
      outcome: 'closed_lost' | 'closed_won' | 'future_followup';
      payload: { notes?: string; lossReason?: string; authorName?: string; authorRole?: string };
    }) => setDealOutcome(leadId, outcome, payload),

    onSettled: (_data, _err, { leadId }) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}

function useToggleChecklistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      leadId,
      itemKey,
      completed,
      stage,
    }: {
      leadId: string | number;
      itemKey: string;
      completed: boolean;
      stage?: string;
    }) => toggleChecklistItem(leadId, itemKey, completed, stage),

    onSettled: (_data, _err, { leadId }) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}

function useLogDealFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      leadId,
      payload,
    }: {
      leadId: string | number;
      payload: { method: string; notes: string; outcome?: string };
    }) => logDealFollowUp(leadId, payload),

    onSettled: (_data, _err, { leadId }) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}

export function useClaimLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (leadId: string | number) => claimLead(leadId),

    onMutate: async (leadId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.pipeline.deals() });
      const prevDeals = queryClient.getQueryData<{ deals: PipelineDealItem[]; summary?: unknown }>(queryKeys.pipeline.deals());

      if (prevDeals?.deals) {
        queryClient.setQueryData(queryKeys.pipeline.deals(), {
          ...prevDeals,
          deals: prevDeals.deals.map((deal) =>
            String(deal.id) === String(leadId)
              ? {
                  ...deal,
                  estimator: {
                    name: 'Assigned',
                    avatar: deal.estimator?.avatar || '',
                    role: deal.estimator?.role || 'Estimator',
                  },
                }
              : deal
          ),
        });
      }

      return { prevDeals };
    },

    onError: (_err, _vars, context) => {
      if (context?.prevDeals) {
        queryClient.setQueryData(queryKeys.pipeline.deals(), context.prevDeals);
      }
    },

    onSettled: (_data, _err, leadId) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}

function useReassignLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      leadId,
      newUserId,
      notes,
    }: {
      leadId: string | number;
      newUserId: number;
      notes?: string;
    }) => reassignLead(leadId, newUserId, notes),

    onSettled: (_data, _err, { leadId }) => {
      invalidateCrmGraph(queryClient, 'pipeline', { leadId });
    },
  });
}
