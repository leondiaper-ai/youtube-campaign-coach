import { NextRequest, NextResponse } from 'next/server';
import { artistName, parseIsoDuration, songName } from '@/lib/surf';
import { ASKS, asksIn, board, Note, placesIn, Read } from '@/lib/come';
import { PLACES } from '@/lib/comePlaces';
import { readAll } from '@/lib/comeGemini';
import { comeStore, GOOGLE_KEY, GoogleKeys, quotaDay, turn } from '@/lib/comeKeys';
import { canJoin, fresh, homeFor, reallyNamed, POOL_KEY, PoolAct, SEEDS, SEEDS_A_DAY } from '@/lib/comePool';

/**
 * GET /api/surf/come?c=@handle (or a channel id)
 *
 * For "come play here": what fans across a whole channel say when they ask an artist to come to them, and where they say they are.
 * YouTube searches every comment on the channel for a word, newest first, at 1 unit a search and one word at a time. One artist is
 * about 180 units of the daily allowance shared with the channel sync. (Searching with the best-ranked first fails on YouTube's side.)
 *
 * Gemini then reads what came back, if Leon's key is there. Never returns who wrote anything. What was read is kept for
 * three weeks, so a better reading later costs YouTube nothing, and only so many new artists are read a day.
 *
 * GET ?pool=1 is everybody the page can go round by itself (`comePool.ts`).
 */
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3/';
/** About 1,800 of the 10,000 daily units. Channel Surf can use 6,000 and the channel sync needs about 1,100. */
const DAILY_NEW = 10, HOURLY_PER_VISITOR = 3, KEEP_SECONDS = 21 * 86_400, AT_ONCE = 18;
type Kept = { name: string; home?: string; readAt: string; read: number; notes: Note[] };

/* eslint-disable @typescript-eslint/no-explicit-any */
async function yt(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries({ ...params, key: KEY! })) url.searchParams.set(k, v);
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(body?.error?.errors?.[0]?.reason ?? `http_${r.status}`);
  return body;
}

