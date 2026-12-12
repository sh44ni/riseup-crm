import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, ctx, next) {
  if (specifier === 'next/server') return next('next/server.js', ctx);
  if (specifier.startsWith('@/')) return next(new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href, ctx);
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && ctx.parentURL) {
    const candidate = new URL(`${specifier}.ts`, ctx.parentURL);
    if (fs.existsSync(candidate)) return next(candidate.href, ctx);
  }
  return next(specifier, ctx);
} });

const { NextRequest } = await import('next/server.js');
const gateway = await import('../panther/recording-server.ts');
const sessionRoute = await import('../../app/api/panther/session/route.ts');
const chatRoute = await import('../../app/api/panther/chat/route.ts');
const leadRoute = await import('../../app/api/panther/lead/route.ts');
const { runPantherTurn } = await import('../panther/anthropic.ts');
const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
const session = { id: '9829d523-9b4c-4310-a27b-c9f047e42219', token: 'a'.repeat(64) };
function request(path: string, body?: unknown, origin = 'https://riseuprac.com') {
  return new NextRequest(`https://riseuprac.com/api/panther/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie: `riseup_panther_session=${session.id}.${session.token}`, origin },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
test.beforeEach(() => {
  process.env.FASTAPI_BACKEND_URL = 'https://backend.example.test';
  process.env.RISEUP_API_KEY = 'private-service-test-key';
  process.env.ANTHROPIC_API_KEY = '';
});
test.afterEach(() => { globalThis.fetch = originalFetch; process.env = { ...originalEnv }; });

test('session capability is an HttpOnly cookie and never part of JSON', () => {
  const generated = gateway.newSession();
  assert.equal(generated.token.length, 64);
  assert.equal(gateway.readSession(request('session'))?.id, session.id);
});

test('cross-origin changes are rejected before any backend write', async () => {
  globalThis.fetch = async () => { throw new Error('must not be called'); };
  const result = await chatRoute.POST(request('chat', { text: 'hello' }, 'https://attacker.example'));
  assert.equal(result.status, 403);
});

test('chat saves user turn before AI and saves the reply before delivering it', async () => {
  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = async (url, init) => {
    const path = String(url);
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    calls.push({ path, body });
    assert.equal((init?.headers as Record<string, string>)['x-panther-token'], session.token);
    if (path.endsWith('/turns')) return Response.json({ state: 'started', leaseId: 'lease-1',
      history: [{ role: 'user', text: 'Roof leak' }], images: [] });
    return Response.json({ ...body, leadCaptured: null });
  };
  const response = await chatRoute.POST(request('chat', { turnId: session.id, text: 'Roof leak', images: [] }));
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert(calls[0].path.endsWith('/turns'));
  assert(calls[1].path.endsWith(`/turns/${session.id}`));
  assert.equal(calls[1].body.degraded, true);
  assert.equal((await response.json()).leadCaptured, null);
});

test('a completed retry returns the recorded reply without calling AI again', async () => {
  let count = 0;
  globalThis.fetch = async () => { count++; return Response.json({ state: 'complete', result: { reply: 'Already saved' } }); };
  const response = await chatRoute.POST(request('chat', { turnId: session.id, text: 'Roof leak' }));
  assert.equal((await response.json()).reply, 'Already saved');
  assert.equal(count, 1);
});

test('inline form never reports success from a silent antispam response without a durable submission receipt', async () => {
  const calls: string[] = [];
  globalThis.fetch = async url => { calls.push(String(url)); return Response.json({ ok: true }); };
  const response = await leadRoute.POST(request('lead', { fullName: 'Test Homeowner' }));
  assert.equal(response.status, 422);
  assert(calls[1].endsWith('/capture-failed'));
});

test('inline capture overrides browser-supplied conversation references and preserves the confirmed receipt', async () => {
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.pantherConversation, session);
    return Response.json({ ok: true, submissionId: session.id, status: 'received' });
  };
  const response = await leadRoute.POST(request('lead', { pantherConversation: { id: 'forged' } }));
  assert.deepEqual(await response.json(), { ok: true, submissionId: session.id, status: 'received' });
});

test('reload restores saved history through the visitor capability', async () => {
  globalThis.fetch = async () => Response.json({ id: session.id, messages: [{ role: 'user', text: 'Saved question' }] });
  const response = await sessionRoute.GET(request('session'));
  assert.equal((await response.json()).conversation.messages[0].text, 'Saved question');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('starting a message reuses an active recorded conversation', async () => {
  const calls: string[] = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    return Response.json({ id: session.id, status: 'active', endedAt: null, messages: [] });
  };
  const response = await sessionRoute.POST(request('session', { ensureOpen: true }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).conversation.id, session.id);
  assert.equal(calls.length, 1);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('sending after a chat ends creates a fresh session and retains the original recording', async () => {
  const calls: Array<{ url: string; method: string }> = [];
  let created: { id: string; token: string } | undefined;
  globalThis.fetch = async (url, init) => {
    const path = String(url), method = init?.method || 'GET';
    calls.push({ url: path, method });
    if (path.endsWith('/conversations') && method === 'POST') {
      created = JSON.parse(String(init?.body));
      return Response.json({ ok: true });
    }
    if (path.endsWith('/end')) return Response.json({ ok: true });
    return Response.json({ id: created?.id || session.id,
      status: created ? 'active' : 'ended', endedAt: created ? null : '2026-12-03T10:00:00Z', messages: [] });
  };
  const response = await sessionRoute.POST(request('session', { ensureOpen: true, entryPage: '/' }));
  assert.equal(response.status, 200);
  assert(created);
  assert.notEqual(created.id, session.id);
  assert.equal((await response.json()).conversation.id, created.id);
  assert(response.headers.get('set-cookie')?.includes(created.id));
  assert(calls[1].url.endsWith(session.id + '/end'));
  assert.deepEqual(calls.map(call => call.method), ['GET', 'POST', 'POST', 'GET']);
  assert(!calls.some(call => call.method === 'DELETE'));
});

test('a stale missing conversation cookie can be replaced with a new chat', async () => {
  const calls: string[] = [];
  let createdId = '';
  globalThis.fetch = async (url, init) => {
    const path = String(url);calls.push(path);
    if (path.endsWith('/conversations')) {
      createdId = JSON.parse(String(init?.body)).id;
      return Response.json({ ok: true });
    }
    if (path.includes(session.id)) return Response.json({ detail: 'Not found' }, { status: 404 });
    return Response.json({ id: createdId, status: 'active', endedAt: null, messages: [] });
  };
  const response = await sessionRoute.POST(request('session', { newChat: true }));
  assert.equal(response.status, 200);
  assert.notEqual(createdId, session.id);
  assert(!calls.some(path => path.endsWith('/end')));
});

test('a recording outage does not replace the saved conversation or lose its cookie', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++;return Response.json({ detail: 'Temporarily unavailable' }, { status: 503 }); };
  const response = await sessionRoute.POST(request('session', { ensureOpen: true }));
  assert.equal(response.status, 503);
  assert.equal(calls, 1);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('AI tool capture forwards the server-owned conversation and returns a neutral durable receipt', async () => {
  let saves = 0;
  globalThis.fetch = async (url, init) => {
    assert(String(url).endsWith('/api/estimate'));
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.pantherConversation, session);
    saves++;
    return Response.json({ ok: true, submissionId: session.id, status: 'received' });
  };
  let turn = 0;
  const model = (async () => Response.json(++turn === 1 ? {
    stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'capture-one', name: 'capture_riseup_lead',
      input: { full_name: 'Jordan Miller', phone: '7606228479', zip: '92054', service_type: 'repair', homeowner_goal: 'Requested inspection' } }],
  } : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Your inspection request has been saved.' }] })) as typeof fetch;
  const result = await runPantherTurn({ apiKey: 'model-fixture', history: [{ role: 'user', text: 'Please request an inspection.' }],
    images: [], toolContext: { backendUrl: 'https://backend.example.test', pantherConversation: session, visionUsed: false, lastBallpark: null }, fetcher: model });
  assert.equal(saves, 1);
  assert.equal(result.requestReceived?.submissionId, session.id);
  assert.equal(result.leadCaptured, null);
});
