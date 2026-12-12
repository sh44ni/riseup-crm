import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from 'lucide-react';
import { CrmPageHero } from '@/components/common/CrmPageHero';
import { ConversationToolbar } from './ConversationToolbar';
import { ConversationStats } from './ConversationStats';
import { getConversation, getConversations } from './api';
import { ConversationDetail } from './ConversationDetail';
import { OutcomeBadge, StatusBadge } from './ConversationBadges';
import { chatName, formatChatTime, panelClass, secondaryButtonClass } from './labels';
import type { ChatOutcome, ChatStatus } from './types';

export default function PantherChatsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [outcome, setOutcome] = useState<ChatOutcome | ''>('');
  const [status, setStatus] = useState<ChatStatus | ''>('');
  const [days, setDays] = useState(() => (params.get('leadId') ? '0' : '30'));
  const [service, setService] = useState('');
  const [assignee, setAssignee] = useState('');
  const [page, setPage] = useState(1);
  const leadId = params.get('leadId') || undefined;
  const selectedId = params.get('conversation') || '';
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const list = useQuery({
    queryKey: [
      'panther',
      'list',
      page,
      days,
      debounced,
      outcome,
      status,
      leadId,
      service,
      assignee,
    ],
    queryFn: () =>
      getConversations({
        page,
        days,
        search: debounced,
        outcome,
        status,
        leadId,
        service,
        assignee,
      }),
    refetchInterval: 15000,
  });
  const currentId = selectedId || list.data?.items[0]?.id || '';
  const detail = useQuery({
    queryKey: ['panther', 'conversation', currentId],
    queryFn: () => getConversation(currentId),
    enabled: Boolean(currentId),
    refetchInterval: 15000,
  });
  const counts = list.data?.counts || {};
  const select = (id: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set('conversation', id);
        return next;
      },
      { replace: true },
    );
  const filterChanged = () => {
    setPage(1);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete('conversation');
        return next;
      },
      { replace: true },
    );
  };
  const refresh = () => {
    void list.refetch();
    if (currentId) void detail.refetch();
  };
  const error = list.error || detail.error;
  return (
    <div className="space-y-3 pb-5" data-testid="panther-chats-page">
      <CrmPageHero
        pageId="panther-chats"
        compact
        defaultEyebrow="Web & Marketing · Conversations"
        defaultTitle="Panther Chats"
        defaultSubtitle="Recorded conversations, confirmed lead outcomes, and the context your team needs."
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Find a name, city or conversation topic…"
        topRightActions={
          <Link
            to="/marketing"
            className={secondaryButtonClass}
            aria-label="Back to Web & Marketing"
          >
            <ArrowLeft size={12} />
            <span className="hidden md:inline">Web & Marketing</span>
          </Link>
        }
        bottomRightBadges={
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/90 px-2.5 py-1 text-[10px] font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800">
            <MessageSquare size={11} />
            Recorded AI conversations
          </span>
        }
      />
      <ConversationStats counts={counts} loading={list.isLoading} failed={Boolean(list.error)} />
      <ConversationToolbar
        filters={{ outcome, status, days, service, assignee }}
        services={list.data?.services || []}
        assignees={list.data?.assignees || []}
        leadId={leadId}
        refreshing={list.isFetching}
        onRefresh={refresh}
        onChange={(key, value) => {
          if (key === 'outcome') setOutcome(value as ChatOutcome | '');
          if (key === 'status') setStatus(value as ChatStatus | '');
          if (key === 'days') setDays(value);
          if (key === 'service') setService(value);
          if (key === 'assignee') setAssignee(value);
          filterChanged();
        }}
      />
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center gap-2"
        >
          <AlertCircle size={15} />
          {error instanceof Error ? error.message : 'Unable to load conversations.'}
          <button className="font-bold underline" onClick={refresh}>
            Retry
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.7fr)] gap-3 items-start">
        <section
          className={`${panelClass} min-w-0 overflow-hidden`}
          aria-label="Conversation inbox"
        >
          <div className="flex items-center justify-between p-3 border-b border-slate-200/50 dark:border-white/10">
            <h2 className="text-xs font-black text-slate-900 dark:text-white">Conversations</h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {list.data?.total || 0} results
            </span>
          </div>
          <div className="p-1.5 space-y-1 max-h-96 lg:max-h-[720px] overflow-y-auto">
            {list.isLoading ? (
              <p role="status" className="p-6 text-xs text-center text-slate-500">
                Loading conversations…
              </p>
            ) : (
              list.data?.items.map((conversation) => (
                <button
                  type="button"
                  key={conversation.id}
                  onClick={() => select(conversation.id)}
                  aria-pressed={currentId === conversation.id}
                  className={`w-full text-left rounded-xl border p-3 space-y-2 transition-colors ${currentId === conversation.id ? 'border-sky-300 bg-sky-50/90 dark:border-sky-700 dark:bg-sky-950/60 shadow-sm' : 'border-transparent hover:bg-white/70 dark:hover:bg-slate-800/60'}`}
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 dark:text-white break-words">
                      {chatName(conversation)}
                    </span>
                    <time className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                      {formatChatTime(conversation.lastActivityAt, true)}
                    </time>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 break-words">
                    {conversation.preview}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <OutcomeBadge outcome={conversation.outcome} />
                    <StatusBadge status={conversation.status} />
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                    <MessageSquare size={11} />
                    {conversation.messageCount} messages
                    {conversation.photoCount > 0 && (
                      <>
                        <Camera size={11} />
                        {conversation.photoCount}
                      </>
                    )}
                  </div>
                </button>
              ))
            )}
            {!list.isLoading && !list.data?.items.length && (
              <div className="px-4 py-10 text-center space-y-2">
                <MessageSquare size={25} className="mx-auto text-sky-500" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  No recorded conversations
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  New visitor chats appear here once a message is sent. Try another filter to see
                  older conversations.
                </p>
              </div>
            )}
          </div>
          <div className="p-2.5 border-t border-slate-200/50 dark:border-white/10 flex items-center justify-between gap-2">
            <button
              className={secondaryButtonClass}
              disabled={page <= 1}
              aria-label="Previous conversation page"
              onClick={() => {
                setPage(page - 1);
                setParams((previous) => {
                  const next = new URLSearchParams(previous);
                  next.delete('conversation');
                  return next;
                });
              }}
            >
              <ChevronLeft size={12} />
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Page {page} of {Math.max(1, Math.ceil((list.data?.total || 0) / 20))}
            </span>
            <button
              className={secondaryButtonClass}
              disabled={page * 20 >= (list.data?.total || 0)}
              aria-label="Next conversation page"
              onClick={() => {
                setPage(page + 1);
                setParams((previous) => {
                  const next = new URLSearchParams(previous);
                  next.delete('conversation');
                  return next;
                });
              }}
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </section>
        {detail.data ? (
          <ConversationDetail key={detail.data.id} conversation={detail.data} />
        ) : (
          <div
            className={`${panelClass} p-12 text-center text-xs text-slate-500 dark:text-slate-400`}
            role="status"
          >
            {detail.isLoading
              ? 'Loading recorded transcript…'
              : 'Select a conversation to inspect its transcript and lead outcome.'}
          </div>
        )}
      </div>
    </div>
  );
}
