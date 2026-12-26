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
  // A guessed @ often belongs to an empty lookalike. Carry on by name, and keep it only if nothing better turns up.
  let empty: Found[] = [];
  if (exact && (!name || /^@|youtube\.com/i.test(typed.trim()))) {
    const hit = keep(await yt('channels', { part: PART, ...(exact.id ? { id: exact.id } : { forHandle: `@${exact.handle}` }) }));
    empty = hit.filter(f => f.uploads < 5);
    if (hit.length > empty.length) return hit.map(f => card(f, avatars.get(f.id)));
  }
  const want = empty[0]?.name || (name ?? exact?.handle);
  if (!want) return [];
  const h = nameKey(want);
  const guesses = await Promise.all([h, `the${h}`, `${h}official`, `official${h}`, `${h}music`, `${h}vevo`].map(x => maybe(yt('channels', { part: PART, forHandle: `@${x}` }))));
  let found = guesses.flatMap(keep);
  const settled = (fs: Found[]) => { const c = chooseChannel(want, fs); return c.go ? [c.go, ...fs.filter(f => f.id !== c.go!.id && nameKey(f.name) === nameKey(want) && !/vevo$/i.test(f.handle) && f.subs >= c.go!.subs / 4 && f.uploads > 20)] : c.maybe; };
  let list = settled(found);
  if (!list.some(f => f.subs >= 1000) && await maySearch()) {
    const s = await maybe(yt('search', { part: 'id', type: 'channel', maxResults: '8', q: want }));
    const ids = (s?.items ?? []).map((x: any) => x.id?.channelId).filter(Boolean);
    if (ids.length) { found = [...found, ...keep(await yt('channels', { part: PART, id: ids.join(',') }))]; list = settled(found); }
  }
  const real = list.filter(f => f.uploads >= 5);
  return Array.from(new Map((real.length ? real : list.length ? list : empty).map(f => [f.id, f])).values()).slice(0, 3).map(f => card(f, avatars.get(f.id)));
}

async function ids(playlistId: string, max: number): Promise<string[]> {
  const out: string[] = []; let pageToken = '';
  do {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId, ...(pageToken && { pageToken }) });
    out.push(...(j.items ?? []).map((x: any) => x.contentDetails.videoId)); pageToken = j.nextPageToken ?? '';
  } while (pageToken && out.length < max);
  return out;
}
function upload(v: any, shorts: Set<string> | null): Upload[] {
  if (v.snippet.liveBroadcastContent !== 'none' || v.statistics?.viewCount == null) return [];
  const dur = parseIsoDuration(v.contentDetails?.duration), live = !!v.liveStreamingDetails?.actualStartTime;
  return [{
    id: v.id, title: v.snippet.title, at: v.snippet.publishedAt, dur, short: shorts ? shorts.has(v.id) : dur > 0 && dur <= 60,
    views: Number(v.statistics.viewCount), likes: Number(v.statistics.likeCount ?? 0), comments: Number(v.statistics.commentCount ?? 0),
    desc: (v.snippet.description ?? '').slice(0, 1200), premiere: live && dur < 1200, stream: live && dur >= 1200, cc: v.contentDetails?.caption === 'true', hd: !!v.snippet.thumbnails?.maxres,
  }];
}
const remark = (x: any, videoId: string, channel: string): Remark => { const s = x.snippet.topLevelComment.snippet; return { text: (s.textDisplay ?? '').slice(0, 300), likes: Number(s.likeCount ?? 0), at: s.publishedAt, videoId, byArtist: s.authorChannelId?.value === channel }; };

