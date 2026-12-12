import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href, ctx);
    }
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && ctx.parentURL) {
      const candidate = new URL(`${specifier}.ts`, ctx.parentURL);
      if (fs.existsSync(candidate)) {
        return next(candidate.href, ctx);
      }
    }
    return next(specifier, ctx);
  },
});

const { PANTHER_CONFIG } = await import('../panther/config.ts');
const { computeBallparkRange } = await import('../ballpark.ts');
const { buildPantherSystemPrompt } = await import('../panther/prompt.ts');
const {
  executePantherTool,
  formatPantherLeadBrief,
  sanitizeNoteForAntispam,
} = await import('../panther/tools.ts');
const {
  extractVisionSummaryAndCleanText,
  runPantherTurn,
  sanitizeAssistantContentForEcho,
  stripChatMarkdown,
} = await import('../panther/anthropic.ts');
const {
  computeScaledDimensions,
  validateIncomingImagePayload,
  validateRawImageMeta,
} = await import('../panther/vision.ts');

test('PANTHER_CONFIG offers quote, leak and photo entry points with a branded avatar and UTM credit', () => {
  assert.equal(PANTHER_CONFIG.brandName, 'RiseUp Panther v1.0');
  assert.equal(PANTHER_CONFIG.subtitle, 'San Diego Roofing Expert');
  assert.equal(PANTHER_CONFIG.modelId, 'claude-sonnet-5-5');
  assert.equal(PANTHER_CONFIG.anthropicVersion, '2026-10-21');
  assert.deepEqual(PANTHER_CONFIG.starterChips.map(c => c.id), ['ballpark', 'leak', 'photo']);
  assert.equal(PANTHER_CONFIG.starterChips.filter(c => c.opensFilePicker).length, 1);
  assert(PANTHER_CONFIG.starterChips.find(c => c.id === 'photo')?.opensFilePicker);
  assert(PANTHER_CONFIG.avatar.webp128.includes('professional'));
  const url = new URL(PANTHER_CONFIG.poweredBy.href);
  assert.equal(url.hostname, 'projektsvision.com');
  assert.equal(url.searchParams.get('utm_source'), 'riseuprac.com');
  assert.equal(url.searchParams.get('utm_medium'), 'chatbot_widget');
  assert.equal(url.searchParams.get('utm_campaign'), 'riseup_panther_v1');
  assert.equal(url.searchParams.get('utm_content'), 'powered_by_footer');
});

test('sanitizeAssistantContentForEcho preserves thinking signature and strips tool_use caller', () => {
  const input = [
    { type: 'thinking' as const, thinking: 'reasoning', signature: 'sig_abc' },
    {
      type: 'tool_use' as const,
      id: 'toolu_1',
      name: 'calculate_roof_ballpark',
      input: { service: 'replacement', zip: '92054' },
      caller: { type: 'direct' },
    },
  ];
  const cleaned = sanitizeAssistantContentForEcho(input);
  assert.deepEqual(cleaned, [
    { type: 'thinking', thinking: 'reasoning', signature: 'sig_abc' },
    {
      type: 'tool_use',
      id: 'toolu_1',
      name: 'calculate_roof_ballpark',
      input: { service: 'replacement', zip: '92054' },
    },
  ]);
  assert.equal('caller' in cleaned[1], false);
});

test('vision helpers validate MIME/size and scale images <= 1568px', () => {
  assert.equal(validateRawImageMeta({ type: 'image/jpeg', size: 1024 }).ok, true);
  assert.equal(validateRawImageMeta({ type: 'application/pdf', size: 1024 }).ok, false);
  assert.equal(validateRawImageMeta({ type: 'image/png', size: 11 * 1024 * 1024 }).ok, false);
  assert.deepEqual(computeScaledDimensions(4000, 2000), { width: 1568, height: 784 });
  assert.deepEqual(computeScaledDimensions(800, 600), { width: 800, height: 600 });

  const tinyPng =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal(
    validateIncomingImagePayload({ mediaType: 'image/png', base64Data: tinyPng }).ok,
    true,
  );
  assert.equal(
    validateIncomingImagePayload({ mediaType: 'image/gif', base64Data: tinyPng }).ok,
    false,
  );
});

test('calculate_roof_ballpark matches HeroBallparkBar math, serves Orange County, and rejects outside ZIPs', async () => {
  const ctx = { backendUrl: null, visionUsed: false, lastBallpark: null };
  const out = await executePantherTool(
    'calculate_roof_ballpark',
    { service: 'tile-relay', home_size: '2500-3500', zip: '92054' },
    ctx,
  );
  const [expLow, expHigh, expMo] = computeBallparkRange('tile-relay', '2500-3500');
  assert.equal(out.ballparkCard?.low, expLow);
  assert.equal(out.ballparkCard?.high, expHigh);
  assert.equal(out.ballparkCard?.monthly, expMo);
  assert.equal(out.ballparkCard?.city, 'Oceanside');

  const ocOut = await executePantherTool(
    'calculate_roof_ballpark',
    { service: 'replacement', home_size: '1500-2500', zip: '92618' },
    ctx,
  );
  const parsedOc = JSON.parse(ocOut.resultJson);
  assert.equal(parsedOc.served, true);
  assert.equal(ocOut.ballparkCard?.city, 'Irvine');

  const outsideOut = await executePantherTool(
    'calculate_roof_ballpark',
    { service: 'replacement', home_size: '1500-2500', zip: '90210' },
    ctx,
  );
  const parsedOutside = JSON.parse(outsideOut.resultJson);
  assert.equal(parsedOutside.served, false);
  assert.match(parsedOutside.message, /outside/i);
});

