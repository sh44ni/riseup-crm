import { NextRequest } from 'next/server';
import { backendUrl, recordingError, requireSession } from '@/lib/panther/recording-server';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = requireSession(req);
    const { id } = await context.params;
    if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
    const res = await fetch(`${backendUrl()}/api/public/panther/conversations/${session.id}/photos/${id}`, {
      headers: { 'x-api-key': process.env.RISEUP_API_KEY!, 'x-panther-token': session.token },
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return new Response(null, { status: res.status });
    return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) { return recordingError(error); }
}
