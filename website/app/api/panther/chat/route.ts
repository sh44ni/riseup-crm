import { NextRequest, NextResponse } from 'next/server';
import { runPantherTurn } from '@/lib/panther/anthropic';
import { validateIncomingImagePayload, type IncomingVisionImage } from '@/lib/panther/vision';
import { backendUrl, readBody, RecordingError, recordingError, recordingRequest, requireSession } from '@/lib/panther/recording-server';

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await readBody(req);
    const session = requireSession(req);
    if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 3500 ||
        typeof body.turnId !== 'string' || !/^[a-f0-9-]{36}$/.test(body.turnId)) {
      throw new RecordingError(400, 'Invalid chat message.');
    }
    const rawImages = Array.isArray(body.images) ? body.images : [];
    if (rawImages.length > 3) throw new RecordingError(400, 'Maximum 3 photos per message.');
    const images: IncomingVisionImage[] = rawImages.map(raw => {
      const result = validateIncomingImagePayload(raw);
      if (!result.ok) throw new RecordingError(400, result.error);
      return result.image;
    });
    const started = await recordingRequest<{
      state: 'started' | 'complete'; leaseId?: string; result?: unknown;
      history: Array<{ role: 'user' | 'assistant'; text: string }>;
      images: IncomingVisionImage[];
      hasPriorVision: boolean;
    }>(session, '/turns', { turnId: body.turnId, text: body.text.trim(),
      images: images.map(image => ({ mediaType: image.mediaType, base64Data: image.base64Data })) });
    if (started.state === 'complete') return NextResponse.json(started.result);
    const result = await runPantherTurn({
      apiKey: process.env.ANTHROPIC_API_KEY || '', history: started.history, images: started.images,
      toolContext: { backendUrl: backendUrl(), apiKey: process.env.RISEUP_API_KEY,
        pantherConversation: session,
        attribution: body.attribution,
        visionUsed: started.images.length > 0 || started.hasPriorVision, lastBallpark: null },
    });
    if (result.captureFailed && !result.leadCaptured) await recordingRequest(session, '/capture-failed', {});
    const saved = await recordingRequest(session, `/turns/${body.turnId}`, {
      leaseId: started.leaseId, reply: result.reply, ballparkCard: result.ballparkCard,
      visionSummary: result.visionSummary, leadPrefill: result.leadPrefill, degraded: result.degraded,
    });
    return NextResponse.json(saved, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return recordingError(error); }
}
