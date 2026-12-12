import { NextRequest, NextResponse } from 'next/server';
import { backendUrl, readBody, recordingError, recordingRequest, requireSession, RecordingError } from '@/lib/panther/recording-server';

export async function POST(req: NextRequest) {
  let session: ReturnType<typeof requireSession> | null = null;
  try {
    const body = await readBody(req);
    session = requireSession(req);
    const res = await fetch(`${backendUrl()}/api/estimate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.RISEUP_API_KEY!,
        'user-agent': req.headers.get('user-agent') || '',
        'x-forwarded-for': req.headers.get('x-forwarded-for') || '',
        referer: req.headers.get('referer') || req.nextUrl.origin },
      body: JSON.stringify({ ...body, formType: 'ai_panther', leadSource: 'website_ai_panther',
        pantherConversation: session }), signal: AbortSignal.timeout(25000),
    });
    const data = await res.json().catch(() => ({})) as { ok?: boolean; submissionId?: string; leadId?: number; merged?: boolean; detail?: string };
    if (!res.ok || !data.ok || typeof data.submissionId !== 'string') {
      throw new RecordingError(res.ok ? 422 : res.status, data.detail || 'We could not confirm your request was saved. Please retry or call the team.');
    }
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (session) await recordingRequest(session, '/capture-failed', {}).catch(() => undefined);
    return recordingError(error);
  }
}
