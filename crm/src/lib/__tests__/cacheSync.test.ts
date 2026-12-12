import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { invalidateCrmGraph, CrmGraphScope, SCOPE_QUERY_KEYS } from '../cacheSync';
import { queryKeys } from '@/lib/queryKeys';

describe('invalidateCrmGraph', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const allScopes: CrmGraphScope[] = [
    'lead',
    'client',
    'pipeline',
    'estimate',
    'contract',
    'job',
    'task',
    'calendar',
    'invoice',
    'all',
  ];

  it.each(allScopes)(
    'invalidates only the scoped CRM query keys for "%s" and never invalidates weather',
    async (scope) => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
      const expectedKeys = SCOPE_QUERY_KEYS[scope];

      await invalidateCrmGraph(queryClient, scope);

      expect(spy).toHaveBeenCalledTimes(expectedKeys.length);
      for (const key of expectedKeys) {
        expect(spy).toHaveBeenCalledWith({ queryKey: key });
      }
      expect(spy).not.toHaveBeenCalledWith({ queryKey: queryKeys.calendar.weather() });
      expect(spy).not.toHaveBeenCalledWith({ queryKey: queryKeys.calendar.all() });
    }
  );

  it('defaults to "all" scope when scope parameter is omitted', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
    const expectedKeys = SCOPE_QUERY_KEYS.all;

    await invalidateCrmGraph(queryClient);

    expect(spy).toHaveBeenCalledTimes(expectedKeys.length);
    for (const key of expectedKeys) {
      expect(spy).toHaveBeenCalledWith({ queryKey: key });
    }
  });

  it('invalidates granular client detail and profile360 keys when clientId is provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'client', { clientId: 42 });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.client.length + 2);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.clients.detail(42) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.clients.profile360(42) });
  });

  it('invalidates granular lead detail, activities, and contract-by-lead keys when leadId is provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'lead', { leadId: '108' });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.lead.length + 4);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.leads.detail('108') });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.leads.activities('108') });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['contracts', 'by-lead', '108'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['contracts', 'draft-by-lead', '108'] });
  });

  it('invalidates granular job detail and activities keys when jobId is provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'job', { jobId: 77 });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.job.length + 2);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.jobs.detail(77) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.jobs.activities(77) });
  });

  it('invalidates granular estimate detail key when estimateId is provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'estimate', { estimateId: 301 });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.estimate.length + 1);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.estimates.detail(301) });
  });

  it('invalidates granular contract detail key when contractId is provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'contract', { contractId: 509 });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.contract.length + 1);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.contracts.detail(509) });
  });

  it('invalidates all granular keys simultaneously when all IDs are provided', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'all', {
      clientId: 11,
      leadId: 22,
      jobId: 33,
      estimateId: 44,
      contractId: 55,
    });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.all.length + 10);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.clients.detail(11) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.clients.profile360(11) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.leads.detail(22) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.leads.activities(22) });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['contracts', 'by-lead', '22'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['contracts', 'draft-by-lead', '22'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.jobs.detail(33) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.jobs.activities(33) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.estimates.detail(44) });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.contracts.detail(55) });
  });

  it('ignores empty string, null, and undefined granular IDs', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateCrmGraph(queryClient, 'pipeline', {
      clientId: '',
      leadId: null,
      jobId: undefined,
      estimateId: '',
      contractId: null,
    });

    expect(spy).toHaveBeenCalledTimes(SCOPE_QUERY_KEYS.pipeline.length);
  });
});
