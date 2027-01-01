import { NextResponse } from 'next/server';
import { comeStore, DREAM_ACTS } from '@/lib/comeKeys';

/**
 * GET /api/surf/faces
 *
 * Channel pictures for the artists in "never played here", straight from YouTube. A fixed list, 1 unit, remembered for a week.
 * Test copies only, like the page.
 */
export const dynamic = 'force-dynamic';
const KEY = process.env.YOUTUBE_API_KEY, KEEP = 'surf:come:faces:v3';
const IDS = ['UChpKl3waLmccNeYH9LGYjUQ', 'UCfIXdjDQH9Fau7y99_Orpjw', 'UCqNxhPZoLJ81i5QaK4nqn8A', 'UCq19-LqvG35A-30oyAiPiqA', 'UC-J-KZfRV8c13fOCkhXdLiQ', 'UCfJein8E4rcYZSUCc8UqyMA', 'UC-KTRBl9_6AX10-Y7IKwKdw', 'UCIZ4NEJamsWybup2TJUdoPA', ...Object.keys(DREAM_ACTS)];

export async function GET() {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const store = !KEY || process.env.VERCEL_ENV === 'production' ? null : await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const saved = await store.get(KEEP);
  if (saved) return reply(saved);
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${IDS.join(',')}&key=${KEY}`, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!r.ok) throw new Error(`http_${r.status}`);
    const items = ((await r.json()).items ?? []) as { id: string; snippet: { thumbnails?: Record<string, { url?: string }> } }[], faces: Record<string, string> = {};
    await Promise.all(items.map(async c => {
      const t = c.snippet.thumbnails ?? {}, url = (DREAM_ACTS[c.id] ? t.default ?? t.medium : t.medium ?? t.high ?? t.default)?.url, p = url ? await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null) : null;
      if (p?.ok) faces[c.id] = `data:${p.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await p.arrayBuffer()).toString('base64')}`;
    }));
    if (Object.keys(faces).length === IDS.length) await store.set(KEEP, { faces }, { ex: 7 * 86_400 });
    return reply({ faces });
  } catch (e) { return reply({ error: String((e as Error).message) }, 502); }
}
