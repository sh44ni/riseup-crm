import { api } from '@/lib/api';
import type { ReferencePhoto } from './referenceTypes';

export async function uploadReferencePhoto(
  file: File,
  fit: 'cover' | 'contain' = 'cover',
): Promise<ReferencePhoto> {
  const body = new FormData();
  body.append('file', file);
  const image = await api.request<ReferencePhoto>('/admin/estimates/upload-photo', {
    method: 'POST',
    body,
  });
  return {
    url: image.url,
    filename: file.name,
    width: image.width,
    height: image.height,
    x: 0,
    y: 0,
    zoom: 1,
    fit,
    annotations: [],
  };
}
