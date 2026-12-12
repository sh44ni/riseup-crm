'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle2, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { stripChatMarkdown } from '@/lib/panther/anthropic';
import { PANTHER_CONFIG } from '@/lib/panther/config';
import type { PantherVisionSummary } from '@/lib/panther/anthropic';
import type { PantherBallparkCard, PantherLeadCapturedResult } from '@/lib/panther/tools';
import { PHONE_HREF, PHONE_NUMBER } from '@/lib/utils';

export interface UiPantherMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreviews?: string[];
  ballparkCard?: PantherBallparkCard | null;
  visionSummary?: PantherVisionSummary | null;
  leadCaptured?: PantherLeadCapturedResult | null;
  requestReceived?: { submissionId: string } | null;
}

interface PantherMessageListProps {
  messages: UiPantherMessage[];
  isLoading: boolean;
  onQuickPrompt: (prompt: string, opensFilePicker?: boolean) => void;
  onOpenLeadForm: (ballpark?: PantherBallparkCard | null) => void;
}

const URGENCY_LABEL: Record<PantherVisionSummary['urgency'], string> = {
  emergency: 'Emergency Triage',
  urgent: 'Prompt Check Advised',
  planned: 'Planned Assessment',
  informational: 'Visual Note',
};

export function PantherMessageList({
  messages,
  isLoading,
  onQuickPrompt,
  onOpenLeadForm,
}: PantherMessageListProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <div
      ref={listRef}
      className="panther-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#F4F9FC] px-3.5 py-3"
      aria-live="polite"
      aria-label="Conversation transcript"
    >
      {messages.length === 0 && (
        <div className="space-y-2.5">
          <div className="max-w-[90%] rounded-2xl rounded-bl-sm border border-[#0B1B2B]/12 bg-white px-3.5 py-2.5 shadow-[0_6px_18px_-10px_rgba(11,27,43,0.08)]">
            <p className="text-sm leading-relaxed text-[#0B1B2B]">
              Hi! I&apos;m RiseUp Panther, your San Diego roofing specialist. What can I help you
              check on your roof today?
            </p>
            <p className="mt-1 text-xs font-medium tabular-nums text-[#3D566E]">
              CSLB #1096492 · Free Inspections
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PANTHER_CONFIG.starterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onQuickPrompt(chip.prompt, chip.opensFilePicker)}
                className="inline-flex min-h-[36px] items-center rounded-full border border-[#0B1B2B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A52] transition-colors hover:border-[#0F5C8C] hover:bg-[#E8F1F8]/60 hover:text-[#0F5C8C]"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        return (
          <div
            key={msg.id}
            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                isUser
                  ? 'rounded-br-sm bg-[#0B1B2B] text-white'
                  : 'rounded-bl-sm border border-[#0B1B2B]/12 bg-white text-[#0B1B2B] shadow-[0_6px_18px_-10px_rgba(11,27,43,0.08)]'
              }`}
            >
              {msg.imagePreviews && msg.imagePreviews.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {msg.imagePreviews.map((src, i) => (
                    <img
                      key={`${msg.id}-img-${i}`}
                      src={src}
                      alt={`Uploaded roof view ${i + 1}`}
                      className="h-20 w-20 rounded-lg border border-white/20 object-cover"
                    />
                  ))}
                </div>
              )}
              <div className="whitespace-pre-line">{stripChatMarkdown(msg.text)}</div>
            </div>

            {msg.visionSummary && (
              <div className="w-full max-w-[92%] rounded-xl border border-[#0B1B2B]/14 bg-white p-3 text-xs text-[#0B1B2B]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#0F5C8C]">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Visual Observation</span>
                  </span>
                  <span className="rounded-full bg-[#E8F1F8] px-2 py-0.5 text-xs font-bold text-[#0B1B2B]">
                    {URGENCY_LABEL[msg.visionSummary.urgency]}
                  </span>
                </div>
                <p className="mt-1 font-medium text-[#1E3A52]">{msg.visionSummary.summary}</p>
                {msg.visionSummary.tags.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.visionSummary.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#0B1B2B]/12 bg-[#F4F9FC] px-1.5 py-0.5 text-xs font-semibold text-[#1E3A52]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-1.5 text-xs text-[#3D566E]">
                  Preliminary visual note only; final structural scope confirmed on-site.
                </p>
              </div>
            )}

            {msg.ballparkCard && (
              <div className="w-full max-w-[92%] border border-[#0B1B2B]/16 bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-[0.04em] text-[#3D566E]">
                      {msg.ballparkCard.serviceLabel}
                    </div>
                    <div className="mt-0.5 text-xl font-extrabold tabular-nums text-[#0B1B2B]">
                      ${msg.ballparkCard.low.toLocaleString('en-US')} – $
                      {msg.ballparkCard.high.toLocaleString('en-US')}
                    </div>
                  </div>
                  <span className="rounded-full border border-[#C99700]/45 bg-[#FCF8F0] px-2.5 py-1 text-xs font-bold tabular-nums text-[#4A3F31]">
                    ~${msg.ballparkCard.monthly}/mo
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#1E3A52]">
                  <span>{msg.ballparkCard.homeSizeLabel}</span>
                  {(msg.ballparkCard.city || msg.ballparkCard.zip) && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <MapPin className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                      {[msg.ballparkCard.city, msg.ballparkCard.zip].filter(Boolean).join(' ')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLeadForm(msg.ballparkCard)}
                  className="mt-2.5 flex h-10 w-full items-center justify-center rounded-lg bg-[#C92D20] px-3 font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-[0.04em] text-white transition-colors hover:bg-[#B02419]"
                >
                  Book Free Inspection &amp; Written Quote
                </button>
              </div>
            )}

            {(msg.requestReceived || msg.leadCaptured) && (
              <div className="w-full max-w-[92%] rounded-xl border border-[#10B981]/40 bg-emerald-50 p-3 text-xs text-[#0B1B2B]">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                  <span>Request received — Rise Up will follow up</span>
                </div>
                <p className="mt-1 text-[#1E3A52]">
                  {msg.requestReceived ? 'Thank you. Your inquiry has been received.' : msg.leadCaptured?.fullName === 'Your request' ? 'Your request is recorded in our CRM.' : `Saved for ${msg.leadCaptured?.fullName} (${msg.leadCaptured?.serviceLabel}${msg.leadCaptured?.city ? ` in ${msg.leadCaptured.city}` : ''}).`} Need urgent leak
                  help? Call{' '}
                  <a href={PHONE_HREF} className="font-bold tabular-nums text-[#0F5C8C] underline">
                    {PHONE_NUMBER}
                  </a>
                  .
                </p>
              </div>
            )}
          </div>
        );
      })}

      {isLoading && (
        <div className="flex items-start">
          <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#0B1B2B]/12 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1E3A52]">
            <Phone className="hidden" aria-hidden="true" />
            <span className="h-2 w-2 rounded-full bg-[#E5392B] motion-safe:animate-pulse" />
            <span>RiseUp Panther is checking...</span>
          </div>
        </div>
      )}
    </div>
  );
}
