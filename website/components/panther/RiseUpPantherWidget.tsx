'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { ImagePlus, Phone, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { PANTHER_CONFIG } from '@/lib/panther/config';
import type { PantherTurnResult } from '@/lib/panther/anthropic';
import type { PantherBallparkCard, PantherLeadPrefill } from '@/lib/panther/tools';
import {
  MAX_PANTHER_IMAGES,
  prepareVisionImage,
  type PantherVisionAttachment,
} from '@/lib/panther/vision';
import { getPageAttribution } from '@/lib/ballpark';
import { PHONE_HREF, PHONE_NUMBER } from '@/lib/utils';
import { PantherLeadCard } from './PantherLeadCard';
import { PantherMessageList, type UiPantherMessage } from './PantherMessageList';
import { usePantherRecording } from './usePantherRecording';
import { pantherRequest } from '@/lib/panther/recording-client';
import { PantherLauncher, markPantherEngaged } from './PantherLauncher';

declare global {
  interface Window {
    __ruTrackEvent?: (
      eventType: string,
      details?: Record<string, string | number | boolean | undefined>,
    ) => void;
  }
}

function trackPanther(eventType: string, label: string) {
  if (typeof window === 'undefined') return;
  const emit = (attempts: number) => {
    try {
      if (window.__ruTrackEvent) window.__ruTrackEvent(eventType, { label, element: 'riseup_panther_v1' });
      else if (attempts > 0) window.setTimeout(() => emit(attempts - 1), 250);
    } catch { /* Non-blocking telemetry. */ }
  };
  emit(12);
}

const emptySubscribe = () => () => {};

