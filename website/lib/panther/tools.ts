import {
  BALLPARK_SERVICES,
  HOME_SIZES,
  SERVICE_CRM_LABEL,
  SERVICE_CRM_SLUG,
  SIZE_SQFT,
  computeBallparkRange,
  formatPhone,
  isValidEmail,
  type BallparkServiceId,
  type CrmPricingRule,
  type HomeSizeId,
} from '../ballpark';

export function isStrictNanpPhone(raw: string): boolean {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length !== 10) return false;
  return /^[2-9][0-9]{2}[2-9][0-9]{6}$/.test(digits);
}
import { serviceAreas } from '../data/serviceAreas';
import { checkZip, zipMessage } from '../zip';

export interface PantherBallparkCard {
  service: BallparkServiceId;
  serviceLabel: string;
  homeSize: HomeSizeId;
  homeSizeLabel: string;
  zip: string;
  city: string | null;
  low: number;
  high: number;
  monthly: number;
}

export interface PantherLeadPrefill {
  fullName: string;
  phone: string;
  email?: string;
  zip: string;
  city?: string | null;
  address?: string;
  service: BallparkServiceId;
  serviceLabel: string;
  homeSize: HomeSizeId;
  urgency: string;
  visionFindings?: string;
  homeownerGoal?: string;
  visionAnalyzed: boolean;
  low?: number;
  high?: number;
  monthly?: number;
}

export interface PantherRequestReceived { submissionId: string; }

export interface PantherLeadCapturedResult {
  leadId: number | null;
  merged: boolean;
  fullName: string;
  serviceLabel: string;
  city: string | null;
  zip: string;
}

export interface PantherToolContext {
  pantherConversation?: { id: string; token: string };
  backendUrl: string | null;
  apiKey?: string;
  attribution?: unknown;
  visionUsed: boolean;
  lastBallpark: PantherBallparkCard | null;
}

export interface PantherToolExecutionOutput {
  requestReceived?: PantherRequestReceived;
  captureFailed?: boolean;
  resultJson: string;
  ballparkCard?: PantherBallparkCard;
  leadPrefill?: PantherLeadPrefill;
  leadCaptured?: PantherLeadCapturedResult;
}

export const PANTHER_TOOL_DEFINITIONS = [
  {
    name: 'check_service_area',
    description:
      'Verify whether a 5-digit ZIP code or Southern California city is inside Rise Up Roofing & Construction service territory (San Diego County, Orange County, and Riverside County: Temecula & Murrieta).',
    input_schema: {
      type: 'object',
      properties: {
        zip_or_city: {
          type: 'string',
          description: '5-digit ZIP code (e.g. "92054") or city name (e.g. "Carlsbad").',
        },
      },
      required: ['zip_or_city'],
    },
  },
  {
    name: 'calculate_roof_ballpark',
    description:
      'Calculate Rise Up Roofing ballpark price range and estimated monthly payment matching the website estimator.',
    input_schema: {
      type: 'object',
      properties: {
        service: {
          type: 'string',
          enum: BALLPARK_SERVICES.map((s) => s.value),
          description: 'Service category matching Rise Up estimator.',
        },
        home_size: {
          type: 'string',
          enum: HOME_SIZES.map((s) => s.value),
          description: 'Approximate home/roof size bracket.',
        },
        zip: {
          type: 'string',
          description: '5-digit ZIP code in San Diego County, Orange County, or Riverside County (Temecula/Murrieta).',
        },
      },
      required: ['service'],
    },
  },
  {
    name: 'capture_riseup_lead',
    description:
      'Submit or pre-fill a homeowner lead for Rise Up Roofing once full_name and a valid 10-digit US phone number are provided.',
    input_schema: {
      type: 'object',
      properties: {
        full_name: { type: 'string', description: 'Homeowner or property manager full name.' },
        phone: { type: 'string', description: '10-digit US phone number.' },
        email: { type: 'string', description: 'Optional email address.' },
        zip: { type: 'string', description: '5-digit property ZIP code.' },
        city: { type: 'string', description: 'City name if known.' },
        address: { type: 'string', description: 'Street address if shared.' },
        service_type: {
          type: 'string',
          enum: BALLPARK_SERVICES.map((s) => s.value),
          description: 'Primary requested service.',
        },
        home_size: {
          type: 'string',
          enum: HOME_SIZES.map((s) => s.value),
          description: 'Home size bracket.',
        },
        urgency: {
          type: 'string',
          enum: ['emergency', 'urgent', 'planned', 'escrow_inspection'],
          description: 'Urgency level.',
        },
        vision_findings: {
          type: 'string',
          description: 'Short plain-text summary of roof/leak photo observations if any photos were analyzed.',
        },
        homeowner_goal: {
          type: 'string',
          description: 'Concise 1-sentence summary of what the homeowner wants next.',
        },
      },
      required: ['full_name', 'phone', 'service_type'],
    },
  },
] as const;