/** What's gone up since a date, and what people are saying about it. About ten units, so a live page can be opened often. */
export async function readSince(id: string, since: number, focus: (list: Upload[]) => string[]): Promise<ChannelRead | null> {
  const c = (await yt('channels', { part: 'snippet,statistics,contentDetails', id })).items?.[0]; if (!c) return null;
  const key = (c.id as string).slice(2), all = c.contentDetails?.relatedPlaylists?.uploads ?? `UU${key}`, got: { id: string; at: string }[] = [];
  let pageToken = '';
  // Newest first, so stop at the first page that's all older than the window. The last few before it are kept for a quiet week.
  for (let n = 0; n < 8; n++) {
    const j = await yt('playlistItems', { part: 'contentDetails', maxResults: '50', playlistId: all, ...(pageToken && { pageToken }) });
    got.push(...(j.items ?? []).map((x: any) => ({ id: x.contentDetails.videoId, at: x.contentDetails.videoPublishedAt ?? '' }))); pageToken = j.nextPageToken ?? '';
    if (!pageToken || got.some(g => g.at && Date.parse(g.at) < since)) break;
  }
  const want = got.filter((g, i) => i < 10 || !g.at || Date.parse(g.at) >= since).map(g => g.id), shorts = await maybe(ids(`UUSH${key}`, Math.max(50, want.length)));
  const batches: string[][] = []; for (let i = 0; i < want.length; i += 50) batches.push(want.slice(i, i + 50));
  const set = shorts ? new Set(shorts) : null, uploads = (await Promise.all(batches.map(b => yt('videos', { part: 'snippet,statistics,contentDetails,liveStreamingDetails', id: b.join(',') })))).flatMap(j => j.items ?? []).flatMap(v => upload(v, set));
  // The best-liked on each, plus the newest on the main one, so the page has something new to say.
  const top = focus(uploads).slice(0, 4), ask = [...top.map(v => [v, 'relevance', '60']), ...top.slice(0, 1).map(v => [v, 'time', '100'])], threads = await Promise.all(ask.map(([videoId, order, maxResults]) => maybe(yt('commentThreads', { part: 'snippet', videoId, order, maxResults, textFormat: 'plainText' }))));
  const th = c.snippet.thumbnails ?? {};
  return {
    at: new Date().toISOString(), uploads, playlists: null, pulse: {}, remarks: Array.from(new Map<string, Remark>(threads.flatMap((j, i) => (j?.items ?? []).map((x: any): [string, Remark] => [x.id, remark(x, ask[i][0], c.id)]))).values()),
    channel: { id: c.id, name: artistName(c.snippet.title), handle: c.snippet.customUrl ?? '', avatar: (th.medium ?? th.default)?.url ?? '', banner: '', subs: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0), views: Number(c.statistics.viewCount ?? 0), since: c.snippet.publishedAt, about: '', trailer: false, genres: [] },
  };
}

/** The newest uploads we read. Past this, the deep dive says how far back it goes. */
export const MAX_UPLOADS = 600;

