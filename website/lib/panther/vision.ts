export const MAX_PANTHER_IMAGES = 3;
export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_LONG_EDGE_PX = 1568;
export const MAX_ENCODED_BYTES = 900 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface PantherVisionAttachment {
  id: string;
  name: string;
  mediaType: AllowedImageMime;
  base64Data: string;
  previewDataUrl: string;
  width: number;
  height: number;
  byteSize: number;
}

export interface IncomingVisionImage {
  mediaType: AllowedImageMime;
  base64Data: string;
  name?: string;
}

export function isAllowedImageMime(mime: string): mime is AllowedImageMime {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
}

export function validateRawImageMeta(file: { type: string; size: number; name?: string }):
  | { ok: true }
  | { ok: false; error: string } {
  if (!isAllowedImageMime(file.type)) {
    return {
      ok: false,
      error: 'Please upload a JPEG, PNG, or WebP photo of your roof or ceiling.',
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Selected image file appears empty.' };
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Photo is larger than 10 MB. Please choose a smaller image.',
    };
  }
  return { ok: true };
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = MAX_LONG_EDGE_PX,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function validateIncomingImagePayload(
  raw: unknown,
): { ok: true; image: IncomingVisionImage } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Malformed image attachment.' };
  }
  const obj = raw as Record<string, unknown>;
  const mediaType = typeof obj.mediaType === 'string' ? obj.mediaType.trim() : '';
  const base64Data = typeof obj.base64Data === 'string' ? obj.base64Data.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.slice(0, 80) : undefined;

  if (!isAllowedImageMime(mediaType)) {
    return { ok: false, error: 'Unsupported image format. Use JPEG, PNG, or WebP.' };
  }
  if (!base64Data || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
    return { ok: false, error: 'Invalid base64 image encoding.' };
  }
  const bytes = estimateBase64Bytes(base64Data);
  if (bytes <= 0 || bytes > MAX_ENCODED_BYTES + 128 * 1024) {
    return { ok: false, error: 'Compressed image exceeds 900 KB limit.' };
  }
  return { ok: true, image: { mediaType, base64Data, name } };
}

function loadBitmapFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: AllowedImageMime,
  quality: number,
): string {
  const dataUrl = canvas.toDataURL(mime, quality);
  // If browser fell back to PNG for webp, detect actual header
  return dataUrl;
}

/**
 * Downscales an image to <=1568px on the long edge and re-encodes via canvas,
 * stripping EXIF/GPS location tags before upload.
 */
export async function prepareVisionImage(file: File): Promise<PantherVisionAttachment> {
  const check = validateRawImageMeta(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const img = await loadBitmapFromFile(file);
  const { width, height } = computeScaledDimensions(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let targetMime: AllowedImageMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
  let dataUrl = encodeCanvas(canvas, targetMime, 0.84);
  if (!dataUrl.startsWith(`data:${targetMime};base64,`)) {
    targetMime = 'image/jpeg';
    dataUrl = encodeCanvas(canvas, targetMime, 0.84);
  }

  let base64Data = dataUrl.split(',')[1] || '';
  if (estimateBase64Bytes(base64Data) > MAX_ENCODED_BYTES) {
    dataUrl = encodeCanvas(canvas, 'image/jpeg', 0.72);
    targetMime = 'image/jpeg';
    base64Data = dataUrl.split(',')[1] || '';
  }

  const byteSize = estimateBase64Bytes(base64Data);
  if (byteSize > MAX_ENCODED_BYTES) {
    throw new Error('Photo remained over 900 KB after compression. Try a closer crop.');
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name || 'roof-photo.jpg',
    mediaType: targetMime,
    base64Data,
    previewDataUrl: dataUrl,
    width,
    height,
    byteSize,
  };
}
