import type { JsonValue, ReferenceProposal } from './referenceTypes';

/** Keep entered values and uploaded assets when draft layout metadata gains new frames. */
export function mergeReferenceDraft(
  defaults: ReferenceProposal,
  saved?: ReferenceProposal,
): ReferenceProposal {
  if (!saved) return defaults;
  return {
    ...defaults,
    ...saved,
    company: { ...defaults.company, ...saved.company },
    content: { ...defaults.content, ...saved.content },
    photos: { ...defaults.photos, ...saved.photos },
    captions: { ...defaults.captions, ...saved.captions },
    branding: { ...defaults.branding, ...saved.branding },
    services: defaults.services.map((value, index) => {
      const standard = value as Record<string, JsonValue>;
      const existing = saved.services[index] as Record<string, JsonValue> | undefined;
      return {
        ...standard,
        ...existing,
        id: standard.id,
        photoSlot: standard.photoSlot,
        productSlot: standard.productSlot ?? null,
        secondaryProductSlot: standard.secondaryProductSlot ?? null,
      };
    }),
  };
}
