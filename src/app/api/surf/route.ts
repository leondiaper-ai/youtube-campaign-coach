import { broke } from '@/lib/usageBroke';
import { NextRequest, NextResponse } from 'next/server';
import {
  archetype, artistName, buildSurf, chooseChannel, commentScore, dropName, mixComments, nameKey, parseArtistName, parseChannelInput, parseIsoDuration, pickComments, songName,
  isLive, isPast, type Found, type RawComment, type SurfChannel, type SurfKind, type SurfResult, type SurfVideo,
} from '@/lib/surf';

/**
 * GET /api/surf?c=@handle, or an artist's name
 *
 * One public channel, read straight from the YouTube Data API, for Channel Surf.
 * The site itself is a separate Vercel project built from /channel-surf, which calls this route from its own server.
 *
 * The API key and its daily quota are shared with the daily channel sync, so this route is
 * careful: about 20 units per new channel, results reused for a day, a limit per visitor,
 * and a daily ceiling well below the full quota. YouTube's own search is a last resort for names:
 * it has a separate allowance of 100 calls a day, and this route stops at 60.
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
const API = 'https://www.googleapis.com/youtube/v3/';
const FRESH_MS = 24 * 3600_000;
/** Older results are kept a little longer, so a busy day shows yesterday's numbers instead of a closed door. */
const KEEP_SECONDS = 4 * 86_400;
/** About 6,000 of the 10,000 daily units. The channel sync needs about 1,100, and it runs at the end of YouTube's day. */
const DAILY_LOOKUPS = 300;
/** Phones on one network can share an address, so this is roomy. */
const HOURLY_PER_VISITOR = 40;
const DAILY_SEARCHES = 60;
/** Goes up when the way videos are sorted changes, or a new screen needs more, so saved copies are read again. If there are no turns left the old copy still works. */
const EDITION = 5;
type Saved = SurfResult & { edition?: number };

/** YouTube's allowance starts again at midnight in California, so days are counted there. */
const quotaDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

class YouTubeError extends Error {
  constructor(public status: number, public reason: string) { super(`YouTube ${status} ${reason}`); }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function yt(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('key', KEY!);
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw new YouTubeError(r.status, body?.error?.errors?.[0]?.reason ?? 'unknown');
  }
  return r.json();
}

/** Some lists do not exist for some channels (no Shorts, comments off). That is not a failure. */
async function optional<T>(work: Promise<T>, fallback: T): Promise<T> {
  try { return await work; } catch (e) {
    if (e instanceof YouTubeError && /quota|rateLimit/i.test(e.reason)) throw e;
    return fallback;
  }
}

async function redis() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const { Redis } = await import('@upstash/redis');
  return new Redis({ url, token });
}

async function playlistIds(playlistId: string, pages: number): Promise<string[]> {
  const ids: string[] = [];
  let pageToken = '';
  for (let i = 0; i < pages; i++) {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId, ...(pageToken && { pageToken }) });
    ids.push(...(j.items ?? []).map((x: any) => x.contentDetails.videoId));
    pageToken = j.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return ids;
}

/** Asking for new music from someone who has died is no fun, so check first. Any doubt means no. */
async function hasStopped(channelId: string): Promise<boolean> {
  try {
    const entity = (await wikidata({ action: 'query', list: 'search', srlimit: '1', srprop: '', srsearch: `haswbstatement:P2397=${channelId}` }))?.query?.search?.[0]?.title;
    if (!entity) return false;
    // Died, dissolved, last active, founded, first active.
    const [died, dissolved, last, founded, first] = await Promise.all(['P570', 'P576', 'P2032', 'P571', 'P2031'].map(async property =>
      ((await wikidata({ action: 'wbgetclaims', entity, property }))?.claims?.[property] ?? [])
        .map((x: any) => parseInt(x.mainsnak?.datavalue?.value?.time ?? '', 10)).filter((n: number) => n > 0) as number[]));
    return isPast({ died, ended: [...dissolved, ...last], started: [...founded, ...first] }, new Date().getFullYear());
  } catch { return false; }
}