/** Somebody with enough fans asking goes into the pool: 3 units for who they are and their five biggest songs. It never gets in the way of the answer. */
async function joinPool(store: NonNullable<Awaited<ReturnType<typeof comeStore>>>, b: any) {
  try {
    const ch = (await yt('channels', { part: 'snippet,status,topicDetails', id: b.channel })).items?.[0];
    if (!ch || !canJoin(b, ch.topicDetails?.topicCategories ?? [], ch.status?.madeForKids === true)) return;
    const ids = ((await yt('playlistItems', { part: 'contentDetails', maxResults: '25', playlistId: `UULP${b.channel.slice(2)}` })).items ?? []).map((x: any) => x.contentDetails.videoId).join(',');
    const songs: [string, string][] = [], said = new Set<string>();
    for (const v of (await yt('videos', { part: 'snippet,contentDetails,status', id: ids })).items ?? []) {
      const dur = parseIsoDuration(v.contentDetails?.duration), t = songName(v.snippet.title, b.name).toLowerCase().replace(/\s*[([].*$/, '').replace(/\s+(ft|feat|featuring)\b.*$/, '').trim(), where = v.contentDetails?.regionRestriction;
      if (!t || said.has(t) || dur < 90 || dur > 600 || v.status?.embeddable === false || where?.blocked?.includes('GB') || (where?.allowed && !where.allowed.includes('GB')) || /trailer|interview|behind the scenes|teaser|reaction/i.test(v.snippet.title)) continue;
      said.add(t); songs.push([v.id, t]);
      if (songs.length === 5) break;
    }
    if (songs.length < 3) return;
    const pic = ch.snippet.thumbnails?.default?.url, p = pic ? await fetch(pic, { signal: AbortSignal.timeout(6000) }).catch(() => null) : null;
    const face = p?.ok ? `data:${p.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await p.arrayBuffer()).toString('base64')}` : '';
    await store.hset(POOL_KEY, { [b.channel]: { c: b.channel, a: String(b.name).toLowerCase(), at: b.readAt, fans: b.fans, asks: b.asks, songs, face, h: String(ch.snippet.customUrl ?? '').toLowerCase() } as PoolAct });
  } catch (e) { console.error('come play here: pool', (e as Error).message); }
}

/** Where YouTube says the channel is from, as one of our places. Home isn't somewhere the tour forgot. */
const homeOf = (ch: any): string => PLACES.find(p => p.flag && p.flag === ch?.snippet?.country)?.p ?? '';

/** Fixed lists of words, so nobody can use this to search comments for anything else. */
async function collect(channel: string) {
  const seen = new Map<string, Note>(), people = new Map<string, number>(), errors: Record<string, number> = {};
  let read = 0;
  const look = async (searchTerms: string, pages: number) => {
    let pageToken = '';
    for (let i = 0; i < pages; i++) {
      try {
        const j = await yt('commentThreads', { part: 'snippet', allThreadsRelatedToChannelId: channel, searchTerms, order: 'time', maxResults: '100', textFormat: 'plainText', ...(pageToken && { pageToken }) });
        for (const x of j.items ?? []) {
          const s = x.snippet.topLevelComment.snippet, by = s.authorChannelId?.value ?? x.id;
          if (by === channel || seen.has(x.id)) continue;
          if (!people.has(by)) people.set(by, people.size);
          seen.set(x.id, { t: String(s.textDisplay).slice(0, 400), l: Number(s.likeCount ?? 0), at: String(s.publishedAt).slice(0, 10), v: x.snippet.videoId ?? null, id: x.id, who: people.get(by)! });
        }
        pageToken = j.nextPageToken ?? '';
        if (!pageToken) return;
      } catch (e) { const m = String((e as Error).message); errors[m] = (errors[m] ?? 0) + 1; return; }
    }
  };
  const jobs = [...ASKS.map(a => [a, 3] as const), ...PLACES.flatMap(p => p.search.map(s => [s, 1] as const))];
  for (let i = 0; i < jobs.length; i += AT_ONCE) await Promise.all(jobs.slice(i, i + AT_ONCE).map(j => look(j[0], j[1])));
  read = seen.size;
  // Only what could be a fan saying where they are is kept.
  return { read, errors, notes: Array.from(seen.values()).filter(c => c.t.length <= 240 && (placesIn(c.t).length > 0 || asksIn(c.t))) };
}

export async function GET(req: NextRequest) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!KEY) return reply({ error: 'off' }, 404);
  // Our own test copies aren't visitors, so they only answer to the daily limit.
  const ours = process.env.VERCEL_ENV === 'preview';
  if (req.nextUrl.searchParams.get('pool') === '1') {
    const store = await comeStore();
    if (!store) return reply({ error: 'off' }, 503);
    const all = Object.values((await store.hgetall<Record<string, PoolAct>>(POOL_KEY)) ?? {}), pool = all.filter(x => fresh(x)), gone = all.filter(x => !fresh(x));
    // Nothing of YouTube's is kept past its time.
    if (gone.length) await store.hdel(POOL_KEY, ...gone.map(x => x.c));
    const due: string[] = [];
    if (Number((await store.get(`surf:come:new:day:${quotaDay()}`)) ?? 0) < SEEDS_A_DAY) for (const h of SEEDS.filter(h => !pool.some(x => x.h === h))) {
      if (await store.set(`surf:come:seed:${h}`, 1, { nx: true, ex: 86_400 })) { due.push(h); break; }
    }
    return reply({ pool, due });
  }
  const c = (req.nextUrl.searchParams.get('c') ?? '').trim();
  const id = /^UC[\w-]{22}$/.test(c);
  if (!id && !/^@[\w.\-]{2,40}$/.test(c)) return reply({ error: 'bad channel' }, 400);
  const store = await comeStore();
  if (!store) return reply({ error: 'off' }, 503);
  try {
    let channel = c, kept = id ? await store.get<Kept>(`surf:come:read:${c}`) : null;
    const keys = (await store.get<GoogleKeys>(GOOGLE_KEY)) ?? {}, by = keys.gemini && keys.model ? 'gemini' : 'rules';
    if (!kept) {
      // Even a name nobody has costs a lookup, so those are counted as well.
      const look = await turn(store, 'look', req.headers, 20, 200);
      if (look !== 'ok') return reply({ error: look }, 429);
      const ch = (await yt('channels', { part: 'snippet', ...(id ? { id: c } : { forHandle: c }) })).items?.[0];
      if (!ch) return reply({ error: 'missing' }, 404);
      channel = ch.id;
      kept = id ? null : await store.get<Kept>(`surf:come:read:${channel}`);
      if (!kept) {
        const go = await turn(store, 'new', req.headers, ours ? DAILY_NEW : HOURLY_PER_VISITOR, DAILY_NEW);
        if (go !== 'ok') return reply({ error: go }, 429);
        const got = await collect(channel);
        if (!got.read && Object.keys(got.errors).length) return reply({ error: got.errors.quotaExceeded ? 'full' : 'broke' }, 502);
        kept = { name: reallyNamed(ch.snippet.customUrl, artistName(ch.snippet.title)), home: homeOf(ch), readAt: new Date().toISOString(), read: got.read, notes: got.notes };
        // Running out part way would make some places look empty, so that reading isn't kept.
        if (!got.errors.quotaExceeded) await store.set(`surf:come:read:${channel}`, kept, { ex: KEEP_SECONDS });
      }
    }
    if (kept.home === undefined) kept.home = homeOf((await yt('channels', { part: 'snippet', id: channel })).items?.[0]);
    // The raw reading is for checking our work on a test copy, never for the public.
    if (req.nextUrl.searchParams.get('notes') === '1' && process.env.VERCEL_ENV !== 'production') return reply({ ...kept, channel });
    const boardKey = `surf:come:v10:${by}:${channel}`, saved = await store.get<{ name: string; home?: string; channel: string }>(boardKey);
    if (saved) { if (ours) await joinPool(store, saved); return reply({ ...saved, home: homeFor(saved.name, saved.home) }); }
    // What Gemini made of each comment is kept too, so a better way of counting later doesn't mean asking it again.
    const gemKey = `surf:come:gem:v1:${channel}`, past = by === 'gemini' ? await store.get<Record<string, Read>>(gemKey) : null;
    const reads = by !== 'gemini' ? null : past ? new Map(Object.entries(past)) : await readAll(keys.gemini!, keys.model!, kept.name, kept.notes);
    if (reads && !past) await store.set(gemKey, Object.fromEntries(Array.from(reads.entries())), { ex: KEEP_SECONDS });
    const rows = board(kept.notes, reads ?? undefined);
    const result = { name: kept.name, channel, home: homeFor(kept.name, kept.home), readAt: kept.readAt, read: kept.read, by: reads ? 'gemini' : 'rules', fans: rows.reduce((n, r) => n + r.n, 0), asks: rows.reduce((n, r) => n + r.asks, 0), likes: rows.reduce((n, r) => n + r.l, 0), rows };
    if (reads || by === 'rules') await store.set(boardKey, result, { ex: KEEP_SECONDS });
    if (reads) await joinPool(store, result);
    return reply(result);
  } catch (e) { console.error('come play here: come', (e as Error).message); return reply({ error: 'broke' }, 502); }
}
