const STORIES_PRESET_OPTIONS = ['1-story', '2-story', '3-story'] as const;
export const CUSTOM_STORIES_OPTION_VALUE = '__custom__';

export const STORIES_DROPDOWN_OPTIONS = [
  { value: '1-story', label: '1-story' },
  { value: '2-story', label: '2-story' },
  { value: '3-story', label: '3-story' },
  { value: CUSTOM_STORIES_OPTION_VALUE, label: 'Custom...' },
];

export const HOA_DROPDOWN_OPTIONS = [
  { value: 'No', label: 'No' },
  { value: 'Yes', label: 'Yes' },
];

const DEFAULT_PROPERTY_TYPES = new Set([
  'single family',
  'commercial',
  'multi-family',
  'residential',
  'townhouse',
  'condo',
  'not specified',
]);

export function normalizeStoriesValue(
  rawStories?: number | string | null,
  rawPropertyType?: string | null
): string {
  const propTrimmed = typeof rawPropertyType === 'string' ? rawPropertyType.trim() : '';
  const storiesFromProp =
    propTrimmed && !DEFAULT_PROPERTY_TYPES.has(propTrimmed.toLowerCase()) ? propTrimmed : '';

  const candidate = storiesFromProp || (rawStories != null ? String(rawStories).trim() : '');
  if (!candidate || candidate.toLowerCase() === 'not specified') {
    return '1-story';
  }

  const lower = candidate.toLowerCase().replace(/\s+/g, '');
  if (lower === '1' || lower === '1-story' || lower === '1story' || lower === '1stories') {
    return '1-story';
  }
  if (lower === '2' || lower === '2-story' || lower === '2story' || lower === '2stories') {
    return '2-story';
  }
  if (
    lower === '3' ||
    lower === '3-story' ||
    lower === '3story' ||
    lower === '3stories' ||
    lower === '3+stories' ||
    lower === '3+-story'
  ) {
    return '3-story';
  }

  if (/^\d+$/.test(candidate)) {
    return `${candidate}-story`;
  }

  return candidate;
}

export function isPresetStoriesValue(val: string): boolean {
  return (STORIES_PRESET_OPTIONS as readonly string[]).includes(val);
}

export function normalizeHoaValue(rawHoa?: boolean | string | null): 'Yes' | 'No' {
  if (typeof rawHoa === 'boolean') {
    return rawHoa ? 'Yes' : 'No';
  }
  if (typeof rawHoa === 'string') {
    const lower = rawHoa.trim().toLowerCase();
    if (lower === 'yes' || lower === 'true' || lower === '1' || lower.includes('yes')) {
      return 'Yes';
    }
  }
  return 'No';
}

export function storiesToBackendPayload(storiesStr: string): {
  stories: number;
  property_type: string;
} {
  const trimmed = storiesStr.trim() || '1-story';
  const normalized = normalizeStoriesValue(trimmed);
  const match = normalized.match(/^(\d+)/);
  const numericStories = match ? Math.max(1, parseInt(match[1], 10)) : 1;
  return {
    stories: numericStories,
    property_type: normalized,
  };
}

export function hoaToBackendBoolean(rawHoa?: boolean | string | null): boolean {
  return normalizeHoaValue(rawHoa) === 'Yes';
}