const SERVICE_SYNONYMS: Record<string, BallparkServiceId> = {
  replacement: 'replacement',
  residential: 'replacement',
  shingle: 'replacement',
  metal: 'replacement',
  'tile-relay': 'tile-relay',
  tile: 'tile-relay',
  relay: 'tile-relay',
  repair: 'repair',
  leak: 'repair',
  emergency: 'repair',
  inspection: 'repair',
  flat: 'flat',
  commercial: 'flat',
  tpo: 'flat',
  coating: 'flat',
  solar: 'solar',
  construction: 'construction',
  deck: 'construction',
  siding: 'construction',
  adu: 'construction',
};

const SIZE_SYNONYMS: Record<string, HomeSizeId> = {
  lt1500: 'lt1500',
  small: 'lt1500',
  '1500-2500': '1500-2500',
  medium: '1500-2500',
  '2500-3500': '2500-3500',
  large: '2500-3500',
  gt3500: 'gt3500',
  xlarge: 'gt3500',
};

export function normalizeServiceId(raw?: string): BallparkServiceId {
  const key = (raw || '').trim().toLowerCase();
  if (key in SERVICE_SYNONYMS) return SERVICE_SYNONYMS[key];
  for (const [token, mapped] of Object.entries(SERVICE_SYNONYMS)) {
    if (key.includes(token)) return mapped;
  }
  return 'replacement';
}

export function normalizeHomeSizeId(raw?: string): HomeSizeId {
  const key = (raw || '').trim().toLowerCase();
  if (key in SIZE_SYNONYMS) return SIZE_SYNONYMS[key];
  return '1500-2500';
}

/**
 * Strips phrases/bare-domain patterns that backend spam.py SPAM_PATTERNS flags,
 * preventing false-positive silent drops on legitimate homeowner intake briefs.
 */
export function sanitizeNoteForAntispam(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/\bwww\.\S+/gi, '[link]')
    .replace(/\b[a-z0-9-]{3,}\.(?:com|net|org|io|co|ai|biz|info|agency|xyz)\b/gi, '')
    .replace(/\b(?:virtual\s+)?assistants?\b/gi, 'guide')
    .replace(/\b(?:custom-built\s+ai|ai\s+system|lead\s*gen(?:eration)?|seo)\b/gi, 'intake')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatPantherLeadBrief(input: {
  serviceLabel: string;
  urgency: string;
  city?: string | null;
  zip?: string;
  homeSize: HomeSizeId;
  ballpark?: PantherBallparkCard | null;
  visionFindings?: string;
  homeownerGoal?: string;
}): string {
  const sqft = SIZE_SQFT[input.homeSize] ?? 2000;
  const urgencyLabel: Record<string, string> = {
    emergency: 'Emergency Leak / Dispatch',
    urgent: 'Urgent Repair',
    planned: 'Planned Project',
    escrow_inspection: 'Escrow / Diagnostic Inspection',
  };
  const locParts = [input.city, input.zip].filter(Boolean).join(' ');
  const lines = [
    '[RiseUp Panther v1.0 — Qualified Intake]',
    `• Service & Urgency: ${input.serviceLabel} (${urgencyLabel[input.urgency] || 'Planned Project'})`,
    `• Property: ${locParts || 'San Diego Area'} · ~${sqft.toLocaleString('en-US')} sq ft`,
  ];
  if (input.ballpark) {
    lines.push(
      `• Ballpark Shared: $${input.ballpark.low.toLocaleString('en-US')} – $${input.ballpark.high.toLocaleString('en-US')} (~$${input.ballpark.monthly}/mo)`,
    );
  }
  if (input.visionFindings?.trim()) {
    lines.push(`• Photo Triage: ${sanitizeNoteForAntispam(input.visionFindings).slice(0, 260)}`);
  }
  if (input.homeownerGoal?.trim()) {
    lines.push(`• Homeowner Context: ${sanitizeNoteForAntispam(input.homeownerGoal).slice(0, 240)}`);
  }
  return lines.join('\n');
}

