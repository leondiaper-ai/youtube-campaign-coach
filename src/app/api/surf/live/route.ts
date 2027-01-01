import { NextRequest, NextResponse } from 'next/server';
import { artistName, formatOf, parseIsoDuration, songName, SurfVideo } from '@/lib/surf';
import { comeStore, DREAM_ACTS, FRONT, WAS_THERE } from '@/lib/comeKeys';

/**
 * GET /api/surf/live?c=UC...
 *
 * Real live performances on an artist's own channel, for the pretend gigs in "come play here". Only ever played in YouTube's own player.
 * Reads up to 400 full-length uploads and the popular ones, about 20 units, and remembers the answer for three weeks.
 * Only for a channel whose fans we've already read, one of the eight on the front page or a time travel act, so it can't be used to spend the daily allowance.
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const KEY = process.env.YOUTUBE_API_KEY;
/** Performances that don't say "live" in the title. */
const SESSION = /from the basement|tiny desk|\bsessions?\b|unplugged|acoustic|live lounge|colou?rs show|glastonbury|coachella|lollapalooza|at the brits|on later|on jools/i;
const NOT_A_SHOW = /in conversation|official audio|\(audio\)|interview|behind the scenes|documentary/i;
const KEEP_SECONDS = 21 * 86_400, MOST = 14;
export type LiveVideo = { id: string; title: string; song: string; year: string; views: number };

/* eslint-disable @typescript-eslint/no-explicit-any */
async function yt(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: KEY! })) url.searchParams.set(k, v);
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`http_${r.status}`);
  return r.json();
}
/** YouTube's ready-made lists: UULF is full-length videos, newest first, and UULP the popular ones. Not every channel has both. */
async function list(playlistId: string, pages: number): Promise<string[]> {
  const ids: string[] = [];
  let pageToken = '';
  for (let i = 0; i < pages; i++) {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId, ...(pageToken && { pageToken }) }).catch(() => null);
    ids.push(...(j?.items ?? []).map((x: any) => x.contentDetails.videoId as string));
    pageToken = j?.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return ids;
}

export async function GET(req: NextRequest) {
  const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const c = req.nextUrl.searchParams.get('c') ?? '';
  const store = KEY ? await comeStore() : null;
  if (!store) return reply({ error: 'off' }, 404);
  if (!/^UC[\w-]{22}$/.test(c)) return reply({ error: 'bad channel' }, 400);
  const keep = `surf:come:live:v6:${c}`, saved = await store.get(keep);
  if (saved) return reply(saved);
  const known = DREAM_ACTS[c] ?? FRONT[c], read = known ? { name: known } : await store.get<{ name: string }>(`surf:come:read:${c}`);
  if (!read) return reply({ error: 'unknown' }, 404);
  try {
    const name = artistName(read.name), key = c.slice(2);
    const ids = Array.from(new Set((await Promise.all([list(`UULP${key}`, 2), list(`UULF${key}`, 8)])).flat())), groups: string[][] = [];
    for (let i = 0; i < ids.length; i += 50) groups.push(ids.slice(i, i + 50));
    const found = (await Promise.all(groups.map(g => yt('videos', { part: 'snippet,statistics,contentDetails,status', id: g.join(',') })))).flatMap(d => d.items ?? []);
    const songs = new Set<string>(), videos: LiveVideo[] = [], there: LiveVideo[] = [], real = WAS_THERE[c];
    for (const v of found.sort((a: any, b: any) => Number(b.statistics?.viewCount ?? 0) - Number(a.statistics?.viewCount ?? 0))) {
      const title = String(v.snippet.title), dur = parseIsoDuration(v.contentDetails?.duration), views = Number(v.statistics?.viewCount ?? 0), song = songName(title, name);
      const where = v.contentDetails?.regionRestriction;
      if (v.snippet.liveBroadcastContent !== 'none' || v.status?.embeddable === false || dur < 75 || dur > 14_400) continue;
      if (where?.blocked?.includes('GB') || (where?.allowed && !where.allowed.includes('GB'))) continue;
      // Footage of the night itself, for "time travel".
      if (real?.test(title) && !/trailer|interview|behind the scenes|documentary|teaser|official audio|inside look|second look/i.test(title) && there.length < 10) there.push({ id: v.id, title, song, year: String(v.snippet.publishedAt).slice(0, 4), views });
      if (dur > 5400) continue;
      const kind = formatOf({ id: v.id, title, song, at: v.snippet.publishedAt, views, likes: null, comments: null, dur, kind: 'video', embed: true, hasLinks: false } as SurfVideo, name);
      if (NOT_A_SHOW.test(title)) continue;
      if (kind !== 'live' && !(SESSION.test(title) && (!kind || kind === 'acoustic'))) continue;
      // One of each song, the best-watched, so the next gig isn't the same one again.
      const same = song.toLowerCase().replace(/\s*[([].*$/, '').trim();
      if (songs.has(same)) continue;
      songs.add(same);
      videos.push({ id: v.id, title, song, year: String(v.snippet.publishedAt).slice(0, 4), views });
    }
    const result = { channel: c, looked: ids.length, videos: videos.slice(0, MOST), there };
    await store.set(keep, result, { ex: KEEP_SECONDS });
    return reply(result);
  } catch (e) { console.error('come play here: live', (e as Error).message); return reply({ error: 'broke' }, 502); }
}
