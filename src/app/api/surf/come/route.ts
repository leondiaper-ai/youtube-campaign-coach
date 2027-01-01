import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/surf/come?c=@handle (or a channel id)
 *
 * For "never played here": what fans across a whole channel say when they ask an artist to come to them.
 * YouTube searches the comments on a video for a phrase, at 1 unit each. Ten videos and seven phrases is about 70 units
 * of the daily allowance shared with the channel sync. (Searching a whole channel at once fails on YouTube's side.)
 *
 * Returns the words, likes, date and video. Never who wrote it.
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3/';
/** A fixed list, so nobody can use this to search comments for anything else. */
const ASKS = ['come to', 'please come', 'concert in', 'tour in', 'vengan a', 'venham', 'konser'];

const ASKING = /\b(come|coming|comes|came|tour|touring|concert|gig|play(ing)?|live|love|greetings|hello|listening|here) (back )?(to|in|from)\b|\b(ven(gan)?|vuelvan|regresen|saludos|amor) (a|al|de|desde)\b|\b(venham?|vem|voltem) (pro|para|ao|a|pra)\b|\b(konser|datang) (di|ke)\b|приезжайте|venez|türkiye/i;

/* eslint-disable @typescript-eslint/no-explicit-any */
async function yt(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries({ ...params, key: KEY! })) url.searchParams.set(k, v);
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.error?.errors?.[0]?.reason ?? `http_${r.status}`);
  return body;
}

export async function GET(req: NextRequest) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  // A test copy for now: it shares the daily allowance with the live tools, so it stays off the live site until it has a limit of its own.
  if (!KEY || process.env.VERCEL_ENV === 'production') return reply({ error: 'off' }, 404);
  const c = (req.nextUrl.searchParams.get('c') ?? '').trim();
  const id = /^UC[\w-]{22}$/.test(c);
  if (!id && !/^@[\w.\-]{2,40}$/.test(c)) return reply({ error: 'bad channel' }, 400);
  try {
    const ch = (await yt('channels', { part: 'snippet,statistics', ...(id ? { id: c } : { forHandle: c }) })).items?.[0];
    if (!ch) return reply({ error: 'not found' }, 404);
    const seen = new Map<string, unknown>(), counts: Record<string, number> = {}, errors: Record<string, number> = {};
    const keep = (items: any[]) => { for (const t of items) {
      const s = t.snippet.topLevelComment.snippet;
      if (s.authorChannelId?.value !== ch.id) seen.set(t.id, { text: String(s.textDisplay).slice(0, 400), likes: Number(s.likeCount ?? 0), at: String(s.publishedAt).slice(0, 10), video: t.snippet.videoId ?? null, id: t.id });
    } };
    // YouTube's own list of the channel's most popular videos.
    const videos = ((await yt('playlistItems', { part: 'contentDetails', maxResults: '10', playlistId: 'UULP' + ch.id.slice(2) })).items ?? []).map((x: any) => x.contentDetails.videoId as string);
    const attempt = async (label: string, params: Record<string, string>) => {
      try {
        const j = await yt('commentThreads', { part: 'snippet', maxResults: '100', textFormat: 'plainText', ...params });
        counts[label] = (counts[label] ?? 0) + (j.items?.length ?? 0);
        return j;
      } catch (e) { const m = `${label}: ${(e as Error).message}`; errors[m] = (errors[m] ?? 0) + 1; return null; }
    };
    const how = req.nextUrl.searchParams.get('how');
    if (how === 'channel') {
      await Promise.all(ASKS.map(async searchTerms => keep((await attempt(searchTerms, { allThreadsRelatedToChannelId: ch.id, searchTerms, order: 'time' }))?.items ?? [])));
    } else if (how === 'search') {
      for (const videoId of videos) await Promise.all(ASKS.map(async searchTerms => keep((await attempt(searchTerms, { videoId, searchTerms, order: 'time' }))?.items ?? [])));
    } else {
      // No search: read the comments YouTube ranks highest and keep the ones that ask.
      const pages = Math.min(10, Number(req.nextUrl.searchParams.get('pages')) || 5);
      await Promise.all(videos.map(async (videoId: string) => {
        let pageToken = '';
        for (let i = 0; i < pages; i++) {
          const j = await attempt('read', { videoId, order: 'relevance', ...(pageToken && { pageToken }) });
          keep((j?.items ?? []).filter((t: any) => ASKING.test(t.snippet.topLevelComment.snippet.textDisplay)));
          pageToken = j?.nextPageToken ?? '';
          if (!pageToken) break;
        }
      }));
    }
    return reply({ name: ch.snippet.title, channel: ch.id, subscribers: Number(ch.statistics.subscriberCount ?? 0), readAt: new Date().toISOString(), counts, errors, videos: videos.length, comments: Array.from(seen.values()) });
  } catch (e) { return reply({ error: String((e as Error).message) }, 502); }
}