export async function readChannel(id: string): Promise<ChannelRead | null> {
  const c = (await yt('channels', { part: 'snippet,statistics,contentDetails,brandingSettings,topicDetails', id })).items?.[0];
  if (!c) return null;
  const key = (c.id as string).slice(2), all = c.contentDetails?.relatedPlaylists?.uploads ?? `UU${key}`;
  // UUSH is YouTube's own list of a channel's Shorts, so nothing is called a Short on a guess. UULP is its most popular full-length videos.
  const [uploads, shorts, popular, lists, rows] = await Promise.all([
    ids(all, MAX_UPLOADS), maybe(ids(`UUSH${key}`, MAX_UPLOADS)), maybe(ids(`UULP${key}`, 50)),
    maybe(yt('playlists', { part: 'snippet,contentDetails', channelId: c.id, maxResults: '50' })),
    maybe(yt('channelSections', { part: 'snippet', channelId: c.id })),
  ]);
  const isShort = new Set(shorts ?? []);
  const wanted = Array.from(new Set([...uploads, ...(popular ?? [])]));
  const batches: string[][] = [];
  for (let i = 0; i < wanted.length; i += 50) batches.push(wanted.slice(i, i + 50));
  const details = (await Promise.all(batches.map(b => yt('videos', { part: 'snippet,statistics,contentDetails,liveStreamingDetails', id: b.join(',') })))).flatMap(j => j.items ?? []);
  const list = details.flatMap(v => upload(v, shorts ? isShort : null));

  // The biggest ones are checked line by line, so those keep the whole description.
  const whole = new Map<string, string>(details.map((v: any): [string, string] => [v.id, v.snippet?.description ?? '']));
  list.filter(u => !u.short).sort((a, b) => b.views - a.views).slice(0, 12).forEach(u => { u.desc = whole.get(u.id) ?? u.desc; });
  const long = list.filter(u => !u.short && u.comments > 10).sort((a, b) => b.views - a.views);
  const fresh = list.filter(u => !u.short && u.comments > 10).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 6);
  // Whatever's moving fastest right now, Shorts included, so a big moment comes with what people say about it.
  const quick = list.filter(u => u.comments > 20 && Date.now() - Date.parse(u.at) < 60 * 864e5).sort((a, b) => b.views / (Date.now() - Date.parse(b.at)) - a.views / (Date.now() - Date.parse(a.at))).slice(0, 3);
  const listen = Array.from(new Set([...long.slice(0, 7), ...fresh, ...quick]));
  const threads = await Promise.all(listen.map(u => maybe(yt('commentThreads', { part: 'snippet', videoId: u.id, order: 'relevance', maxResults: '60', textFormat: 'plainText' }))));
  const newest = await Promise.all(long.slice(0, 6).map(u => maybe(yt('commentThreads', { part: 'snippet', videoId: u.id, order: 'time', maxResults: '100', textFormat: 'plainText' }))));
  const remarks: Remark[] = threads.flatMap((j, i) => (j?.items ?? []).map((x: any) => remark(x, listen[i].id, c.id)));
  const now = Date.now(), pulse: ChannelRead['pulse'] = {};
  newest.forEach((j, i) => { if (j?.items) pulse[long[i].id] = { read: j.items.length, last30: j.items.filter((x: any) => now - Date.parse(x.snippet.topLevelComment.snippet.publishedAt) <= 30 * 864e5).length }; });

  const th = c.snippet.thumbnails ?? {}, brand = c.brandingSettings ?? {};
  return {
    at: new Date(now).toISOString(),
    channel: {
      id: c.id, name: artistName(c.snippet.title), handle: c.snippet.customUrl ?? '', avatar: (th.medium ?? th.default)?.url ?? '', banner: brand.image?.bannerExternalUrl ?? '',
      subs: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0), views: Number(c.statistics.viewCount ?? 0), since: c.snippet.publishedAt,
      about: (c.snippet.description ?? '').slice(0, 600), trailer: !!brand.channel?.unsubscribedTrailer, featured: brand.channel?.unsubscribedTrailer ?? null, ...(rows?.items ? { shelves: rows.items.length } : {}),
      genres: (c.topicDetails?.topicCategories ?? []).map((u: string) => decodeURIComponent(u.split('/').pop() ?? '').replace(/_/g, ' ')),
    },
    uploads: list, playlists: lists ? (lists.items ?? []).map((p: any) => ({ title: p.snippet.title, count: p.contentDetails?.itemCount ?? 0 })) : null, remarks, pulse,
  };
}

/** Black bands top and bottom, as a share of the height. Only counts when both ends agree. */
export function barsIn(px: Uint8Array | Buffer, w: number, h: number): number {
  const black = (y: number) => { let s = 0; for (let x = 0; x < w * 3; x++) s += px[y * w * 3 + x]; return s / (w * 3) < 9; };
  let top = 0, bottom = 0;
  while (top < h / 4 && black(top)) top++;
  while (bottom < h / 4 && black(h - 1 - bottom)) bottom++;
  const n = Math.min(top, bottom);
  return n && Math.abs(top - bottom) <= 2 && n < h / 4 ? n / h : 0;
}
/** The same down the sides, for older videos shot narrower than the frame. */
export function sidesIn(px: Uint8Array | Buffer, w: number, h: number): number {
  const turned = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) turned[(x * h + y) * 3 + k] = px[(y * w + x) * 3 + k];
  return barsIn(turned, h, w);
}
/** How much fine edge there is. Motion blur has almost none. */
export function crispness(g: Uint8Array | Buffer, w: number, h: number): number {
  let s = 0, n = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = y * w + x; s += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]); n++; }
  return s / n;
}

/**
 * Thumbnails often carry big lettering. YouTube also keeps three plain stills from inside each video,
 * so look at those and use the one with the most going on.
 */
