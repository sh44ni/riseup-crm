'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { PANTHER_CONFIG } from '@/lib/panther/config';

const INVITE_KEY = 'riseup-panther-invitation-v2';
export function markPantherEngaged() {
  try { sessionStorage.setItem(INVITE_KEY, 'seen'); } catch { /* Optional preference. */ }
}

function inviteSeen() {
  try { return sessionStorage.getItem(INVITE_KEY) === 'seen'; } catch { return false; }
}

function footerVisible() {
  const footer = document.querySelector('footer');
  return Boolean(footer && footer.getBoundingClientRect().top < window.innerHeight);
}

type Props = {
  pathname: string;
  onOpen: (source: string, prompt?: string) => void;
  onTrack: (event: string, label: string) => void;
};

export function PantherLauncher({ pathname, onOpen, onTrack }: Props) {
  const [invited, setInvited] = useState(false);
  useEffect(() => {
    setInvited(false);
    onTrack('ai_chat_impression', 'Roof question launcher');
    if (pathname === '/contact' || inviteSeen()) return;
    let timer: ReturnType<typeof setTimeout>;
    const invite = () => {
      if (inviteSeen()) return;
      const active = document.activeElement;
      if (document.visibilityState !== 'visible' || footerVisible() || (active instanceof HTMLElement &&
          (active.closest('form') || active.matches('input,textarea,select,[contenteditable="true"],[role="combobox"]')))) {
        timer = setTimeout(invite, 2000);
        return;
      }
      markPantherEngaged();
      setInvited(true);
      onTrack('ai_chat_invite_shown', 'Roof help invitation');
    };
    timer = setTimeout(invite, 9000);
    return () => clearTimeout(timer);
  }, [pathname, onTrack]);

  useEffect(() => {
    if (!invited) return;
    const protectFooter = () => { if (footerVisible()) setInvited(false); };
    window.addEventListener('scroll', protectFooter, { passive: true });
    return () => window.removeEventListener('scroll', protectFooter);
  }, [invited]);

  const open = (source: string, prompt?: string) => {
    markPantherEngaged();
    onTrack('ai_chat_entry_click', source);
    onOpen(source, prompt);
  };

  return <div className="fixed bottom-[88px] right-3 z-40 w-[min(300px,calc(100vw-24px))] md:bottom-6 md:right-6">
    {invited && <aside aria-label="Roofing chat invitation" data-testid="panther-invitation" className="mb-3 rounded-2xl border border-[#C8DDF0] bg-white p-4 text-[#0B1B2B] shadow-[0_16px_48px_-14px_rgba(11,27,43,0.4)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F5C8C]">Meet your roof guide</p>
        <button type="button" aria-label="Dismiss chat invitation" onClick={() => { setInvited(false); onTrack('ai_chat_invite_dismiss', 'Roof help invitation'); }} className="-mr-2 -mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#3D566E] hover:bg-[#F4F9FC]"><X size={16}/></button>
      </div>
      <h2 className="text-lg font-extrabold leading-tight">Need help with your roof?</h2>
      <p className="mt-2 hidden text-sm leading-relaxed text-[#3D566E] sm:block">Panther is Rise Up’s AI roofing assistant. Ask about a leak, explore roof costs, or share a roof photo.</p>
      <p className="mt-2 text-sm leading-relaxed text-[#3D566E] sm:hidden">AI help with leaks, roof costs &amp; roof photos.</p>
      <button type="button" onClick={() => open('invitation-question')} className="mt-3 hidden min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B1B2B] px-3 py-2.5 text-sm font-bold text-white hover:bg-[#15354E] sm:flex"><MessageSquare size={16}/>Ask a roof question</button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => open('invitation-cost', PANTHER_CONFIG.starterChips[0].prompt)} className="min-h-10 rounded-xl border border-[#C8DDF0] bg-[#F4F9FC] px-2 py-2 text-xs font-semibold hover:bg-[#E8F1F8]">Roof costs</button>
        <button type="button" onClick={() => open('invitation-leak', PANTHER_CONFIG.starterChips[1].prompt)} className="min-h-10 rounded-xl border border-[#C8DDF0] bg-[#F4F9FC] px-2 py-2 text-xs font-semibold hover:bg-[#E8F1F8]">Leak help</button>
      </div>
    </aside>}
    <button type="button" onClick={() => open('floating-launcher')} aria-label={`Open ${PANTHER_CONFIG.brandName} chat assistant`} aria-haspopup="dialog" data-testid="panther-launcher" className="flex min-h-[72px] w-full items-center gap-2.5 rounded-2xl border border-[#0F5C8C]/25 bg-white p-2 text-[#0B1B2B] shadow-[0_12px_36px_-8px_rgba(11,27,43,0.38)] transition-colors hover:border-[#0F5C8C] hover:bg-[#F4F9FC] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5C8C]">
      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#FFC700] bg-[#E8F1F8]">
        <picture><source srcSet={PANTHER_CONFIG.avatar.avif128} type="image/avif"/><img src={PANTHER_CONFIG.avatar.webp128} alt={PANTHER_CONFIG.avatar.alt} width={56} height={56} className="h-full w-full object-cover"/></picture>
      </span>
      <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-extrabold leading-tight">Roof question?<br/>Ask Panther.</span><span className="mt-1 block text-[11px] font-medium text-[#3D566E]">AI roofing assistant</span></span>
      <span className="rounded-xl bg-[#E5392B] px-3 py-2.5 text-xs font-bold text-white">Chat</span>
    </button>
  </div>;
}
