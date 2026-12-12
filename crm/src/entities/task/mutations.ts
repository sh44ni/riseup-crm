import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { api } from '@/lib/api';
import {
  createPersonalTaskOnBackend,
  updatePersonalTaskOnBackend,
  deletePersonalTaskOnBackend,
  bulkDeletePersonalTasksOnBackend,
  type PersonalTaskPayload,
} from '@/api/personalTasksApi';

export function useCreatePersonalTaskMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (task: PersonalTaskPayload) => createPersonalTaskOnBackend(task),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.personal() });
    },
  });
}

export function useUpdatePersonalTaskMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<PersonalTaskPayload> }) =>
      updatePersonalTaskOnBackend(id, updates),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.personal() });
    },
  });
}

export function useDeletePersonalTaskMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deletePersonalTaskOnBackend(id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.personal() });
    },
  });
}

export function useBulkDeleteOperationsTasksMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (ids: string[]) => api.bulkDeleteTasks(ids),
    onSettled: () => {
      void invalidateCrmGraph(queryClient, 'task');
    },
  });
}

export function useBulkDeletePersonalTasksMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (ids: string[]) => bulkDeletePersonalTasksOnBackend(ids),
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.personal() });
      const previous = queryClient.getQueryData<PersonalTaskPayload[] | null>(
        queryKeys.tasks.personal()
      );
      if (Array.isArray(previous)) {
        const idSet = new Set(ids);
        queryClient.setQueryData<PersonalTaskPayload[]>(
          queryKeys.tasks.personal(),
          previous.filter((t) => !idSet.has(t.id))
        );
      }
      return { previous };
    },
    onError: (_err, _ids, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.tasks.personal(), context.previous);
      }
    },
    onSettled: () => {
      void invalidateCrmGraph(queryClient, 'task');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.personal() });
    },
  });
}
