import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import {
  createClient,
  createExistingClient,
  updateClient,
  archiveClient,
  addClientActivity,
  markClientLostApi,
  reactivateClientApi,
  uploadClientMedia,
  deleteClientMedia,
  type CreateClientPayload,
  type CreateExistingClientPayload,
  type ClientActivityPayload,
  type ReactivateClientOptions,
} from '@/api/clientsApi';

export function useCreateClientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateClientPayload) => createClient(payload),
    onSettled: () => {
      invalidateCrmGraph(queryClient, 'client');
    },
  });
}

export function useCreateExistingClientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateExistingClientPayload) => createExistingClient(payload),
    onSettled: () => {
      invalidateCrmGraph(queryClient, 'client');
    },
  });
}

export function useUpdateClientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ clientId, payload }: { clientId: number | string; payload: Record<string, unknown> }) =>
      updateClient(clientId, payload),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

function useArchiveClientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (clientId: number | string) => archiveClient(clientId),
    onSettled: (_data, _err, clientId) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

export function useAddClientActivityMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      payload,
    }: {
      clientId: number | string;
      payload: ClientActivityPayload;
    }) => addClientActivity(clientId, payload),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

export function useMarkClientLostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      lostReason,
      lostNotes,
    }: {
      clientId: number | string;
      lostReason: string;
      lostNotes?: string;
    }) => markClientLostApi(clientId, lostReason, lostNotes),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

export function useReactivateClientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      options,
    }: {
      clientId: number | string;
      options?: ReactivateClientOptions;
    }) => reactivateClientApi(clientId, options),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

export function useUploadClientMediaMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      files,
    }: {
      clientId: number | string;
      files: File[];
    }) => uploadClientMedia(clientId, files),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}

export function useDeleteClientMediaMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      mediaId,
    }: {
      clientId: number | string;
      mediaId: number | string;
    }) => deleteClientMedia(clientId, mediaId),
    onSettled: (_data, _err, { clientId }) => {
      invalidateCrmGraph(queryClient, 'client', { clientId });
    },
  });
}
