import type { AiEvent } from './studio.types';

const LABELS: Partial<Record<string, [string, string]>> = {
  assistant: ['Understanding your request', 'Request reviewed'],
  guide_page: ['Preparing the next step', 'Page guidance updated'],
  read_document: ['Reading proposal details', 'Proposal details read'],
  list_layouts: ['Checking page layouts', 'Page layouts checked'],
  search_catalog: ['Checking approved services and policies', 'Company catalog checked'],
  read_catalog_entry: ['Reading the selected catalog entry', 'Selected catalog entry read'],
  inspect_images: ['Reviewing uploaded images', 'Uploaded images reviewed'],
  propose_edits: ['Preparing requested changes', 'Requested changes prepared'],
  compose_pages: ['Arranging document pages', 'Document pages arranged'],
  validate_proposal: ['Checking scope and pricing', 'Scope and pricing checked'],
  finish_response: ['Preparing your update', 'Update prepared'],
};
export function describeAiEvent(event: AiEvent): string {
  if (event.status === 'rejected') return 'A requested change needs adjustment';
  return LABELS[event.tool]?.[event.status === 'completed' ? 1 : 0] ?? 'Working on the proposal';
}