export function RiseUpPantherWidget() {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [isOpen, setIsOpen] = useState(false);
  const recording = usePantherRecording(isOpen);
  const { messages, setMessages } = recording;
  const [draft, setDraft] = useState('');
  const [pendingImages, setPendingImages] = useState<PantherVisionAttachment[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showLeadCard, setShowLeadCard] = useState(false);
  const [leadPrefill, setLeadPrefill] = useState<PantherLeadPrefill | null>(null);
  const [latestBallpark, setLatestBallpark] = useState<PantherBallparkCard | null>(null);
  const [visionNotes, setVisionNotes] = useState<string[]>([]);
  const sendingRef = useRef(false);
  const retryRef = useRef<{ id: string; text: string; images: PantherVisionAttachment[] } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openedTrackedRef = useRef(false);
  const recordedBallpark = latestBallpark || messages.findLast(message => message.ballparkCard)?.ballparkCard || null;
  const recordedVisionNotes = visionNotes.length ? visionNotes : messages.flatMap(message => message.visionSummary?.summary ? [message.visionSummary.summary] : []);

  const handleOpen = useCallback((source = 'floating-launcher', prompt?: string) => {
    markPantherEngaged();
    setIsOpen(true);
    if (prompt) setDraft(prompt);
    if (!openedTrackedRef.current) {
      openedTrackedRef.current = true;
      trackPanther('ai_chat_open', source);
    }
    window.setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  useEffect(() => {
    const open = (event: Event) => {
      const source = (event as CustomEvent<{ source?: string }>).detail?.source || 'inline-entry';
      trackPanther('ai_chat_entry_click', source);
      handleOpen(source);
    };
    window.addEventListener('riseup:open-panther', open);
    return () => window.removeEventListener('riseup:open-panther', open);
  }, [handleOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !recording.restoring && !isLoading && (!recording.unfinished || recording.ended)) {
      inputRef.current?.focus();
    }
  }, [isOpen, recording.restoring, isLoading, recording.unfinished, recording.ended]);

  if (process.env.NEXT_PUBLIC_PANTHER_ENABLED === 'false') {
    return null;
  }

  if (
    !mounted ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/proposal') ||
    pathname?.startsWith('/inspection') ||
    pathname?.startsWith('/warranty') ||
    pathname?.startsWith('/team')
  ) {
    return null;
  }

  const handleReset = async () => {
    if (sendingRef.current || recording.restoring || !(await recording.newChat())) return;
    retryRef.current = null;
    setMessages([]);
    setPendingImages([]);
    setImageError(null);
    setShowLeadCard(false);
    setLeadPrefill(null);
    setLatestBallpark(null);
    setVisionNotes([]);
    setDraft('');
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;
    setImageError(null);

    const remainingSlots = MAX_PANTHER_IMAGES - pendingImages.length;
    if (remainingSlots <= 0) {
      setImageError(`You can attach up to ${MAX_PANTHER_IMAGES} photos per message.`);
      return;
    }

    const added: PantherVisionAttachment[] = [];
    for (const file of incoming.slice(0, remainingSlots)) {
      try {
        const prepared = await prepareVisionImage(file);
        added.push(prepared);
      } catch (err) {
        setImageError(err instanceof Error ? err.message : 'Unable to attach that photo.');
      }
    }
    if (added.length > 0) {
      setPendingImages((prev) => [...prev, ...added].slice(0, MAX_PANTHER_IMAGES));
    }
  };

  const sendMessage = async (textOverride?: string, retry = false) => {
    const recovered = retryRef.current || (recording.unfinished ? { ...recording.unfinished, images: [] } : null);
    const text = (retry && recovered ? recovered.text : textOverride ?? draft).trim();
    if ((!text && pendingImages.length === 0) || sendingRef.current || recording.restoring) return;
    if (recording.unfinished && !retry && !recording.ended) return;
    sendingRef.current = true;
    recording.setChatError(null);
    setIsLoading(true);
    let newConversation = false;
    try { newConversation = await recording.ensureSession(retry); } catch (error) {
      recording.setChatError(error instanceof Error ? error.message : 'Unable to start chat recording.');
      setIsLoading(false);
      sendingRef.current = false;
      return;
    }

    if (newConversation) {
      retryRef.current = null;
      setShowLeadCard(false);
      setLeadPrefill(null);
      setLatestBallpark(null);
      setVisionNotes([]);
    }

    const finalPrompt =
      text || 'Please inspect this roof/ceiling photo and let me know what you see.';
    const attached = retry && recovered ? recovered.images : pendingImages;
    const turnId = retry && recovered ? recovered.id : crypto.randomUUID();
    retryRef.current = { id: turnId, text: finalPrompt, images: attached };
    const hadVisionBefore = !newConversation && recordedVisionNotes.length > 0;

    const userMsg: UiPantherMessage = {
      id: `${turnId}:user`,
      role: 'user',
      text: finalPrompt,
      imagePreviews: attached.map((img) => img.previewDataUrl),
    };

    setMessages(prev => prev.some(message => message.id === userMsg.id) ? prev : [...prev, userMsg]);
    recording.setUnfinished({ id: turnId, text: finalPrompt });
    if (!textOverride) setDraft('');
    setPendingImages([]);
    setImageError(null);
    setIsLoading(true);

    trackPanther('ai_chat_message', 'Panther Chat Turn');
    if (attached.length > 0) {
      trackPanther('ai_vision_upload', `Roof Photo Analyzed (${attached.length})`);
    }

    try {


      const data = await pantherRequest<PantherTurnResult>('chat', {
          turnId, text: finalPrompt,
          images: attached.map((img) => ({
            mediaType: img.mediaType,
            base64Data: img.base64Data,
            name: img.name,
          })),
          hasPriorVision: hadVisionBefore,


          attribution: getPageAttribution(),

      });
      retryRef.current = null;
      recording.setUnfinished(null);
      if (data.ballparkCard) {
        setLatestBallpark(data.ballparkCard);
        trackPanther('ai_ballpark_quote', data.ballparkCard.serviceLabel);
      }
      if (data.visionSummary?.summary) {
        setVisionNotes((prev) => [...prev, data.visionSummary!.summary]);
      }
      if (data.leadPrefill) {
        setLeadPrefill(data.leadPrefill);
        setShowLeadCard(true);
      }
      if (data.degraded) {
        setShowLeadCard(true);
      }
      if (data.requestReceived) {
        trackPanther('inquiry_received', 'RiseUp Panther Request Received');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `${turnId}:assistant`,
          role: 'assistant',
          text: data.reply,
          ballparkCard: data.ballparkCard,
          visionSummary: data.visionSummary,
          leadCaptured: data.leadCaptured,
          requestReceived: data.requestReceived,
        },
      ]);
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : `Connection snag — you can submit your info below or call ${PHONE_NUMBER}.`;
      recording.setChatError(errText);
    } finally {
      setIsLoading(false);
      sendingRef.current = false;
    }
  };

  return (
    <>
      {!isOpen && <PantherLauncher pathname={pathname || '/'} onOpen={handleOpen} onTrack={trackPanther} />}

      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={PANTHER_CONFIG.brandName}
          data-testid="panther-dialog"

          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) {
              void handleFilesSelected(e.dataTransfer.files);
            }
          }}
          className="fixed inset-x-3 bottom-[84px] z-50 flex h-[min(510px,calc(100dvh-108px))] flex-col overflow-hidden rounded-2xl bg-[#0B1B2B] ring-1 ring-[#0B1B2B]/16 shadow-[0_24px_56px_-14px_rgba(11,27,43,0.40)] sm:inset-x-auto sm:right-6 sm:h-[min(536px,calc(100dvh-48px))] sm:w-[388px] md:bottom-6"
        >
          {/* Coastal Ink Header */}
          <header className="flex shrink-0 items-center justify-between gap-2 bg-[#0B1B2B] px-3.5 py-2.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#FFC700]/70 bg-[#E8F1F8]">
                <picture>
                  <source srcSet={PANTHER_CONFIG.avatar.avif128} type="image/avif" />
                  <img
                    src={PANTHER_CONFIG.avatar.webp128}
                    alt={PANTHER_CONFIG.avatar.alt}
                    width={36}
                    height={36}
                    className="h-full w-full object-cover"
                  />
                </picture>
                <span
                  className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#0B1B2B] bg-[#10B981]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[-0.01em] text-white">
                  {PANTHER_CONFIG.brandName}
                </h2>
                <p className="truncate text-xs font-medium text-[#C8DDF0]">
                  {PANTHER_CONFIG.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <a
                href={PHONE_HREF}
                aria-label={`Call ${PHONE_NUMBER}`}
                title={`Call ${PHONE_NUMBER}`}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#C8DDF0] transition-colors hover:bg-white/10 hover:text-white"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={handleReset}
                disabled={isLoading || recording.restoring}
                aria-label="Start new chat"
                title="Start new chat"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#C8DDF0] transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close RiseUp Panther"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#C8DDF0] transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="flex items-center justify-between gap-2 bg-[#F4F9FC] px-3.5 py-1.5 text-[11px] text-[#3D566E]">
            <span>{recording.restoring ? 'Restoring saved conversation…' : recording.ended ? 'Previous chat ended · Send to start a new chat' : 'AI chat · recorded for follow-up'}</span>
            <button type="button" onClick={() => void (recording.ended ? handleReset() : recording.endChat())} disabled={isLoading || recording.restoring} className="shrink-0 font-semibold underline disabled:opacity-50">{recording.ended ? 'Start new chat' : 'End chat'}</button>
          </div>
          {(recording.chatError || recording.unfinished) && !isLoading && (
            <div role="alert" className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p>{recording.chatError || 'A reply was interrupted. Retry to recover it without sending a duplicate.'}</p>
              {recording.unfinished && !recording.ended && <button type="button" className="mt-1 font-bold underline" onClick={() => void sendMessage(undefined, true)}>Retry reply</button>}
              {!recording.unfinished && <button type="button" className="mt-1 font-bold underline" onClick={() => void recording.refresh().then(() => recording.setChatError(null)).catch(error => recording.setChatError(String(error)))}>Restore chat</button>}
            </div>
          )}
          <PantherMessageList
            messages={messages}
            isLoading={isLoading || recording.restoring}
            onQuickPrompt={(prompt, opensPicker) => {
              if (opensPicker) {
                fileInputRef.current?.click();
                return;
              }
              void sendMessage(prompt);
            }}
            onOpenLeadForm={(bp) => {
              if (bp) setLatestBallpark(bp);
              setShowLeadCard(true);
            }}
          />

          {/* Inline Lead Capture Drawer */}
          {showLeadCard && !recording.ended && (
            <PantherLeadCard
              beforeSubmit={async () => { await recording.ensureSession(); }}
              prefill={leadPrefill}
              ballpark={recordedBallpark}
              visionNotes={recordedVisionNotes}
              onClose={() => setShowLeadCard(false)}
              onSuccess={(captured) => {
                void recording.refresh().catch(() => undefined);
                setShowLeadCard(false);
                trackPanther('inquiry_received', 'RiseUp Panther Request Received');
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `lead-ok-${Date.now()}`,
                    role: 'assistant',
                    text: 'Your request has been received. Rise Up will follow up.',
                    requestReceived: captured,
                  },
                ]);
              }}
            />
          )}

          {/* Pending Photo Previews & Errors */}
          {(pendingImages.length > 0 || imageError) && (
            <div className="border-t border-[#0B1B2B]/10 bg-white px-3 py-2">
              {imageError && (
                <p role="alert" className="mb-1.5 text-xs font-medium text-[#C92D20]">
                  {imageError}
                </p>
              )}
              {pendingImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {pendingImages.map((img) => (
                    <div key={img.id} className="relative">
                      <img
                        src={img.previewDataUrl}
                        alt={img.name}
                        className="h-14 w-14 rounded-lg border border-[#0B1B2B]/15 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPendingImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        aria-label={`Remove ${img.name}`}
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1B2B] text-white shadow"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="shrink-0 border-t border-[#0B1B2B]/10 bg-white px-3 pt-2.5 pb-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              aria-label="Upload roof or leak photo"
              data-testid="panther-file-input"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesSelected(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <div className="panther-composer-bar flex items-center gap-1 rounded-xl border border-[#0B1B2B]/18 bg-[#F4F9FC] p-1 transition-colors focus-within:border-[#0F5C8C] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0F5C8C]/15">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach photo"
                title="Attach photo"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#3D566E] transition-colors hover:bg-[#E8F1F8] hover:text-[#0F5C8C]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={draft}
                disabled={isLoading || recording.restoring || (!recording.ended && Boolean(recording.unfinished))}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={(e) => {
                  const items = Array.from(e.clipboardData?.files || []).filter((f) =>
                    f.type.startsWith('image/'),
                  );
                  if (items.length > 0) {
                    e.preventDefault();
                    void handleFilesSelected(items);
                  }
                }}
                placeholder={recording.ended ? 'Type to start a new chat...' : 'Ask a roofing question...'}
                aria-label="Message RiseUp Panther"
                className="panther-composer-input h-9 min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[#0B1B2B] placeholder:text-[#3D566E]"
              />

              <button
                type="submit"
                disabled={isLoading || recording.restoring || (!recording.ended && Boolean(recording.unfinished)) || (!draft.trim() && pendingImages.length === 0)}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5392B] text-white transition-colors hover:bg-[#CC2E23] disabled:bg-[#0B1B2B]/10 disabled:text-[#3D566E]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Footer Chrome with Required Branding & Projekts UTM Link */}
          <footer className="flex shrink-0 items-center justify-between border-t border-[#0B1B2B]/8 bg-[#F4F9FC] px-3.5 py-2 text-xs leading-none text-[#3D566E]">
            <span className="font-[family-name:var(--font-display)] font-bold text-[#1E3A52]">
              {PANTHER_CONFIG.brandName}
            </span>
            <a
              href={PANTHER_CONFIG.poweredBy.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0F5C8C] underline-offset-2 hover:underline"
            >
              {PANTHER_CONFIG.poweredBy.label}
            </a>
          </footer>
        </section>
      )}
    </>
  );
}
