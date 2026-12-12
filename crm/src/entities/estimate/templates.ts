import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { EstimateTemplateDef } from '@/types/estimateContractTypes';

export function useEstimateTemplates() {
  return useQuery({
    queryKey: ['estimates', 'templates'],
    queryFn: async () => {
      const result = await api.request<{ templates: EstimateTemplateDef[] }>(
        '/admin/estimate-templates',
      );
      return result.templates;
    },
    staleTime: 60_000,
  });
}
