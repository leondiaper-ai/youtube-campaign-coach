import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/surf/come?c=@handle (or a channel id)
 *
 * For "never played here": what fans across a whole channel say when they ask an artist to come to them, and where they say they are.
 * YouTube searches every comment on the channel for a word, newest first, at 1 unit a search. One artist is about 110 units
 * of the daily allowance shared with the channel sync. (Searching with the best-ranked first fails on YouTube's side.)
 *
 * Returns the words, likes, date and video. Never who wrote it.
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3/';
/** Fixed lists, so nobody can use this to search comments for anything else. */
const ASKS = ['come to', 'please come', 'tour in', 'concert in', 'never comes', 'vengan a', 'venham', 'konser'];
/** Places tours tend to miss. */
const PLACES = ['Uzbekistan', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan', 'Mongolia', 'Nepal', 'Bhutan', 'Bangladesh', 'Sri Lanka', 'Maldives', 'Myanmar', 'Laos', 'Cambodia', 'Brunei', 'Papua New Guinea', 'Fiji', 'Samoa', 'Tonga', 'Guam', 'Tasmania', 'Greenland', 'Iceland', 'Faroe', 'Svalbard', 'Siberia', 'Vladivostok', 'Yakutsk', 'Georgia Tbilisi', 'Armenia', 'Azerbaijan', 'Iraq', 'Kurdistan', 'Jordan Amman', 'Lebanon', 'Oman', 'Yemen', 'Egypt', 'Libya', 'Tunisia', 'Algeria', 'Morocco', 'Mauritania', 'Senegal', 'Ghana', 'Nigeria', 'Cameroon', 'Ethiopia', 'Kenya', 'Uganda', 'Rwanda', 'Tanzania', 'Zambia', 'Zimbabwe', 'Botswana', 'Namibia', 'Madagascar', 'Mauritius', 'Albania', 'Kosovo', 'North Macedonia', 'Montenegro', 'Moldova', 'Malta', 'Cyprus', 'Bolivia', 'Paraguay', 'Ecuador', 'Honduras', 'Nicaragua', 'El Salvador', 'Guatemala', 'Belize', 'Cuba', 'Jamaica', 'Trinidad', 'Suriname', 'Guyana', 'Patagonia', 'Alaska', 'Hawaii', 'Pakistan'];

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
    const seen = new Map<string, { text: string; likes: number; at: string; video: string | null; id: string; places: string[] }>(), counts: Record<string, number> = {}, errors: Record<string, number> = {};
    const look = async (searchTerms: string, pages: number, place: boolean) => {
      let pageToken = '';
      for (let i = 0; i < pages; i++) {
        try {
          const j = await yt('commentThreads', { part: 'snippet', allThreadsRelatedToChannelId: ch.id, searchTerms, order: 'time', maxResults: '100', textFormat: 'plainText', ...(pageToken && { pageToken }) });
          counts[searchTerms] = (counts[searchTerms] ?? 0) + (j.items?.length ?? 0);
          for (const t of j.items ?? []) {
            const s = t.snippet.topLevelComment.snippet;
            if (s.authorChannelId?.value === ch.id) continue;
            const had = seen.get(t.id) ?? { text: String(s.textDisplay).slice(0, 400), likes: Number(s.likeCount ?? 0), at: String(s.publishedAt).slice(0, 10), video: t.snippet.videoId ?? null, id: t.id, places: [] as string[] };
            if (place) had.places.push(searchTerms);
            seen.set(t.id, had);
          }
          pageToken = j.nextPageToken ?? '';
          if (!pageToken) return;
        } catch (e) { const m = String((e as Error).message); errors[m] = (errors[m] ?? 0) + 1; return; }
      }
    };
    const jobs = [...ASKS.map(a => [a, 3, false] as const), ...PLACES.map(p => [p, 1, true] as const)];
    for (let i = 0; i < jobs.length; i += 12) await Promise.all(jobs.slice(i, i + 12).map(j => look(j[0], j[1], j[2])));
    return reply({ name: ch.snippet.title, channel: ch.id, subscribers: Number(ch.statistics.subscriberCount ?? 0), readAt: new Date().toISOString(), counts, errors, comments: Array.from(seen.values()) });
  } catch (e) { return reply({ error: String((e as Error).message) }, 502); }
}
