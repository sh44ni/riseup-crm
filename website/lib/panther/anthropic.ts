import { PANTHER_CONFIG } from './config';
import { buildPantherSystemPrompt } from './prompt';
import {
  PANTHER_TOOL_DEFINITIONS,
  executePantherTool,
  type PantherBallparkCard,
  type PantherLeadCapturedResult,
  type PantherLeadPrefill,
  type PantherToolContext,
} from './tools';
import type { IncomingVisionImage } from './vision';

export interface PantherChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

export interface PantherVisionSummary {
  summary: string;
  urgency: 'emergency' | 'urgent' | 'planned' | 'informational';
  tags: string[];
}

export interface PantherTurnResult {
  requestReceived?: { submissionId: string } | null;
  captureFailed?: boolean;
  reply: string;
  ballparkCard: PantherBallparkCard | null;
  leadPrefill: PantherLeadPrefill | null;
  leadCaptured: PantherLeadCapturedResult | null;
  visionSummary: PantherVisionSummary | null;
  degraded: boolean;
}

type AnthropicContentBlock =
  | { type: 'text'; text: string }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown>; caller?: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

interface AnthropicMessageResponse {
  stop_reason?: string;
  content?: AnthropicContentBlock[];
  error?: { message?: string };
}

const VISION_TAG_RE = /<panther_vision>\s*([\s\S]*?)\s*<\/panther_vision>/i;
const MAX_TOOL_STEPS = 3;
const REQUEST_TIMEOUT_MS = 25000;

/**
 * Removes raw Markdown markers (**, ***, headings, bullet prefixes, backticks)
 * so chat bubbles always render clean plain text.
 */
export function stripChatMarkdown(text: string): string {
  return text
    .replace(/\*\*+([^*\n]*?)\*\*+/g, '$1')
    .replace(/__+([^_\n]*?)__+/g, '$1')
    .replace(/(^|\s)\*([^*\n]+?)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/\*+/g, '')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\u{1F43E}/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Preserves thinking/redacted_thinking blocks (with signature) and strips response-only
 * fields such as `caller` from `tool_use` blocks as required by claude-sonnet-5-5.
 */
export function sanitizeAssistantContentForEcho(
  blocks: AnthropicContentBlock[],
): AnthropicContentBlock[] {
  const sanitized: AnthropicContentBlock[] = [];
  for (const block of blocks) {
    if (block.type === 'thinking') {
      sanitized.push({ type: 'thinking', thinking: block.thinking, signature: block.signature });
    } else if (block.type === 'redacted_thinking') {
      sanitized.push({ type: 'redacted_thinking', data: block.data });
    } else if (block.type === 'tool_use') {
      sanitized.push({
        type: 'tool_use',
        id: block.id,
        name: block.name,
        input: block.input && typeof block.input === 'object' ? block.input : {},
      });
    } else if (block.type === 'text' && block.text) {
      sanitized.push({ type: 'text', text: block.text });
    }
  }
  return sanitized;
}

export function buildFallbackVisionSummary(cleanText: string): PantherVisionSummary {
  const firstSentence =
    cleanText
      .replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+/)[0]
      ?.replace(/[*#`]/g, '')
      .trim()
      .slice(0, 180) || 'Preliminary roof photo observations shared above.';
  const lower = cleanText.toLowerCase();
  let urgency: PantherVisionSummary['urgency'] = 'planned';
  if (/active leak|emergency|ceiling sag|pouring/.test(lower)) urgency = 'emergency';
  else if (/leak|stain|cracked|slipped|missing|exposed|flashing|damage/.test(lower)) urgency = 'urgent';

  const tagMap: Array<[RegExp, string]> = [
    [/tile/i, 'Tile Roof'],
    [/shingle/i, 'Shingles'],
    [/flashing|valley/i, 'Flashing / Valley'],
    [/leak|stain|moisture/i, 'Moisture / Leak'],
    [/flat|tpo|membrane/i, 'Flat Roof'],
  ];
  const tags = tagMap.filter(([re]) => re.test(cleanText)).map(([, lbl]) => lbl).slice(0, 3);
  return {
    summary: firstSentence,
    urgency,
    tags: tags.length > 0 ? tags : ['Photo Review'],
  };
}

export function extractVisionSummaryAndCleanText(rawText: string): {
  cleanText: string;
  visionSummary: PantherVisionSummary | null;
} {
  const match = rawText.match(VISION_TAG_RE);
  if (!match) {
    return { cleanText: stripChatMarkdown(rawText), visionSummary: null };
  }
  const cleanText = stripChatMarkdown(rawText.replace(VISION_TAG_RE, ''));
  try {
    const parsed = JSON.parse(match[1]) as Partial<PantherVisionSummary>;
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 220) : '';
    const urgencyRaw = parsed.urgency;
    const urgency: PantherVisionSummary['urgency'] =
      urgencyRaw === 'emergency' ||
      urgencyRaw === 'urgent' ||
      urgencyRaw === 'planned' ||
      urgencyRaw === 'informational'
        ? urgencyRaw
        : 'planned';
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.filter((t): t is string => typeof t === 'string').slice(0, 4)
      : [];
    if (!summary) return { cleanText, visionSummary: null };
    return { cleanText, visionSummary: { summary, urgency, tags } };
  } catch {
    return { cleanText, visionSummary: null };
  }
}

function buildApiMessages(
  history: PantherChatMessageInput[],
  images: IncomingVisionImage[],
): Array<{ role: 'user' | 'assistant'; content: string | AnthropicContentBlock[] }> {
  const trimmed = history.slice(-14);
  return trimmed.map((msg, idx) => {
    const isLastUser = idx === trimmed.length - 1 && msg.role === 'user';
    if (isLastUser && images.length > 0) {
      const blocks: AnthropicContentBlock[] = images.map((img) => ({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mediaType,
          data: img.base64Data,
        },
      }));
      blocks.push({ type: 'text', text: msg.text });
      return { role: 'user', content: blocks };
    }
    return { role: msg.role, content: msg.text };
  });
}