/** Uploads come newest first and there is no way to ask for the oldest, so read to the end once and remember. Very long lists are skipped. */
async function oldestIds(uploads: string): Promise<string[]> {
  let pageToken = '', end: string[] = [];
  for (let i = 0; i < 30; i++) {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId: uploads, ...(pageToken && { pageToken }) });
    end = [...end, ...(j.items ?? []).map((x: any) => x.contentDetails.videoId as string)].slice(-5);
    pageToken = j.nextPageToken ?? '';
    if (!pageToken) return end;
  }
  return [];
}

/** `called` gives the name fans use when the channel goes by something else, such as BTS for BANGTANTV. */
async function readChannel(who: { handle?: string; id?: string }, called: (id: string) => Promise<string | null>, remember: (id: string, find: () => Promise<string[]>) => Promise<string[]>) {
  const found = await yt('channels', {
    part: 'snippet,statistics,contentDetails,brandingSettings',
    ...(who.id ? { id: who.id } : { forHandle: '@' + who.handle }),
  });
  const c = found.items?.[0];
  if (!c) return null;

  // YouTube keeps ready-made lists per channel: UU all uploads, UUSH Shorts, UULP popular videos, UUPS popular Shorts, UULF full-length videos.
  const key = (c.id as string).slice(2);
  const uploads = c.contentDetails?.relatedPlaylists?.uploads ?? 'UU' + key;
  const [recentIds, shortIds, popularIds, popularShortIds, longIds, playlists, past, firstIds] = await Promise.all([
    optional(playlistIds(uploads, 2), []),
    optional(playlistIds('UUSH' + key, 2), []),
    optional(playlistIds('UULP' + key, 1), []),
    optional(playlistIds('UUPS' + key, 1), []),
    optional(playlistIds('UULF' + key, 1), []), // someone who posts lots of Shorts still needs enough full videos to compare
    optional(yt('playlists', { part: 'id', channelId: c.id, maxResults: '50' }), { items: [] }),
    hasStopped(c.id),
    optional(remember(c.id, () => oldestIds(uploads)), []),
  ]);
  const shorts = new Set([...shortIds, ...popularShortIds]);
  const wanted = Array.from(new Set([...recentIds, ...popularIds, ...longIds, ...popularShortIds.slice(0, 10), ...firstIds]));
  const batches: string[][] = [];
  for (let i = 0; i < wanted.length; i += 50) batches.push(wanted.slice(i, i + 50));
  const details = await Promise.all(batches.map(ids =>
    yt('videos', { part: 'snippet,statistics,contentDetails,liveStreamingDetails,status', id: ids.join(',') })));

  const name = (await called(c.id)) || artistName(c.snippet.title as string);
  const videos = new Map<string, SurfVideo>();
  for (const v of details.flatMap(d => d.items ?? [])) {
    if (v.snippet.liveBroadcastContent !== 'none' || v.statistics?.viewCount == null) continue;
    const title = v.snippet.title as string;
    const dur = parseIsoDuration(v.contentDetails?.duration);
    // Premieres also carry live details, so a "live" needs to look like a performance or a stream.
    const live = isLive(title) || (v.liveStreamingDetails && dur > 1200);
    const kind: SurfKind = shorts.has(v.id) ? 'short' : live ? 'live' : 'video';
    const count = (n?: string) => (n == null ? null : Number(n));
    videos.set(v.id, {
      id: v.id, title, song: songName(title, name), at: v.snippet.publishedAt,
      views: Number(v.statistics.viewCount), likes: count(v.statistics.likeCount), comments: count(v.statistics.commentCount),
      dur, kind, embed: v.status?.embeddable !== false, hasLinks: /https?:\/\//.test(v.snippet.description ?? ''),
    });
  }
  const pick = (ids: string[]) => ids.map(id => videos.get(id)).filter((v): v is SurfVideo => !!v);
  const recent = pick(recentIds);
  const popular = pick([...popularIds, ...longIds, ...popularShortIds]);

  const ranked = Array.from(videos.values()).filter(v => v.comments).sort((a, b) => b.views - a.views);
  const listen = Array.from(new Set([...ranked.slice(0, 5), ...recent.filter(v => (v.comments ?? 0) > 20).slice(0, 2)]));
  const threads = await Promise.all(listen.map(v => optional(
    yt('commentThreads', { part: 'snippet', videoId: v.id, order: 'relevance', maxResults: '100', textFormat: 'plainText' }), { items: [] })));
  const raw: RawComment[] = threads.flatMap((t, i) => (t.items ?? []).map((x: any) => {
    const s = x.snippet.topLevelComment.snippet;
    return { text: s.textDisplay ?? '', likes: Number(s.likeCount ?? 0), videoId: listen[i].id, byOwner: s.authorChannelId?.value === c.id };
  }));

  const thumbs = c.snippet.thumbnails ?? {};
  const avatarUrl = (thumbs.medium ?? thumbs.high ?? thumbs.default)?.url as string | undefined;
  // Sent inline so the share card can draw it without a cross-site image block.
  const avatar = avatarUrl ? await fetch(avatarUrl, { signal: AbortSignal.timeout(6000) })
    .then(async r => (r.ok ? `data:${r.headers.get('content-type') ?? 'image/jpeg'};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}` : ''))
    .catch(() => '') : '';

  const brand = c.brandingSettings ?? {};
  const channel: SurfChannel = {
    id: c.id, name, handle: c.snippet.customUrl ?? '', avatar, since: c.snippet.publishedAt,
    subs: c.statistics.hiddenSubscriberCount || c.statistics.subscriberCount == null ? null : Number(c.statistics.subscriberCount),
    views: Number(c.statistics.viewCount ?? 0), uploads: Number(c.statistics.videoCount ?? 0),
    hasTrailer: !!brand.channel?.unsubscribedTrailer,
    hasAbout: (c.snippet.description ?? '').trim().length >= 80,
    hasBanner: !!brand.image?.bannerExternalUrl,
    playlists: playlists.items?.length ?? 0, past,
  };
  return buildSurf(channel, recent, popular, pickComments(raw, new Map(listen.map(v => [v.id, v.song]))), Date.now(),
    pick(firstIds).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] ?? null);
}