export async function readFrames(videoIds: string[], hd: (id: string) => boolean, isShort: (id: string) => boolean = () => false, flat: (id: string) => boolean = () => false): Promise<Record<string, Frame>> {
  const sharp = await import('sharp').then(m => m.default).catch(() => null);
  if (!sharp) return {};
  const look = async (id: string, n: 0 | 1 | 2 | 3) => {
    const file = isShort(id) ? 'oardefault' : hd(id) ? (n ? `maxres${n}` : 'maxresdefault') : (n ? `hq${n}` : 'hqdefault');
    try {
      const r = await fetch(`https://i.ytimg.com/vi/${id}/${file}.jpg`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) return null;
      const file2 = sharp(Buffer.from(await r.arrayBuffer()));
      const small = await file2.clone().resize(96, 54, { fit: 'cover' }).removeAlpha().raw().toBuffer();
      const bars = barsIn(small, 96, 54), sides = n || isShort(id) ? sidesIn(small, 96, 54) : 0, zoom = Math.min(1.5, Math.max(1, 1 / (1 - 2 * Math.max(bars, sides))));
      const kept = small.subarray(Math.round(54 * bars) * 96 * 3, (54 - Math.round(54 * bars)) * 96 * 3);
      const c = coloursOf(kept, 3);
      const grey = await file2.clone().resize(320, 180, { fit: 'cover' }).greyscale().raw().toBuffer();
      // Too dark, too bright, nearly flat or motion-blurred makes a poor picture.
      const score = c.detail + Math.min(30, crispness(grey, 320, 180)) - Math.max(0, 48 - c.light) * 1.2 - Math.max(0, c.light - 185) * 0.8;
      return { n, colours: c.colours, light: c.light, score, zoom: zoom > 1.03 ? Number((zoom + 0.02).toFixed(2)) : 1 };
    } catch { return null; }
  };
  const out: Record<string, Frame> = {};
  await Promise.all(Array.from(new Set(videoIds)).slice(0, 60).map(async id => {
    // A lyric video or visualiser is closest to its sleeve in its own thumbnail.
    const tries = await Promise.all(hd(id) && !isShort(id) && !flat(id) ? [look(id, 1), look(id, 2), look(id, 3), look(id, 0)] : [look(id, 0)]);
    const ok = tries.filter((f): f is NonNullable<typeof f> => !!f);
    const stills = ok.filter(f => f.n > 0 && f.score > 12).sort((a, b) => b.score - a.score);
    const pick = stills[0] ?? ok.find(f => f.n === 0) ?? ok[0];
    if (pick) out[id] = { n: pick.n, colours: pick.colours, light: pick.light, zoom: pick.zoom };
  }));
  return out;
}

/** The two pictures an artist chooses to stand behind: the banner and the one on the channel. */
export const sized = (url: string, w: number) => (/(googleusercontent|ggpht)\.com\//.test(url) ? `${url.replace(/=[^=/]*$/, '')}=${w > 1000 ? 'w' : 's'}${w}` : url);
export async function readArt(channel: ChannelRead['channel']): Promise<Record<string, Frame>> {
  const sharp = await import('sharp').then(m => m.default).catch(() => null), out: Record<string, Frame> = {};
  if (!sharp) return out;
  await Promise.all(([['@avatar', channel.avatar, 400], ['@banner', channel.banner, 1280]] as const).map(async ([key, url, w]) => {
    if (!url) return;
    try {
      const r = await fetch(sized(url, w), { signal: AbortSignal.timeout(6000) }); if (!r.ok) return;
      const px = await sharp(Buffer.from(await r.arrayBuffer())).resize(96, key === '@avatar' ? 96 : 54, { fit: 'cover' }).removeAlpha().raw().toBuffer(), c = coloursOf(px, 3);
      // A plain black or white strip is a colour to go by, but not a picture to fill a cover with.
      if (key === '@banner' && c.detail < 14) return;
      out[key] = { n: 0, colours: c.colours, light: c.light };
    } catch { /* The videos still have plenty to go on. */ }
  }));
  return out;
}
