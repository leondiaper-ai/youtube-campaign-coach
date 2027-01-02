import { NextResponse } from 'next/server';
import { comeStore, DREAM_ACTS, FRONT, PICTURED } from '@/lib/comeKeys';

/**
 * GET /api/surf/faces
 *
 * Channel pictures for the artists in "come play here", straight from YouTube. A fixed list, 1 unit for every 50, remembered for a week.
 */
export const dynamic = 'force-dynamic';
const KEY = process.env.YOUTUBE_API_KEY, KEEP = 'surf:come:faces:v7';
const IDS = [...Object.keys(FRONT), ...Object.keys(DREAM_ACTS), ...Object.keys(PICTURED)];

export async function GET() {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const store = KEY ? await comeStore() : null;
  if (!store) return reply({ error: 'off' }, 404);
  const saved = await store.get(KEEP);
  if (saved) return reply(saved);
  try {
    const items: { id: string; snippet: { thumbnails?: Record<string, { url?: string }> } }[] = [];
    for (let i = 0; i < IDS.length; i += 50) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet&maxResults=50&id=${IDS.slice(i, i + 50).join(',')}&key=${KEY}`, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
      if (!r.ok) throw new Error(`http_${r.status}`);
      items.push(...((await r.json()).items ?? []));
    }
    const faces: Record<string, string> = {};
    await Promise.all(items.map(async c => {
      const t = c.snippet.thumbnails ?? {}, url = (!FRONT[c.id] ? t.default ?? t.medium : t.medium ?? t.high ?? t.default)?.url, p = url ? await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null) : null;
      if (p?.ok) faces[c.id] = `data:${p.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await p.arrayBuffer()).toString('base64')}`;
    }));
    if (Object.keys(faces).length === IDS.length) await store.set(KEEP, { faces }, { ex: 7 * 86_400 });
    return reply({ faces });
  } catch (e) { console.error('come play here: faces', (e as Error).message); return reply({ error: 'broke' }, 502); }
}