async function wikidata(params: Record<string, string>) {
  const r = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', ...params })}`, {
    headers: { 'User-Agent': 'ChannelSurf/1.0 (https://channel-surf.vercel.app)' }, signal: AbortSignal.timeout(5000),
  });
  return r.ok ? r.json() : null;
}

/** Wikidata lists official YouTube channels for most known artists, and is free to use. Only ever a hint: YouTube has the last word. */
async function wikidataChannels(name: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    // Punctuation can be read as a search instruction, so only words go through.
    const words = name.replace(/[":~*?\\/!|()[\]{}<>+&-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!words) return out;
    const hits = await wikidata({ action: 'query', list: 'search', srlimit: '4', srprop: 'titlesnippet', srsearch: `${words} haswbstatement:P2397` });
    await Promise.all((hits?.query?.search ?? []).map(async (x: any) => {
      const c = await wikidata({ action: 'wbgetclaims', entity: x.title, property: 'P2397' }).catch(() => null);
      for (const claim of c?.claims?.P2397 ?? []) {
        const id = claim.mainsnak?.datavalue?.value;
        if (/^UC[\w-]{22}$/.test(id) && out.size < 20) out.set(id, String(x.titlesnippet ?? '').replace(/<[^>]+>/g, ''));
      }
    }));
  } catch { /* no hint this time */ }
  return out;
}

/** Known channels and likely @s first. YouTube's own search only when those find nothing. */
async function findByName(name: string, maySearch: () => Promise<boolean>) {
  const h = nameKey(name), part = 'snippet,statistics,topicDetails';
  const tidy = (items: any[]) => items.map((c): Found => ({
    id: c.id, name: c.snippet.title, handle: c.snippet.customUrl ?? '', subs: Number(c.statistics.subscriberCount ?? 0), uploads: Number(c.statistics.videoCount ?? 0),
    music: (c.topicDetails?.topicCategories ?? []).some((t: string) => /music/i.test(t)),
  }));
  const guess = (handles: string[]) => Promise.all(handles.map(x => optional(yt('channels', { part, forHandle: '@' + x }), { items: [] })));
  const [[aka, known], first] = await Promise.all([
    wikidataChannels(name).then(async m => [m, m.size ? await optional(yt('channels', { part, id: Array.from(m.keys()).join(',') }), { items: [] }) : { items: [] }] as const),
    guess([h, `the${h}`, `${h}official`, `official${h}`, `${h}music`]),
  ]);
  const found = tidy([known, ...first].flatMap(f => f.items ?? [])).map(f => ({ ...f, aka: aka.get(f.id) }));
  const best = chooseChannel(name, found);
  if (best.go || best.maybe.some(m => m.subs >= 1000)) return best;
  if (!await maySearch()) return best;
  // If the search allowance has run out, that is no reason to turn everyone else away.
  const hits = await yt('search', { part: 'id', type: 'channel', maxResults: '8', q: name }).catch(() => ({ items: [] }));
  const ids = (hits.items ?? []).map((x: any) => x.id?.channelId).filter(Boolean);
  if (!ids.length) return best;
  const more = await optional(yt('channels', { part, id: ids.join(',') }), { items: [] });
  return chooseChannel(name, [...found, ...tidy(more.items ?? [])]);
}

/** The @ was close but not right. Try the usual endings and offer any that look like a real artist. */
async function closeHandles(handle: string) {
  const h = handle.toLowerCase().replace(/^the(?=.{4})/, '');
  const tries = [`${h}official`, `official${h}`, `${h}music`, `${h}band`, `the${h}`, `the${h}uk`, `the${h}official`, `${h}uk`, `${h}vevo`, h]
    .filter(x => x !== handle.toLowerCase());
  const found = await Promise.all(tries.map(x => optional(yt('channels', { part: 'snippet,statistics', forHandle: '@' + x }), { items: [] })));
  return found.flatMap(f => f.items ?? [])
    .map((c: any) => ({ name: c.snippet.title as string, handle: c.snippet.customUrl as string, subs: Number(c.statistics.subscriberCount ?? 0), n: Number(c.statistics.videoCount ?? 0) }))
    .filter(c => c.handle && c.subs >= 1000 && c.n > 0)
    .sort((a, b) => b.subs - a.subs)
    .slice(0, 3);
}

const say = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: NextRequest) {
  if (!KEY) return say(503, 'off');
  const typed = req.nextUrl.searchParams.get('c') ?? '';
  const name = parseArtistName(typed);
  let who = name ? null : parseChannelInput(typed);
  if (!who && !name) return say(400, 'handle');

  const keepKey = (w: { handle?: string; id?: string }) => `surf:v12:${w.id ?? w.handle!.toLowerCase()}`;
  // The title is worked out fresh, so better jokes do not wait for a saved copy to run out.
  // So are song names and the comment filter: a sad comment should not stay up because it was saved yesterday.
  const send = (r: Saved) => {
    const d = JSON.parse(JSON.stringify(r), (k, v) => (k === 'song' && typeof v === 'string' ? dropName(v, r.channel.name) : v)) as Saved;
    return NextResponse.json({ ...d, comments: mixComments(d.comments.filter(c => commentScore(c.text, c.likes) >= 0)), type: archetype(d) }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  };
  const store = await redis();
  // Without the store there are no limits, so do not open the quota to the public.
  if (!store) return say(503, 'off');
  try {
    // Names and handles both point at the channel, so an artist is looked up once however people ask for them.
    const nameAt = name ? `surf:name:${name.toLowerCase()}` : who?.handle ? `surf:find:@${who.handle.toLowerCase()}` : null;
    const knownId = nameAt ? await store.get<string>(nameAt) : null;
    if (knownId) who = { id: knownId };
    const fresh = (x: Saved | null) => !!x && x.edition === EDITION && Date.now() - Date.parse(x.at) < FRESH_MS;
    let saved = who && await store.get<Saved>(keepKey(who));
    if (saved && fresh(saved)) return send(saved);

    const now = new Date(), dayKey = `surf:day:${quotaDay(now)}`;
    // On a busy day, turns are kept for artists nobody has looked up yet, unless the saved copy is missing something new.
    if (saved?.edition === EDITION && Number(await store.get(dayKey) ?? 0) > DAILY_LOOKUPS / 2) return send(saved);
    // Channel Surf calls from its own server, so it passes the visitor along. Only used to share turns fairly.
    const visitor = (req.headers.get('x-surf-visitor') ?? req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim().slice(0, 45);
    const hourKey = `surf:hour:${now.toISOString().slice(0, 13)}:${visitor}`;
    const [mine, today] = await Promise.all([store.incr(hourKey), store.incr(dayKey)]);
    await Promise.all([store.expire(hourKey, 3600), store.expire(dayKey, 172_800)]);
    if (mine > HOURLY_PER_VISITOR || today > DAILY_LOOKUPS) {
      if (!saved && today > DAILY_LOOKUPS) await broke('surf', 'our daily limit on lookups');
      return saved ? send(saved) : say(429, mine > HOURLY_PER_VISITOR ? 'slow' : 'full');
    }

    if (!who) {
      const { go, maybe, guess } = await findByName(name!, async () => {
        const searches = `surf:search:${quotaDay(now)}`;
        const n = await store.incr(searches);
        await store.expire(searches, 172_800);
        return n <= DAILY_SEARCHES;
      });
      if (!go) return NextResponse.json({ error: guess ? 'close' : maybe.length ? 'which' : 'missing', maybe: maybe.map(m => ({ name: m.name, handle: m.handle || m.id, subs: m.subs })) }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
      who = { id: go.id };
      if (go.aka && nameKey(go.aka) !== nameKey(go.name)) await store.hset('surf:called', { [go.id]: go.aka });
      await store.set(nameAt!, go.id, { ex: 30 * 86_400 });
      saved = await store.get<Saved>(keepKey(who));
      if (saved && fresh(saved)) { await store.decr(dayKey); return send(saved); }
    }

    const read = await readChannel(who, id => store.hget<string>('surf:called', id), async (id, find) => {
      const key = `surf:first:${id}`, had = await store.get<string[]>(key);
      if (had) return had;
      const ids = await find();
      await store.set(key, ids, { ex: 90 * 86_400 });
      return ids;
    });
    const result = read && { ...read, edition: EDITION };
    if (!result?.hits.length) {
      const maybe = who.handle ? await closeHandles(who.handle) : [];
      return NextResponse.json({ error: result ? 'empty' : 'missing', maybe }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const at = [nameAt, result.channel.handle && `surf:find:${result.channel.handle.toLowerCase()}`].filter((x): x is string => !!x);
    await Promise.all([store.set(keepKey({ id: result.channel.id }), result, { ex: KEEP_SECONDS }), ...at.map(x => store.set(x, result.channel.id, { ex: 30 * 86_400 })), store.sadd('surf:known', result.channel.id), store.hset('fans:names', { [result.channel.id]: result.channel.name })]);
    return send(result);
  } catch (e) {
    console.error('[surf]', e instanceof Error ? e.message : e); await broke('surf', e instanceof YouTubeError && /quota|rateLimit/i.test(e.reason) ? 'YouTube’s daily limit' : 'loading an artist');
    return say(e instanceof YouTubeError && /quota|rateLimit/i.test(e.reason) ? 429 : 502, e instanceof YouTubeError && /quota|rateLimit/i.test(e.reason) ? 'full' : 'broke');
  }
}
