import { randomBytes, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

const COOKIE = 'riseup_panther_session';
const SESSION_PATTERN = /^([a-f0-9-]{36})\.([a-f0-9]{64})$/;
const ipHits = new Map<string, number[]>();
export type PantherSession = { id: string; token: string };

export class RecordingError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function backendUrl(): string {
  const url = process.env.FASTAPI_BACKEND_URL ||
    (process.env.USE_FASTAPI === 'true' ? 'http://127.0.0.1:8000' : '');
  if (!url || !process.env.RISEUP_API_KEY) {
    throw new RecordingError(503, 'Chat recording is unavailable. Please call the team or try again shortly.');
  }
  return url.replace(/\/$/, '');
}

export function readSession(req: NextRequest): PantherSession | null {
  const match = req.cookies.get(COOKIE)?.value.match(SESSION_PATTERN);
  return match ? { id: match[1], token: match[2] } : null;
}

export function requireSession(req: NextRequest): PantherSession {
  const session = readSession(req);
  if (!session) throw new RecordingError(409, 'Please reopen the chat to restore your session.');
  return session;
}

export function setSession(res: NextResponse, session: PantherSession) {
  res.cookies.set(COOKIE, `${session.id}.${session.token}`, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', path: '/api/panther', maxAge: 30 * 24 * 60 * 60,
  });
  return res;
}

export function newSession(): PantherSession {
  return { id: randomUUID(), token: randomBytes(32).toString('hex') };
}

export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  // Next can construct nextUrl with its internal hostname behind a proxy.
  // The browser's Host header identifies the public origin (including its port).
  const host = req.headers.get('host') || req.nextUrl.host;
  const protocol = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.nextUrl.protocol.replace(':', '');
  if ((origin && origin !== `${protocol}://${host}`) || req.headers.get('sec-fetch-site') === 'cross-site') {
    throw new RecordingError(403, 'Please use the chat on this website.');
  }
}

export async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  assertSameOrigin(req);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const now = Date.now();
  const hits = (ipHits.get(ip) || []).filter(time => time > now - 600000);
  if (hits.length >= 30) throw new RecordingError(429, 'Too many requests. Please wait a few minutes or call the team.');
  ipHits.set(ip, [...hits, now]);
  if (ipHits.size > 5000) for (const [key, times] of ipHits) {
    if (times.every(time => time <= now - 600000)) ipHits.delete(key);
  }
  const text = await req.text();
  if (text.length > 4_000_000) throw new RecordingError(413, 'This message is too large.');
  try {
    const data: unknown = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid object');
    return data as Record<string, unknown>;
  } catch { throw new RecordingError(400, 'Invalid chat request.'); }
}

export async function recordingRequest<T>(session: PantherSession, path = '', body?: unknown): Promise<T> {
  const res = await fetch(`${backendUrl()}/api/public/panther/conversations/${session.id}${path}`, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.RISEUP_API_KEY!,
      'x-panther-token': session.token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { detail?: string };
    throw new RecordingError(res.status, typeof data.detail === 'string' ? data.detail : 'Could not save the conversation. Please retry.');
  }
  return await res.json() as T;
}

export async function createRecordedSession(session: PantherSession, body: Record<string, unknown>) {
  const res = await fetch(`${backendUrl()}/api/public/panther/conversations`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.RISEUP_API_KEY! },
    body: JSON.stringify({ ...session,
      entryPage: typeof body.entryPage === 'string' ? body.entryPage.split('?')[0].slice(0, 512) : '/',
      attribution: body.attribution && typeof body.attribution === 'object' ? body.attribution : {},
    }), signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new RecordingError(503, 'Could not start a recorded chat. Please try again.');
}

export function recordingError(error: unknown) {
  const status = error instanceof RecordingError ? error.status : 503;
  const message = error instanceof RecordingError ? error.message : 'Connection interrupted. Please retry to recover your conversation.';
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}
