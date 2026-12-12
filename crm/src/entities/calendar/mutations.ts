import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import {
  createCalendarEventOnBackend,
  updateCalendarEventOnBackend,
  deleteCalendarEventOnBackend,
  toggleTaskComplete,
} from '@/api/calendarApi';
import type { TeamOperationEvent } from '@/types/calendarTypes';

export function useCreateCalendarEventMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (event: TeamOperationEvent) => createCalendarEventOnBackend(event),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all() });
    },
  });
}

export function useUpdateCalendarEventMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<TeamOperationEvent> }) =>
      updateCalendarEventOnBackend(id, updates),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all() });
    },
  });
}

export function useToggleCalendarTaskMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      toggleTaskComplete(id, completed),

    // Sub-16ms instant checkmark toggle
    onMutate: async ({ id, completed }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.calendar.all() });
      const prevQueries = queryClient.getQueriesData<TeamOperationEvent[]>({
        queryKey: ['calendar', 'events'],
      });

      queryClient.setQueriesData<TeamOperationEvent[]>(
        { queryKey: ['calendar', 'events'] },
        (old) =>
          old
            ? old.map((evt) =>
                String(evt.id) === String(id)
                  ? { ...evt, completed, status: completed ? 'completed' : 'scheduled' }
                  : evt
              )
            : old
      );

      return { prevQueries };
    },

    onError: (_err, _vars, context) => {
      if (context?.prevQueries) {
        for (const [queryKey, data] of context.prevQueries) {
          queryClient.setQueryData(queryKey, data);
        }
      }
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all() });
    },
  });
}

export function useDeleteCalendarEventMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteCalendarEventOnBackend(id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all() });
    },
  });
}
