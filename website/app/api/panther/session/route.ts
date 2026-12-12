import { NextRequest, NextResponse } from 'next/server';
import {
  createRecordedSession, newSession, readBody, readSession, recordingError,
  recordingRequest, setSession, RecordingError,
} from '@/lib/panther/recording-server';

export async function GET(req: NextRequest) {
  try {
    const session = readSession(req);
    if (!session) return NextResponse.json({ conversation: null }, { headers: { 'Cache-Control': 'no-store' } });
    return NextResponse.json({ conversation: await recordingRequest(session) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof RecordingError && error.status === 404) {
      const response = NextResponse.json({ conversation: null }, { headers: { 'Cache-Control': 'no-store' } });
      response.cookies.set('riseup_panther_session', '', { path: '/api/panther', maxAge: 0 });
      return response;
    }
    return recordingError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await readBody(req);
    const previous = readSession(req);
    let previousExists = Boolean(previous);
    if (previous) {
      try {
        const conversation = await recordingRequest<{ status: string; endedAt: string | null }>(previous);
        if (body.newChat !== true && (body.ensureOpen !== true ||
            (!conversation.endedAt && conversation.status !== 'ended' && conversation.status !== 'blocked'))) {
          return NextResponse.json({ conversation }, { headers: { 'Cache-Control': 'no-store' } });
        }
      } catch (error) {
        if (!(error instanceof RecordingError) || error.status !== 404) throw error;
        previousExists = false;
      }
    }
    if (previous && previousExists) await recordingRequest(previous, '/end', {});
    const session = newSession();
    await createRecordedSession(session, body);
    return setSession(NextResponse.json({ conversation: await recordingRequest(session) }), session);
  } catch (error) { return recordingError(error); }
}