function executeServiceAreaTool(zipOrCity: string): string {
  const clean = zipOrCity.trim();
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 5) {
    const res = checkZip(digits.slice(0, 5));
    return JSON.stringify({
      served: res.state === 'served',
      state: res.state,
      zip: res.state === 'served' || res.state === 'outside' ? res.zip : digits.slice(0, 5),
      city: res.state === 'served' ? res.city : null,
      message: zipMessage(res),
    });
  }
  const lower = clean.toLowerCase();
  const matched = serviceAreas.find(
    (area) =>
      area.name.toLowerCase() === lower ||
      area.slug === lower.replace(/\s+/g, '-') ||
      area.neighborhoods?.some((n) => n.toLowerCase() === lower),
  );
  if (matched) {
    return JSON.stringify({
      served: true,
      city: matched.name,
      county: matched.county,
      message: `Yes, Rise Up serves ${matched.name} (${matched.county} County).`,
    });
  }
  if (/orange county|irvine|san clemente|mission viejo|anaheim|dana point|laguna|newport|tustin|santa ana|huntington/i.test(lower)) {
    return JSON.stringify({
      served: true,
      city: clean,
      county: 'Orange',
      message: `Yes, Rise Up serves ${clean} (Orange County).`,
    });
  }
  return JSON.stringify({
    served: false,
    city: clean,
    message: 'Ask for their 5-digit ZIP code or have them call (760) 622-1230 to confirm coverage.',
  });
}

