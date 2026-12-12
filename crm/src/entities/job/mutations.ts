import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import {
  createJob,
  updateJob,
  completeJob,
  logJobActivity,
  type CreateJobPayload,
} from '@/api/jobsApi';
import type { JobMilestone } from '@/types/jobTypes';

export function useCreateJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateJobPayload) => createJob(payload),
    onSettled: () => {
      invalidateCrmGraph(queryClient, 'job');
    },
  });
}

export function useUpdateJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateJob(id, payload),
    onSettled: (_data, _err, { id }) => {
      invalidateCrmGraph(queryClient, 'job', { jobId: id });
    },
  });
}

function useUpdateJobMilestonesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, milestones }: { id: number | string; milestones: JobMilestone[] }) =>
      updateJob(id, { milestones }),
    onSettled: (_data, _err, { id }) => {
      invalidateCrmGraph(queryClient, 'job', { jobId: id });
    },
  });
}

export interface CompleteJobVariables {
  id: number | string;
  notes?: string;
  authorName?: string;
  authorRole?: string;
}

export function useCompleteJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (vars: number | string | CompleteJobVariables) =>
      typeof vars === 'object' && vars !== null
        ? completeJob(vars.id, {
            notes: vars.notes,
            authorName: vars.authorName,
            authorRole: vars.authorRole,
          })
        : completeJob(vars),
    onSettled: (_data, _err, vars) => {
      const jobId = typeof vars === 'object' && vars !== null ? vars.id : vars;
      invalidateCrmGraph(queryClient, 'job', { jobId });
    },
  });
}

function useAddJobActivityMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number | string;
      payload: { note: string; authorName?: string; authorRole?: string };
    }) => logJobActivity(id, payload),
    onSettled: (_data, _err, { id }) => {
      invalidateCrmGraph(queryClient, 'job', { jobId: id });
    },
  });
}
