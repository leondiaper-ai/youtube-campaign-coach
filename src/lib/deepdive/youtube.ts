/** Reads one channel from the public YouTube Data API. Only this file and look frames touch the network. */
import { artistName, chooseChannel, nameKey, parseArtistName, parseChannelInput, parseIsoDuration, type Found } from '../surf';
import { coloursOf } from './look';
import type { ChannelRead, Frame, Remark, Upload } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const API = 'https://www.googleapis.com/youtube/v3/';
export class YouTubeError extends Error { constructor(public status: number, public reason: string) { super(`YouTube ${status} ${reason}`); } }
export const outOfQuota = (e: unknown) => e instanceof YouTubeError && /quota|rateLimit/i.test(e.reason);

async function yt(path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('key', process.env.YOUTUBE_API_KEY ?? '');
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new YouTubeError(r.status, (await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? 'unknown');
  return r.json();
}
/** A list some channels simply don't have. Null means "couldn't tell", which is never reported as "none". */
async function maybe<T>(work: Promise<T>): Promise<T | null> { try { return await work; } catch (e) { if (outOfQuota(e)) throw e; return null; } }

const PART = 'snippet,statistics,topicDetails';
const tidy = (items: any[]): Found[] => (items ?? []).map(c => ({
  id: c.id, name: c.snippet.title, handle: c.snippet.customUrl ?? '', subs: Number(c.statistics.subscriberCount ?? 0), uploads: Number(c.statistics.videoCount ?? 0),
  music: (c.topicDetails?.topicCategories ?? []).some((x: string) => /music/i.test(x)),
}));
const card = (f: Found, avatar = '') => ({ id: f.id, name: artistName(f.name), handle: f.handle, subs: f.subs, uploads: f.uploads, avatar });

/** An @, a link or a name. Always shows who we found, so nobody waits for the wrong artist. */
export async function findChannels(typed: string, maySearch: () => Promise<boolean>) {
  const avatars = new Map<string, string>();
  const keep = (j: any) => { for (const c of j?.items ?? []) avatars.set(c.id, c.snippet.thumbnails?.medium?.url ?? c.snippet.thumbnails?.default?.url ?? ''); return tidy(j?.items); };
  const link = typed.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/)([\w-]{11})/);
  if (link) {
    const v = await yt('videos', { part: 'snippet', id: link[1] });
    const id = v.items?.[0]?.snippet?.channelId;
    return id ? keep(await yt('channels', { part: PART, id })).map(f => card(f, avatars.get(f.id))) : [];
  }
  const name = parseArtistName(typed), exact = parseChannelInput(typed);
  if (exact && (!name || /^@|youtube\.com/i.test(typed.trim()))) {
    const hit = keep(await yt('channels', { part: PART, ...(exact.id ? { id: exact.id } : { forHandle: `@${exact.handle}` }) }));
    if (hit.length) return hit.map(f => card(f, avatars.get(f.id)));
  }
  const want = name ?? exact?.handle;
  if (!want) return [];
  const h = nameKey(want);
  const guesses = await Promise.all([h, `the${h}`, `${h}official`, `official${h}`, `${h}music`, `${h}vevo`].map(x => maybe(yt('channels', { part: PART, forHandle: `@${x}` }))));
  let found = guesses.flatMap(keep);
  const settled = (fs: Found[]) => { const c = chooseChannel(want, fs); return c.go ? [c.go, ...fs.filter(f => f.id !== c.go!.id && nameKey(f.name) === nameKey(want) && f.subs >= 1000)] : c.maybe; };
  let list = settled(found);
  if (!list.some(f => f.subs >= 1000) && await maySearch()) {
    const s = await maybe(yt('search', { part: 'id', type: 'channel', maxResults: '8', q: want }));
    const ids = (s?.items ?? []).map((x: any) => x.id?.channelId).filter(Boolean);
    if (ids.length) { found = [...found, ...keep(await yt('channels', { part: PART, id: ids.join(',') }))]; list = settled(found); }
  }
  return Array.from(new Map(list.map(f => [f.id, f])).values()).slice(0, 3).map(f => card(f, avatars.get(f.id)));
}

async function ids(playlistId: string, max: number): Promise<string[]> {
  const out: string[] = []; let pageToken = '';
  do {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId, ...(pageToken && { pageToken }) });
    out.push(...(j.items ?? []).map((x: any) => x.contentDetails.videoId)); pageToken = j.nextPageToken ?? '';
  } while (pageToken && out.length < max);
  return out;
}
/** The newest uploads we read. Past this, the deep dive says how far back it goes. */
export const MAX_UPLOADS = 600;

