import { NextRequest, NextResponse } from 'next/server';

/** Test reader, on preview copies only: how one comment search behaves. Taken out again before this goes anywhere. */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const key = process.env.YOUTUBE_API_KEY, p = req.nextUrl.searchParams;
  if (!key || process.env.VERCEL_ENV === 'production') return NextResponse.json({ error: 'off' }, { status: 404 });
  const c = p.get('c') ?? '', pages = Math.min(10, Number(p.get('pages') ?? 1)), brief = p.get('brief') === '1';
  if (!/^UC[\w-]{22}$/.test(c)) return NextResponse.json({ error: 'bad channel' }, { status: 400 });
  const out = await Promise.all((p.get('q') ?? '').split('~').slice(0, 40).map(async q => {
    const got: unknown[] = []; let pageToken = '', error = '', used = 0;
    for (let i = 0; i < pages; i++) {
      const u = new URL('https://www.googleapis.com/youtube/v3/commentThreads');
      for (const [k, v] of Object.entries({ part: 'snippet', allThreadsRelatedToChannelId: c, searchTerms: q, order: 'time', maxResults: '100', textFormat: 'plainText', key, ...(pageToken && { pageToken }) })) u.searchParams.set(k, v);
      const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).catch(() => null), j = await r?.json().catch(() => null);
      used++;
      if (!r?.ok) { error = j?.error?.errors?.[0]?.reason ?? 'broke'; break; }
      for (const t of j.items ?? []) { const s = t.snippet.topLevelComment.snippet; if (s.authorChannelId?.value !== c) got.push({ t: String(s.textDisplay).slice(0, 400), l: s.likeCount ?? 0, at: String(s.publishedAt).slice(0, 10), v: t.snippet.videoId ?? null, id: t.id }); }
      pageToken = j.nextPageToken ?? '';
      if (!pageToken) break;
    }
    return { q, n: got.length, more: !!pageToken, used, error, notes: brief ? (got as { t: string }[]).slice(0, 4).map(g => g.t.slice(0, 90)) : got };
  }));
  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