async function callAnthropicMessages(
  apiKey: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string | AnthropicContentBlock[] }>,
  fetcher: typeof fetch,
  hasImages = false,
): Promise<AnthropicMessageResponse> {
  const res = await fetcher('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': PANTHER_CONFIG.anthropicVersion,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: PANTHER_CONFIG.modelId,
      max_tokens: hasImages ? 600 : 450,
      system: buildPantherSystemPrompt(),
      tools: PANTHER_TOOL_DEFINITIONS,
      messages,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  return (await res.json()) as AnthropicMessageResponse;
}

export async function runPantherTurn(params: {
  apiKey: string;
  history: PantherChatMessageInput[];
  images: IncomingVisionImage[];
  toolContext: PantherToolContext;
  fetcher?: typeof fetch;
}): Promise<PantherTurnResult> {
  const fetcher = params.fetcher ?? fetch;
  if (!params.apiKey) {
    return {
      reply:
        'RiseUp Panther is temporarily resting, but our team can help right away. Use the quick form below or call (760) 622-1230 anytime (24/7 emergency leak dispatch).',
      ballparkCard: null,
      leadPrefill: null,
      leadCaptured: null,
      visionSummary: null,
      degraded: true,
    };
  }

  const messages = buildApiMessages(params.history, params.images);
  let ballparkCard: PantherBallparkCard | null = null;
  let leadPrefill: PantherLeadPrefill | null = null;
  let leadCaptured: PantherLeadCapturedResult | null = null;
  let captureFailed = false;
  let requestReceived: { submissionId: string } | null = null;

  const hasImages = params.images.length > 0;
  try {
    for (let step = 0; step <= MAX_TOOL_STEPS; step += 1) {
      const response = await callAnthropicMessages(params.apiKey, messages, fetcher, hasImages);
      const blocks = Array.isArray(response.content) ? response.content : [];
      const toolUses = blocks.filter(
        (b): b is Extract<AnthropicContentBlock, { type: 'tool_use' }> => b.type === 'tool_use',
      );

      if (response.stop_reason !== 'tool_use' || toolUses.length === 0 || step === MAX_TOOL_STEPS) {
        const rawText = blocks
          .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
          .map((b) => b.text)
          .join('\n')
          .trim();
        const { cleanText, visionSummary } = extractVisionSummaryAndCleanText(rawText);
        const resolvedVision =
          visionSummary ??
          (params.images.length > 0 && cleanText
            ? buildFallbackVisionSummary(cleanText)
            : null);
        return {
          reply:
            cleanText ||
            'How can I help with your San Diego roof or exterior project today? Tell me what you need or ask for a quick ballpark quote.',
          ballparkCard,
          leadPrefill,
          leadCaptured,
          requestReceived,
          visionSummary: resolvedVision,
          degraded: false,
          captureFailed,
        };
      }

      messages.push({
        role: 'assistant',
        content: sanitizeAssistantContentForEcho(blocks),
      });

      const toolResults: AnthropicContentBlock[] = [];
      for (const tu of toolUses) {
        const out = await executePantherTool(
          tu.name,
          (tu.input || {}) as Record<string, unknown>,
          params.toolContext,
        );
        if (out.ballparkCard) ballparkCard = out.ballparkCard;
        if (out.leadPrefill) leadPrefill = out.leadPrefill;
        if (out.leadCaptured) leadCaptured = out.leadCaptured;
        if (out.requestReceived) requestReceived = out.requestReceived;
        if (out.captureFailed) captureFailed = true;
        toolResults.push({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: out.resultJson,
        });
      }
      messages.push({ role: 'user', content: toolResults });
    }
  } catch {
    return {
      reply:
        'I hit a quick connection snag on my end. You can still send your project details directly below or call our Oceanside dispatch desk at (760) 622-1230.',
      ballparkCard,
      leadPrefill,
      leadCaptured,
          requestReceived,
      visionSummary: null,
      degraded: true,
      captureFailed,
    };
  }

  return {
    reply: 'Please share a bit more detail or call us at (760) 622-1230 and we will jump right in.',
    ballparkCard,
    leadPrefill,
    leadCaptured,
    requestReceived,
    visionSummary: null,
    degraded: true,
  };
}
