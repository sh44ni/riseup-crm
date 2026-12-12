import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Camera, LockKeyhole, MessageSquare, UserRound } from 'lucide-react';
import { ConversationPhoto } from './ConversationPhoto';
import { OutcomeBadge, StatusBadge } from './ConversationBadges';
import { chatName, formatChatTime, panelClass, secondaryButtonClass } from './labels';
import type { PantherDetail } from './types';
import { STAGE_TITLES } from '@/components/pipeline/deal-modal/types';

export function ConversationDetail({ conversation }: { conversation: PantherDetail }) {
  const [tab, setTab] = useState<'transcript' | 'summary'>('transcript');
  const lead = conversation.lead;
  const touch = conversation.attribution.lastTouch || conversation.attribution.firstTouch || {};
  const reason =
    conversation.endReason === 'inactivity'
      ? 'Ended after 30 minutes of inactivity'
      : conversation.endReason === 'visitor_ended'
        ? 'Visitor ended the chat'
        : conversation.status === 'blocked'
          ? 'Submission blocked by spam protection'
          : conversation.status === 'interrupted'
            ? 'Reply interrupted; visitor can retry'
            : 'Conversation ongoing';
  return (
    <section className={`${panelClass} min-w-0 overflow-hidden`} aria-label="Conversation detail">
      <header className="p-4 border-b border-slate-200/60 dark:border-white/10 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-600 to-cyan-400 text-white">
              <UserRound size={17} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-slate-900 dark:text-white break-words">
                {chatName(conversation)}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lead?.city || 'City not provided'} · {conversation.id.slice(0, 8).toUpperCase()}
              </p>
            </div>
          </div>
          <StatusBadge status={conversation.status} />
        </div>
        <div className="flex items-center flex-wrap gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {lead?.service || 'Website conversation'}
          </span>
          {conversation.photoCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-300">
              <Camera size={12} />
              {conversation.photoCount} photo{conversation.photoCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </header>
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-white/60 dark:bg-slate-900/40 border-b border-slate-200/60 dark:border-white/10">
        <div className="space-y-1">
          <OutcomeBadge outcome={conversation.outcome} />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lead
              ? `Lead #${lead.id} · ${lead.assignedTo || 'Unassigned'}`
              : conversation.outcome === 'capture_failed'
                ? 'A successful lead save was not confirmed.'
                : reason}
          </p>
        </div>
        {lead && (
          <Link to={`/leads?leadId=${lead.id}`} className={secondaryButtonClass}>
            Open lead
            <ArrowUpRight size={13} />
          </Link>
        )}
      </div>
      <div className="flex gap-1 px-4 pt-3" role="tablist" aria-label="Conversation information">
        {(['transcript', 'summary'] as const).map((value) => (
          <button
            key={value}
            id={`panther-${value}`}
            role="tab"
            aria-selected={tab === value}
            aria-controls="panther-information"
            onClick={() => setTab(value)}
            className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors ${tab === value ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300' : 'text-slate-500 hover:bg-white/70 dark:hover:bg-white/10'}`}
          >
            {value === 'transcript' ? 'Transcript' : 'Summary & source'}
          </button>
        ))}
      </div>
      <div
        id="panther-information"
        role="tabpanel"
        aria-labelledby={`panther-${tab}`}
        className="p-4"
      >
        {tab === 'transcript' ? (
          <div className="space-y-4" aria-label="Recorded messages">
            <p className="text-center text-[10px] text-slate-500 dark:text-slate-400">
              {formatChatTime(conversation.createdAt, true)} · Pacific time
            </p>
            {conversation.messages.map((message) =>
              message.role === 'system' ? (
                <div
                  key={message.id}
                  className="rounded-lg bg-slate-100/80 dark:bg-slate-800/70 px-3 py-2 text-center text-[11px] text-slate-600 dark:text-slate-300"
                >
                  {message.text} · {formatChatTime(message.createdAt)}
                </div>
              ) : (
                <div
                  key={message.id}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className="max-w-[92%] space-y-1.5 min-w-0">
                    <p
                      className={`text-[10px] font-bold text-slate-500 dark:text-slate-400 ${message.role === 'user' ? 'text-right' : ''}`}
                    >
                      {message.role === 'user' ? 'Visitor' : 'Panther AI'} ·{' '}
                      {formatChatTime(message.createdAt)}
                    </p>
                    <div
                      className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words border ${message.role === 'user' ? 'bg-sky-50/90 border-sky-200/80 text-slate-800 dark:bg-sky-950/60 dark:border-sky-800/70 dark:text-sky-100' : 'bg-white/80 border-slate-200/80 text-slate-700 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-200'}`}
                    >
                      {message.text}
                    </div>
                    {message.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {message.attachments.map((id) => (
                          <ConversationPhoto
                            key={id}
                            conversationId={conversation.id}
                            attachmentId={id}
                          />
                        ))}
                      </div>
                    )}
                    {message.result?.visionSummary && (
                      <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/50 p-3 text-xs text-slate-700 dark:text-slate-200">
                        <p className="font-bold mb-1">Photo observations · preliminary</p>
                        {message.result.visionSummary.summary}
                      </div>
                    )}
                    {message.result?.ballparkCard && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 p-3 text-xs text-slate-700 dark:text-slate-200">
                        <p className="font-bold">
                          {message.result.ballparkCard.serviceLabel} · preliminary ballpark
                        </p>
                        <p className="mt-1 font-black tabular-nums">
                          ${message.result.ballparkCard.low.toLocaleString()} – $
                          {message.result.ballparkCard.high.toLocaleString()}
                        </p>
                      </div>
                    )}
                    {message.result?.degraded && (
                      <p className="text-[10px] text-amber-700 dark:text-amber-300">
                        AI connection unavailable · fallback response
                      </p>
                    )}
                  </div>
                </div>
              ),
            )}
            {!conversation.messages.length && (
              <p className="text-xs text-slate-500">No messages recorded.</p>
            )}
          </div>
        ) : (
          <div className="space-y-5 text-xs text-slate-700 dark:text-slate-200">
            <div>
              <h3 className="font-bold mb-2 flex items-center gap-1.5">
                <MessageSquare size={13} />
                {lead?.brief ? 'Captured project brief' : 'Visitor’s first message'}
              </h3>
              <p className="whitespace-pre-wrap break-words">
                {lead?.brief || conversation.preview}
              </p>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                [
                  'Source / medium',
                  [touch.utmSource, touch.utmMedium].filter(Boolean).join(' / ') ||
                    'Direct / unknown',
                ],
                ['Campaign', touch.utmCampaign || 'Not provided'],
                ['Entry page', conversation.entryPage],
                ['Started', `${formatChatTime(conversation.createdAt, true)} PT`],
                ['Last activity', `${formatChatTime(conversation.lastActivityAt, true)} PT`],
                ['Conversation state', reason],
                [
                  'Pipeline stage',
                  lead?.stage
                    ? STAGE_TITLES[lead.stage] || lead.stage.replaceAll('_', ' ')
                    : 'No linked lead',
                ],
                ['Assigned to', lead?.assignedTo || 'Unassigned'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 mb-1">
                    {label}
                  </dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
      <footer className="flex items-center gap-1.5 border-t border-slate-200/60 dark:border-white/10 px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400">
        <LockKeyhole size={12} />
        Recorded AI conversation · read only
      </footer>
    </section>
  );
}
