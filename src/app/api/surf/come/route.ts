import { NextRequest, NextResponse } from 'next/server';
import { artistName, commentScore } from '@/lib/surf';

/**
 * GET /api/surf/come?c=@handle (or a channel id)
 *
 * For "never played here": what fans across a whole channel say when they ask an artist to come to them, and where they say they are.
 * YouTube searches every comment on the channel for a word, newest first, at 1 unit a search. One artist is about 110 units
 * of the daily allowance shared with the channel sync. (Searching with the best-ranked first fails on YouTube's side.)
 *
 * Returns a board: for each place, how many messages, how many likes, and the best-liked one that asks them to come.
 * Never who wrote it. A board is kept for three days, and only so many new artists are read a day.
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3/';
/** Fixed lists, so nobody can use this to search comments for anything else. */
const ASKS = ['come to', 'please come', 'tour in', 'concert in', 'never comes', 'vengan a', 'venham', 'konser'];
/** Places tours tend to miss. */
const PLACES = ['Uzbekistan', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan', 'Mongolia', 'Nepal', 'Bhutan', 'Bangladesh', 'Sri Lanka', 'Maldives', 'Myanmar', 'Laos', 'Cambodia', 'Brunei', 'Papua New Guinea', 'Fiji', 'Samoa', 'Tonga', 'Guam', 'Tasmania', 'Greenland', 'Iceland', 'Faroe', 'Svalbard', 'Siberia', 'Vladivostok', 'Yakutsk', 'Georgia Tbilisi', 'Armenia', 'Azerbaijan', 'Iraq', 'Kurdistan', 'Jordan Amman', 'Lebanon', 'Oman', 'Yemen', 'Egypt', 'Libya', 'Tunisia', 'Algeria', 'Morocco', 'Mauritania', 'Senegal', 'Ghana', 'Nigeria', 'Cameroon', 'Ethiopia', 'Kenya', 'Uganda', 'Rwanda', 'Tanzania', 'Zambia', 'Zimbabwe', 'Botswana', 'Namibia', 'Madagascar', 'Mauritius', 'Albania', 'Kosovo', 'North Macedonia', 'Montenegro', 'Moldova', 'Malta', 'Cyprus', 'Bolivia', 'Paraguay', 'Ecuador', 'Honduras', 'Nicaragua', 'El Salvador', 'Guatemala', 'Belize', 'Cuba', 'Jamaica', 'Trinidad', 'Suriname', 'Guyana', 'Patagonia', 'Alaska', 'Hawaii', 'Pakistan'];

const DAILY_NEW = 20, KEEP_SECONDS = 3 * 86_400;
type Note = { text: string; likes: number; at: string; video: string | null; id: string; places: string[] };
export type Row = { p: string; n: number; l: number; q: string; at: string; v: string | null };

const NAMES: Record<string, string> = { 'Georgia Tbilisi': 'tbilisi|(?:from|to) georgia', 'Jordan Amman': 'amman|(?:from|to) jordan', 'North Macedonia': 'macedonia', 'Papua New Guinea': 'papua', Faroe: 'faroe', Oman: '\\boman\\b', Tonga: '\\btonga\\b', Cuba: '\\bcuba\\b' };
const FLAG = '[\\u{1F1E6}-\\u{1F1FF}]{2}';
/** Words that mean the place is there for some other reason. */
const OTHER = /\bwars?\b|bomb|kill|deploy|soldier|genocide|\bmovie|\bscene\b|burnt|inspired by|dictator|subscrib|#\d|years? old|my (mum|mom|dad)|saddam|upheaval|invad|invasion|politic|president|government|regime|refugee|terror|protest|hostage|sanction|\bdied\b|\bdead\b/i;
const ASKING = /\b(come (to|in|here)|pl+(ea+)?[sz]+e* come|(please|pls|plz)\b.{0,25}\bvisit|will you come|visitar a|concert (in|at)|tour in|perform in|next tour|ven a|vengan a|venham)\b/i;
/** Nobody reads these before they show, and the screen only knows our alphabet, so other scripts are counted but not quoted. */
const LATIN = (t: string) => !new RegExp('[^\\p{Script=Latin}\\P{L}]', 'u').test(t);

/** Messages about being somewhere, or wanting the artist there. Lists of countries and long essays are left out. */
function board(notes: Note[]): Row[] {
  const rows = new Map<string, Row & { best: number }>(), said = new Set<string>();
  for (const c of notes) {
    const t = c.text.trim(), low = t.toLowerCase();
    if (t.length > 240 || OTHER.test(t) || new Set(t.match(new RegExp(FLAG, 'gu')) ?? []).size > 3) continue;
    for (const p of c.places) {
      const name = NAMES[p] ?? p.toLowerCase();
      const there = new RegExp(`\\b(?:from|to|in|visit|desde|de|a|en|come|here|for)\\s+(?:the\\s+)?(?:${name})|(?:${name})\\W{0,4}(?:loves?|fans?|is waiting|waiting|here|needs|wants)|(?:${name})[^\\w]{0,6}${FLAG}`, 'u').test(low);
      const key = `${p}:${low.replace(/\W+/g, '').slice(0, 60)}`;
      if (!there || said.has(key)) continue;
      said.add(key);
      const r = rows.get(p) ?? { p, n: 0, l: 0, q: '', at: '', v: null, best: -1 };
      r.n++; r.l += c.likes;
      // Nobody checks these before they show, so the same screen as Channel Surf's comments.
      if (ASKING.test(t) && LATIN(t) && t.length < 150 && c.likes > r.best && commentScore(t, c.likes) >= 0) { r.q = t; r.at = c.at; r.v = c.video; r.best = c.likes; }
      rows.set(p, r);
    }
  }
  return Array.from(rows.values()).map(({ p, n, l, q, at, v }) => ({ p, n, l, q, at, v })).sort((a, b) => b.n - a.n || Number(!!b.q) - Number(!!a.q) || b.l - a.l);
}

async function redis() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const { Redis } = await import('@upstash/redis');
  return new Redis({ url, token });
}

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
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);
  try {
    const ch = (await yt('channels', { part: 'snippet,statistics', ...(id ? { id: c } : { forHandle: c }) })).items?.[0];
    if (!ch) return reply({ error: 'missing' }, 404);
    const keepKey = `surf:come:v2:${ch.id}`, saved = await store.get(keepKey);
    if (saved) return reply(saved);
    const dayKey = `surf:come:day:${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })}`;
    const today = await store.incr(dayKey);
    await store.expire(dayKey, 172_800);
    if (today > DAILY_NEW) return reply({ error: 'full' }, 429);
    const seen = new Map<string, Note>(), errors: Record<string, number> = {};
    const look = async (searchTerms: string, pages: number, place: boolean) => {
      let pageToken = '';
      for (let i = 0; i < pages; i++) {
        try {
          const j = await yt('commentThreads', { part: 'snippet', allThreadsRelatedToChannelId: ch.id, searchTerms, order: 'time', maxResults: '100', textFormat: 'plainText', ...(pageToken && { pageToken }) });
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
    const notes = Array.from(seen.values()), rows = board(notes);
    if (!notes.length && Object.keys(errors).length) return reply({ error: errors.quotaExceeded ? 'full' : 'broke' }, 502);
    const result = { name: artistName(ch.snippet.title), channel: ch.id, readAt: new Date().toISOString(), read: notes.length, messages: rows.reduce((n, r) => n + r.n, 0), likes: rows.reduce((n, r) => n + r.l, 0), rows };
    await store.set(keepKey, result, { ex: KEEP_SECONDS });
    return reply(result);
  } catch (e) { return reply({ error: String((e as Error).message) }, 502); }
}