export async function readChannel(id: string): Promise<ChannelRead | null> {
  const c = (await yt('channels', { part: 'snippet,statistics,contentDetails,brandingSettings,topicDetails', id })).items?.[0];
  if (!c) return null;
  const key = (c.id as string).slice(2), all = c.contentDetails?.relatedPlaylists?.uploads ?? `UU${key}`;
  // UUSH is YouTube's own list of a channel's Shorts, so nothing is called a Short on a guess. UULP is its most popular full-length videos.
  const [uploads, shorts, popular, lists] = await Promise.all([
    ids(all, MAX_UPLOADS), maybe(ids(`UUSH${key}`, MAX_UPLOADS)), maybe(ids(`UULP${key}`, 50)),
    maybe(yt('playlists', { part: 'snippet,contentDetails', channelId: c.id, maxResults: '50' })),
  ]);
  const isShort = new Set(shorts ?? []);
  const wanted = Array.from(new Set([...uploads, ...(popular ?? [])]));
  const batches: string[][] = [];
  for (let i = 0; i < wanted.length; i += 50) batches.push(wanted.slice(i, i + 50));
  const details = (await Promise.all(batches.map(b => yt('videos', { part: 'snippet,statistics,contentDetails,liveStreamingDetails', id: b.join(',') })))).flatMap(j => j.items ?? []);
  const list: Upload[] = details.filter((v: any) => v.snippet.liveBroadcastContent === 'none' && v.statistics?.viewCount != null).map((v: any) => {
    const dur = parseIsoDuration(v.contentDetails?.duration);
    return {
      id: v.id, title: v.snippet.title, at: v.snippet.publishedAt, dur, short: shorts ? isShort.has(v.id) : dur > 0 && dur <= 60,
      views: Number(v.statistics.viewCount), likes: Number(v.statistics.likeCount ?? 0), comments: Number(v.statistics.commentCount ?? 0),
      desc: (v.snippet.description ?? '').slice(0, 1200), premiere: !!v.liveStreamingDetails?.actualStartTime && dur < 1200, hd: !!v.snippet.thumbnails?.maxres,
    };
  });

  const long = list.filter(u => !u.short && u.comments > 10).sort((a, b) => b.views - a.views);
  const fresh = list.filter(u => !u.short && u.comments > 10).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 6);
  const listen = Array.from(new Set([...long.slice(0, 7), ...fresh]));
  const threads = await Promise.all(listen.map(u => maybe(yt('commentThreads', { part: 'snippet', videoId: u.id, order: 'relevance', maxResults: '60', textFormat: 'plainText' }))));
  const newest = await Promise.all(long.slice(0, 6).map(u => maybe(yt('commentThreads', { part: 'snippet', videoId: u.id, order: 'time', maxResults: '100', textFormat: 'plainText' }))));
  const remarks: Remark[] = threads.flatMap((j, i) => (j?.items ?? []).map((x: any) => {
    const s = x.snippet.topLevelComment.snippet;
    return { text: (s.textDisplay ?? '').slice(0, 300), likes: Number(s.likeCount ?? 0), at: s.publishedAt, videoId: listen[i].id, byArtist: s.authorChannelId?.value === c.id };
  }));
  const now = Date.now(), pulse: ChannelRead['pulse'] = {};
  newest.forEach((j, i) => { if (j?.items) pulse[long[i].id] = { read: j.items.length, last30: j.items.filter((x: any) => now - Date.parse(x.snippet.topLevelComment.snippet.publishedAt) <= 30 * 864e5).length }; });

  const th = c.snippet.thumbnails ?? {}, brand = c.brandingSettings ?? {};
  return {
    at: new Date(now).toISOString(),
    channel: {
      id: c.id, name: artistName(c.snippet.title), handle: c.snippet.customUrl ?? '', avatar: (th.medium ?? th.default)?.url ?? '', banner: brand.image?.bannerExternalUrl ?? '',
      subs: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0), views: Number(c.statistics.viewCount ?? 0), since: c.snippet.publishedAt,
      about: (c.snippet.description ?? '').slice(0, 600), trailer: !!brand.channel?.unsubscribedTrailer,
      genres: (c.topicDetails?.topicCategories ?? []).map((u: string) => decodeURIComponent(u.split('/').pop() ?? '').replace(/_/g, ' ')),
    },
    uploads: list, playlists: lists ? (lists.items ?? []).map((p: any) => ({ title: p.snippet.title, count: p.contentDetails?.itemCount ?? 0 })) : null, remarks, pulse,
  };
}

/**
 * Thumbnails often carry big lettering. YouTube also keeps three plain stills from inside each video,
 * so look at those and use the one with the most going on.
 */
export async function readFrames(videoIds: string[], hd: (id: string) => boolean): Promise<Record<string, Frame>> {
  const sharp = await import('sharp').then(m => m.default).catch(() => null);
  if (!sharp) return {};
  const look = async (id: string, n: 0 | 1 | 2 | 3) => {
    const file = hd(id) ? (n ? `maxres${n}` : 'maxresdefault') : (n ? `hq${n}` : 'hqdefault');
    try {
      const r = await fetch(`https://i.ytimg.com/vi/${id}/${file}.jpg`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) return null;
      const px = await sharp(Buffer.from(await r.arrayBuffer())).resize(64, 36, { fit: 'cover' }).removeAlpha().raw().toBuffer();
      const c = coloursOf(px, 3);
      // Too dark, too bright or nearly flat makes a poor picture.
      const score = c.detail - Math.max(0, 48 - c.light) * 1.2 - Math.max(0, c.light - 185) * 0.8;
      return { n, colours: c.colours, light: c.light, score };
    } catch { return null; }
  };
  const out: Record<string, Frame> = {};
  await Promise.all(Array.from(new Set(videoIds)).slice(0, 26).map(async id => {
    const tries = await Promise.all(hd(id) ? [look(id, 1), look(id, 2), look(id, 3), look(id, 0)] : [look(id, 0)]);
    const ok = tries.filter((f): f is NonNullable<typeof f> => !!f);
    const stills = ok.filter(f => f.n > 0 && f.score > 12).sort((a, b) => b.score - a.score);
    const pick = stills[0] ?? ok.find(f => f.n === 0) ?? ok[0];
    if (pick) out[id] = { n: pick.n, colours: pick.colours, light: pick.light };
  }));
  return out;
}
