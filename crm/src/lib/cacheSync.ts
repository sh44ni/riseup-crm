import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Declarative cross-entity React Query cache synchronization.
 * Ensures any mutation to a Lead, Deal, Client, Estimate, Contract, Job,
 * Task, Calendar Event, or Invoice invalidates all connected entity query keys.
 */
export type CrmGraphScope =
  | 'lead'
  | 'client'
  | 'pipeline'
  | 'estimate'
  | 'contract'
  | 'job'
  | 'task'
  | 'calendar'
  | 'invoice'
  | 'all';

export const SCOPE_QUERY_KEYS: Record<CrmGraphScope, ReadonlyArray<readonly unknown[]>> = {
  lead: [
    queryKeys.pipeline.all(),
    queryKeys.leads.all(),
    queryKeys.clients.all(),
    queryKeys.dashboard.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.tasks.all(),
    queryKeys.reports.all(),
  ],
  pipeline: [
    queryKeys.pipeline.all(),
    queryKeys.leads.all(),
    queryKeys.clients.all(),
    queryKeys.dashboard.all(),
    queryKeys.jobs.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.tasks.all(),
    queryKeys.reports.all(),
  ],
  client: [
    queryKeys.clients.all(),
    queryKeys.leads.all(),
    queryKeys.pipeline.all(),
    queryKeys.dashboard.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.tasks.all(),
    queryKeys.reports.all(),
  ],
  estimate: [
    queryKeys.estimates.all(),
    queryKeys.leads.all(),
    queryKeys.clients.all(),
    queryKeys.pipeline.all(),
    queryKeys.dashboard.all(),
    queryKeys.reports.all(),
  ],
  contract: [
    queryKeys.contracts.all(),
    queryKeys.leads.all(),
    queryKeys.clients.all(),
    queryKeys.pipeline.all(),
    queryKeys.jobs.all(),
    queryKeys.dashboard.all(),
    queryKeys.reports.all(),
  ],
  job: [
    queryKeys.jobs.all(),
    queryKeys.clients.all(),
    queryKeys.pipeline.all(),
    queryKeys.dashboard.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.reports.all(),
  ],
  task: [
    queryKeys.tasks.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.clients.all(),
    queryKeys.dashboard.all(),
  ],
  calendar: [
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.tasks.all(),
    queryKeys.dashboard.all(),
  ],
  invoice: [
    queryKeys.clients.all(),
    queryKeys.jobs.all(),
    queryKeys.dashboard.all(),
    queryKeys.reports.all(),
  ],
  all: [
    queryKeys.pipeline.all(),
    queryKeys.leads.all(),
    queryKeys.clients.all(),
    queryKeys.dashboard.all(),
    queryKeys.jobs.all(),
    queryKeys.estimates.all(),
    queryKeys.contracts.all(),
    ['calendar', 'events'] as const,
    queryKeys.calendar.stats(),
    queryKeys.tasks.all(),
    queryKeys.reports.all(),
  ],
};

export function invalidateCrmGraph(
  queryClient: QueryClient,
  scope: CrmGraphScope = 'all',
  ids?: {
    clientId?: number | string | null;
    leadId?: number | string | null;
    jobId?: number | string | null;
    estimateId?: number | string | null;
    contractId?: number | string | null;
  }
): Promise<void[]> {
  const keys = SCOPE_QUERY_KEYS[scope] || SCOPE_QUERY_KEYS.all;
  const promises: Array<Promise<void>> = keys.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey })
  );

  if (ids?.clientId !== undefined && ids?.clientId !== null && ids?.clientId !== '') {
    promises.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.clients.detail(ids.clientId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.clients.profile360(ids.clientId) })
    );
  }

  if (ids?.leadId !== undefined && ids?.leadId !== null && ids?.leadId !== '') {
    promises.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.detail(ids.leadId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.leads.activities(ids.leadId) }),
      queryClient.invalidateQueries({ queryKey: ['contracts', 'by-lead', String(ids.leadId)] }),
      queryClient.invalidateQueries({ queryKey: ['contracts', 'draft-by-lead', String(ids.leadId)] })
    );
  }

  if (ids?.jobId !== undefined && ids?.jobId !== null && ids?.jobId !== '') {
    promises.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.jobs.detail(ids.jobId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.jobs.activities(ids.jobId) })
    );
  }

  if (ids?.estimateId !== undefined && ids?.estimateId !== null && ids?.estimateId !== '') {
    promises.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.estimates.detail(ids.estimateId) })
    );
  }

  if (ids?.contractId !== undefined && ids?.contractId !== null && ids?.contractId !== '') {
    promises.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts.detail(ids.contractId) })
    );
  }

  return Promise.all(promises);
}
