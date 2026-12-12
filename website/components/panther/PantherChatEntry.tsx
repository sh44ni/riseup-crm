'use client';

import { MessageSquare } from 'lucide-react';

export function PantherChatEntry() {
  return <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('riseup:open-panther', { detail: { source: 'hero-estimator' } }))} className="mb-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#0F5C8C]/25 bg-white/90 px-4 py-2 text-sm font-semibold text-[#0B1B2B] shadow-sm hover:bg-white">
    <MessageSquare size={16} className="text-[#0F5C8C]"/>
    Not sure where to start? Ask Panther
  </button>;
}
