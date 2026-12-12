import { NextRequest, NextResponse } from 'next/server';
import { assertSameOrigin, recordingError, recordingRequest, requireSession } from '@/lib/panther/recording-server';

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await recordingRequest(requireSession(req), '/end', {});
    return NextResponse.json({ ok: true });
  } catch (error) { return recordingError(error); }
}