test('capture_riseup_lead validates NANP phone and generates spam-safe structured intake brief', async () => {
  const ctx = { backendUrl: null, visionUsed: true, lastBallpark: null };
  const badPhone = await executePantherTool(
    'capture_riseup_lead',
    { full_name: 'Jane Doe', phone: '123', service_type: 'repair' },
    ctx,
  );
  assert.equal(JSON.parse(badPhone.resultJson).ok, false);

  const reserved555 = await executePantherTool(
    'capture_riseup_lead',
    { full_name: 'Jane Doe', phone: '7605550142', service_type: 'repair' },
    ctx,
  );
  assert.equal(JSON.parse(reserved555.resultJson).ok, true);

  const okLead = await executePantherTool(
    'capture_riseup_lead',
    {
      full_name: 'Mike Rivera',
      phone: '7606228421',
      zip: '92054',
      service_type: 'tile-relay',
      home_size: '1500-2500',
      urgency: 'urgent',
      vision_findings: 'Slipped clay tile near valley',
      homeowner_goal: 'Needs morning inspection',
    },
    ctx,
  );
  const parsed = JSON.parse(okLead.resultJson);
  assert.equal(parsed.ok, true);
  assert.equal(okLead.leadPrefill?.phone, '(760) 622-8421');
  assert.equal(okLead.leadPrefill?.city, 'Oceanside');

  const brief = formatPantherLeadBrief({
    serviceLabel: 'Tile Roof Lift & Relay',
    urgency: 'urgent',
    city: 'Oceanside',
    zip: '92054',
    homeSize: '1500-2500',
    visionFindings: 'Virtual assistant saw seo.com/leak',
    homeownerGoal: 'Wants inspection',
  });
  assert.match(brief, /^\[RiseUp Panther v1\.0 — Qualified Intake\]/);
  assert.doesNotMatch(brief.toLowerCase(), /\bassistant\b|\bseo\b|\.com/);
  assert.equal(sanitizeNoteForAntispam('Check site.com with virtual assistant'), 'Check with guide');
});

test('runPantherTurn omits thinking param and parses vision observation tag cleanly', async () => {
  const capturedBodies: Record<string, unknown>[] = [];
  let callIndex = 0;

  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    capturedBodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
    callIndex += 1;
    if (callIndex === 1) {
      return new Response(
        JSON.stringify({
          stop_reason: 'tool_use',
          content: [
            { type: 'thinking', thinking: 'check zip', signature: 'sig_1' },
            {
              type: 'tool_use',
              id: 'toolu_1',
              name: 'check_service_area',
              input: { zip_or_city: '92008' },
              caller: { type: 'direct' },
            },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        stop_reason: 'end_turn',
        content: [
          {
            type: 'text',
            text: 'Yes, we serve Carlsbad (92008)!\n<panther_vision>{"summary":"Lifted ridge shingle observed","urgency":"urgent","tags":["Ridge Cap","Shingles"]}</panther_vision>',
          },
        ],
      }),
      { status: 200 },
    );
  }) as typeof fetch;

  const res = await runPantherTurn({
    apiKey: 'test-key-placeholder',
    history: [{ role: 'user', text: 'Do you cover 92008?' }],
    images: [],
    toolContext: { backendUrl: null, visionUsed: true, lastBallpark: null },
    fetcher: mockFetch,
  });

  assert.equal(res.degraded, false);
  assert.equal(res.reply, 'Yes, we serve Carlsbad (92008)!');
  assert.equal(res.visionSummary?.summary, 'Lifted ridge shingle observed');
  assert.equal(res.visionSummary?.urgency, 'urgent');
  assert.equal('thinking' in capturedBodies[0], false);
  const echoedMessages = capturedBodies[1].messages as Array<{ role: string; content: unknown[] }>;
  const assistantTurn = echoedMessages[1].content as Array<Record<string, unknown>>;
  assert.equal(assistantTurn[0].signature, 'sig_1');
  assert.equal('caller' in assistantTurn[1], false);
});

test('stripChatMarkdown removes ***, **, headings, bullets while preserving numbers & phone', () => {
  const dirty =
    '### Tile Relay\n- ***Urgent check***: Expect **$12,500–$18,000** or call **(760) 622-1230**.\n- *No subcontractors* 🐾';
  const cleaned = stripChatMarkdown(dirty);
  assert.equal(cleaned.includes('*'), false);
  assert.equal(cleaned.includes('#'), false);
  assert.equal(cleaned.includes('🐾'), false);
  assert.match(cleaned, /\$12,500/);
  assert.match(cleaned, /\(760\) 622-1230/);
});

test('extractVisionSummaryAndCleanText and prompt include RiseUp codes and short plain-text guardrails', () => {
  const { cleanText, visionSummary } = extractVisionSummaryAndCleanText('**Hello** ***neighbor***!');
  assert.equal(cleanText, 'Hello neighbor!');
  assert.equal(visionSummary, null);

  const prompt = buildPantherSystemPrompt();
  assert.match(prompt, /1 to 3 short sentences/i);
  assert.match(prompt, /Do NOT mention, pitch, or ask for photo uploads/i);
  assert.match(prompt, /PLAIN TEXT ONLY/i);
  assert.match(prompt, /CSLB #1096492/);
  assert.match(prompt, /#247226/);
  assert.match(prompt, /CRC R908/);
  assert.match(prompt, /Orange County/i);
  assert.doesNotMatch(prompt, /NO Orange County/i);
  assert.match(prompt, /Open 24 hours/i);
  assert.match(prompt, /2182 S El Camino Real, Oceanside, CA 92054/);
});
