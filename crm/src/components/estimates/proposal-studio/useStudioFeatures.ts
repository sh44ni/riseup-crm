import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../../../shared/api/client';

export interface StudioFeatures {
  enabled: boolean;
  canCreate: boolean;
  canCreateCustomer?: boolean;
  canApproveCompany: boolean;
}

export function useStudioFeatures() {
  return useQuery({
    queryKey: ['proposal-studio', 'features'],
    queryFn: () => httpClient.request<StudioFeatures>('/admin/proposal-studio/features'),
    staleTime: 60_000,
    retry: false,
  });
}
