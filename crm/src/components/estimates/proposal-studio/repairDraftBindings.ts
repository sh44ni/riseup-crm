import type { ProposalDocument } from './document.types';

export function repairDraftBindings(draft: ProposalDocument): void {
  const fields = [
    ['scope', 'serviceScopeIds'],
    ['materials', 'serviceMaterialIds'],
    ['inclusions', 'serviceInclusionIds'],
    ['exclusions', 'serviceExclusionIds'],
  ] as const;
  for (const page of draft.pages) {
    const payments = new Set(draft.paymentSchedule.milestones.map((item) => item.id));
    page.paymentIds = page.paymentIds.filter((id) => payments.has(id));
    for (const [field, binding] of fields) {
      for (const [serviceId, ids] of Object.entries(page[binding])) {
        const valid = new Set(
          draft.services
            .find((service) => service.id === serviceId)
            ?.[field].map((item) => item.id),
        );
        page[binding][serviceId] = ids.filter((id) => valid.has(id));
      }
    }
    const policies = new Map(
      draft.warranties.map((policy) => [policy.id, new Set(policy.terms.map((term) => term.id))]),
    );
    for (const [policy, ids] of Object.entries(page.warrantyTermIds))
      page.warrantyTermIds[policy] = ids.filter((id) => policies.get(policy)?.has(id));
    const notes = new Set(draft.financingNotes.map((item) => item.id));
    page.financingNoteIds = page.financingNoteIds.filter((id) => notes.has(id));
    for (const [offerId, ids] of Object.entries(page.offerServiceIds)) {
      const offer = draft.offers.find((item) => item.id === offerId);
      const valid = new Set([...(offer?.serviceIds ?? []), ...(offer?.optionalServiceIds ?? [])]);
      page.offerServiceIds[offerId] = ids.filter((id) => valid.has(id));
    }
  }
  const offer = draft.offers.find((item) => item.id === draft.selection.offerId);
  draft.selection.addonServiceIds = draft.selection.addonServiceIds.filter((id) =>
    offer?.optionalServiceIds.includes(id),
  );
}