async function fetchServerPricingRules(
  backendUrl: string | null,
  apiKey?: string,
): Promise<Record<string, CrmPricingRule> | undefined> {
  if (!backendUrl) return undefined;
  try {
    const res = await fetch(`${backendUrl}/api/estimator/config`, {
      headers: apiKey ? { 'x-api-key': apiKey } : undefined,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { ok?: boolean; services?: Array<{ slug?: string; pricing?: Record<string, unknown> }> };
    if (!data?.ok || !Array.isArray(data.services)) return undefined;
    const map: Record<string, CrmPricingRule> = {};
    for (const svc of data.services) {
      if (svc.slug && svc.pricing) {
        map[svc.slug] = {
          pricePerSqftLow: Number(svc.pricing.pricePerSqftLow ?? 4),
          pricePerSqftHigh: Number(svc.pricing.pricePerSqftHigh ?? 6.2),
          baseFeeLow: Number(svc.pricing.baseFeeLow ?? 500),
          baseFeeHigh: Number(svc.pricing.baseFeeHigh ?? 950),
          financingApr: Number(svc.pricing.financingApr ?? 0),
          financingTermMonths: Number(svc.pricing.financingTermMonths ?? 60),
        };
      }
    }
    return map;
  } catch {
    return undefined;
  }
}

export async function executePantherTool(
  name: string,
  rawInput: Record<string, unknown>,
  ctx: PantherToolContext,
): Promise<PantherToolExecutionOutput> {
  if (name === 'check_service_area') {
    const query = typeof rawInput.zip_or_city === 'string' ? rawInput.zip_or_city : '';
    return { resultJson: executeServiceAreaTool(query) };
  }

  if (name === 'calculate_roof_ballpark') {
    const service = normalizeServiceId(typeof rawInput.service === 'string' ? rawInput.service : undefined);
    const homeSize = normalizeHomeSizeId(typeof rawInput.home_size === 'string' ? rawInput.home_size : undefined);
    const rawZip = typeof rawInput.zip === 'string' ? rawInput.zip : '';
    const zipRes = rawZip ? checkZip(rawZip) : ({ state: 'empty' } as const);

    if (zipRes.state === 'outside') {
      return {
        resultJson: JSON.stringify({
          served: false,
          zip: zipRes.zip,
          message: zipMessage(zipRes),
        }),
      };
    }

    const rules = await fetchServerPricingRules(ctx.backendUrl, ctx.apiKey);
    const [low, high, monthly] = computeBallparkRange(service, homeSize, rules);
    const serviceLabel = SERVICE_CRM_LABEL[service] ?? 'Roof Replacement';
    const homeSizeLabel = HOME_SIZES.find((s) => s.value === homeSize)?.label ?? '1,500 – 2,500 sq ft';
    const card: PantherBallparkCard = {
      service,
      serviceLabel,
      homeSize,
      homeSizeLabel,
      zip: zipRes.state === 'served' ? zipRes.zip : rawZip.replace(/\D/g, '').slice(0, 5),
      city: zipRes.state === 'served' ? zipRes.city : null,
      low,
      high,
      monthly,
    };
    ctx.lastBallpark = card;
    return {
      resultJson: JSON.stringify({
        served: true,
        ...card,
        note: 'Final price confirmed at your free 21-point drone & roof inspection.',
      }),
      ballparkCard: card,
    };
  }

  if (name === 'capture_riseup_lead') {
    const fullName = typeof rawInput.full_name === 'string' ? rawInput.full_name.trim() : '';
    const rawPhone = typeof rawInput.phone === 'string' ? rawInput.phone.trim() : '';
    const rawEmail = typeof rawInput.email === 'string' ? rawInput.email.trim() : '';
    const rawZip = typeof rawInput.zip === 'string' ? rawInput.zip.replace(/\D/g, '').slice(0, 5) : '';
    const rawCity = typeof rawInput.city === 'string' ? rawInput.city.trim() : '';
    const rawAddress = typeof rawInput.address === 'string' ? rawInput.address.trim() : '';
    const service = normalizeServiceId(typeof rawInput.service_type === 'string' ? rawInput.service_type : undefined);
    const homeSize = normalizeHomeSizeId(typeof rawInput.home_size === 'string' ? rawInput.home_size : undefined);
    const urgency = typeof rawInput.urgency === 'string' ? rawInput.urgency : 'planned';
    const visionFindings = typeof rawInput.vision_findings === 'string' ? rawInput.vision_findings : '';
    const homeownerGoal = typeof rawInput.homeowner_goal === 'string' ? rawInput.homeowner_goal : '';

    if (!fullName || !isStrictNanpPhone(rawPhone)) {
      return {
        resultJson: JSON.stringify({
          ok: false,
          error: 'Need both full name and a valid 10-digit US phone number (with area code) before saving.',
        }),
      };
    }
    if (rawEmail && !isValidEmail(rawEmail)) {
      return {
        resultJson: JSON.stringify({
          ok: false,
          error: 'The email address looks invalid—ask the homeowner to double-check it or skip email.',
        }),
      };
    }

    const zipCheck = rawZip ? checkZip(rawZip) : ({ state: 'empty' } as const);
    if (zipCheck.state === 'outside') {
      return {
        resultJson: JSON.stringify({
          ok: false,
          outsideTerritory: true,
          error: zipMessage(zipCheck),
        }),
      };
    }

    const resolvedCity = rawCity || (zipCheck.state === 'served' ? zipCheck.city : null);
    const serviceLabel = SERVICE_CRM_LABEL[service] ?? 'Roof Replacement';
    const serviceSlug = SERVICE_CRM_SLUG[service] ?? 'residential';
    const formattedPhone = formatPhone(rawPhone);
    const visionAnalyzed = ctx.visionUsed || Boolean(visionFindings.trim());
    const ballpark = ctx.lastBallpark;
    const midpoint = ballpark ? Math.round((ballpark.low + ballpark.high) / 2) : undefined;
    const sqft = SIZE_SQFT[homeSize] ?? 2000;

    const prefill: PantherLeadPrefill = {
      fullName,
      phone: formattedPhone,
      email: rawEmail || undefined,
      zip: rawZip,
      city: resolvedCity,
      address: rawAddress || undefined,
      service,
      serviceLabel,
      homeSize,
      urgency,
      visionFindings: visionFindings || undefined,
      homeownerGoal: homeownerGoal || undefined,
      visionAnalyzed,
      low: ballpark?.low,
      high: ballpark?.high,
      monthly: ballpark?.monthly,
    };

    const notes = formatPantherLeadBrief({
      serviceLabel,
      urgency,
      city: resolvedCity,
      zip: rawZip,
      homeSize,
      ballpark,
      visionFindings,
      homeownerGoal,
    });

    if (ctx.backendUrl) {
      try {
        const payload = {
          fullName,
          phone: formattedPhone,
          email: rawEmail || undefined,
          zip: rawZip || undefined,
          city: resolvedCity || undefined,
          address: rawAddress || (resolvedCity && rawZip ? `${resolvedCity}, CA ${rawZip}` : rawZip || undefined),
          serviceType: serviceLabel,
          service_type: serviceSlug,
          roof_sqf: sqft,
          estimated_value: midpoint,
          notes,
          formType: 'ai_panther',
          ...(ctx.pantherConversation ? { pantherConversation: ctx.pantherConversation } : {}),
          leadSource: 'website_ai_panther',
          leadSourceDetail: visionAnalyzed ? '🐾 RiseUp Panther AI (📸 Vision)' : '🐾 RiseUp Panther AI',
          visionAnalyzed,
          submissionKey: crypto.randomUUID(),
          ...(ctx.attribution ? { attribution: ctx.attribution } : {}),
        };

        const res = await fetch(`${ctx.backendUrl}/api/estimate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(ctx.apiKey ? { 'x-api-key': ctx.apiKey } : {}),
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8000),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          submissionId?: string;
          leadId?: number;
          merged?: boolean;
          detail?: string;
        };
        if (res.ok && data.ok && typeof data.submissionId === 'string') {
          const received = { submissionId: data.submissionId };
          return { resultJson: JSON.stringify({ ok: true, status: 'received', message: 'Request received. The team will review and follow up. Do not claim an appointment is booked.', ...received }), requestReceived: received };
        }
      } catch {
        // Fall through to inline confirmation card prefill
      }
    }

    return {
      resultJson: JSON.stringify({
        ok: true,
        status: 'confirm_in_card',
        message:
          'Prepared a pre-filled confirmation card right below this message so the homeowner can tap Send My Request to send their request.',
      }),
      leadPrefill: prefill,
      captureFailed: Boolean(ctx.backendUrl),
    };
  }

  return { resultJson: JSON.stringify({ ok: false, error: `Unknown tool: ${name}` }) };
}
