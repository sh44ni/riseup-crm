import test from 'node:test';
import assert from 'node:assert/strict';
import { getPageAttribution, submitLead, type PageAttribution } from '../ballpark.ts';

const SAMPLE_ATTRIBUTION: PageAttribution = {
  visitorId: 'vis_123',
  sessionId: 'sess_456',
  firstTouch: {
    utmSource: 'google',
    utmMedium: 'organic',
    utmCampaign: 'gbp_oceanside',
    utmContent: null,
    utmTerm: null,
    clickId: null,
    clickIdType: null,
    landingPage: '/?utm_source=google&utm_medium=organic&utm_campaign=gbp_oceanside',
    referrer: 'https://www.google.com/',
    capturedAt: '2026-12-01T10:00:00.000Z',
  },
  lastTouch: {
    utmSource: 'google',
    utmMedium: 'cpc',
    utmCampaign: 'sd_roof_replacement_2026',
    utmContent: 'hero_cta',
    utmTerm: 'roof replacement san diego',
    clickId: 'gclid_abc123',
    clickIdType: 'gclid',
    landingPage: '/?utm_source=google&utm_medium=cpc&utm_campaign=sd_roof_replacement_2026&gclid=gclid_abc123',
    referrer: 'https://www.google.com/',
    capturedAt: '2026-12-02T01:55:00.000Z',
  },
};

function withMockBrowser(
  attribution: PageAttribution | (() => PageAttribution),
  fn: (conversions: Array<{ eventName: string; params?: Record<string, unknown> }>) => Promise<void>,
) {
  const originalWindow = globalThis.window;
  const conversions: Array<{ eventName: string; params?: Record<string, unknown> }> = [];
  const mockWindow = {
    __ruGetAttribution: typeof attribution === 'function' ? attribution : () => attribution,
    __ruTrackConversion: (
      eventName: string,
      params?: Record<string, string | number | boolean | undefined>,
    ) => {
      conversions.push({ eventName, params });
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  return fn(conversions).finally(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });
}

test('submitLead forwards attribution without counting an unclassified receipt as a lead conversion', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ ok: true, submissionId: 'receipt-test', status: 'received' }), { status: 201 });
  }) as typeof fetch;

  try {
    await withMockBrowser(SAMPLE_ATTRIBUTION, async (conversions) => {
      const result = await submitLead({
        service: 'replacement',
        size: '1500-2500',
        zip: '92054',
        name: 'Jordan Miles',
        phone: '(760) 555-0144',
        low: 12000,
        high: 18000,
        submissionKey: '8aa901c6-99bf-48c7-9542-c1e14a3e2ef5',
      });

      assert.deepEqual(result, { ok: true, submissionId: 'receipt-test', status: 'received' });
      assert.ok(capturedBody);
      assert.deepEqual(capturedBody['attribution'], SAMPLE_ATTRIBUTION);
      assert.equal(conversions.length, 0);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('submitLead does NOT fire __ruTrackConversion on 400 or 500 errors', async () => {
  const originalFetch = globalThis.fetch;

  for (const status of [400, 500]) {
    let capturedBody: Record<string, unknown> | null = null;
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(JSON.stringify({ detail: `HTTP ${status} failure` }), { status });
    }) as typeof fetch;

    try {
      await withMockBrowser(SAMPLE_ATTRIBUTION, async (conversions) => {
        await assert.rejects(
          () =>
            submitLead({
              service: 'repair',
              size: 'lt1500',
              zip: '92054',
              name: 'Sam Lee',
              phone: '(760) 555-0199',
              low: 500,
              high: 1200,
            }),
          new RegExp(`HTTP ${status} failure`),
        );
        assert.ok(capturedBody);
        assert.deepEqual(capturedBody['attribution'], SAMPLE_ATTRIBUTION);
        assert.equal(conversions.length, 0, `conversion must not fire on HTTP ${status}`);
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});

test('getPageAttribution safely returns undefined when window or helper throws', async () => {
  assert.equal(getPageAttribution(), undefined);
  await withMockBrowser(
    () => {
      throw new Error('storage blocked');
    },
    async () => {
      assert.equal(getPageAttribution(), undefined);
    },
  );
});
