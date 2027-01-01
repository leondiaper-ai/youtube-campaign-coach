import type { RecentUpload } from '@/lib/artists';
import { figure } from '@/lib/coach/ask';
import { classifyUploadFormat, type UploadFormat } from '@/lib/formatClassifier';
import { shortName } from '@/lib/nextMove';

/** What a channel's own history says, worked out here so Claude never has to count. */
const DAY = 86_400_000;
const NAMES: Partial<Record<UploadFormat, string>> = { omv: 'music video', lyric: 'lyric video', visualiser: 'visualiser', live: 'live video', acoustic: 'acoustic version', audio: 'audio', bts: 'behind the scenes' };
/** A song is out once one of these is. */
const MAIN: UploadFormat[] = ['omv', 'lyric', 'visualiser', 'audio'];
const plain = (s: string) => ` ${s.toLowerCase().normalize('NFKD').replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), ' ').trim()} `;
const at = (u: RecentUpload) => Date.parse(u.publishedAt);

type Song = { name: string; main: RecentUpload[]; all: RecentUpload[]; first: number };
/** Every song with a full video of its own, and everything whose title names it. */
function songsOf(artist: string, uploads: RecentUpload[]): Song[] {
  const out = uploads.filter(u => u.live !== 'upcoming' && Number.isFinite(at(u))).map(u => ({ u, kind: classifyUploadFormat(u), says: plain(u.title) })), songs = new Map<string, Song>();
  for (const { u, kind } of out) {
    const name = MAIN.includes(kind) ? shortName(u.title, artist) : null, key = name && plain(name);
    if (!name || !key || key.length < 5) continue;
    const song = songs.get(key) ?? { name, main: [], all: [], first: Infinity };
    song.main.push(u); song.first = Math.min(song.first, at(u)); songs.set(key, song);
  }
  for (const [key, song] of Array.from(songs)) song.all = out.filter(o => o.says.includes(key)).map(o => o.u);
  return Array.from(songs.values());
}
const offset = (days: number) => days === 0 ? 'release day' : `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ${days < 0 ? 'before' : 'after'}`;

/** How the last two songs were put out: what, how far from release day, and how it did. */
export function lastReleases(artist: string, uploads: RecentUpload[], now = Date.now()) {
  const shorts = uploads.filter(u => u.live !== 'upcoming' && classifyUploadFormat(u) === 'short');
  return songsOf(artist, uploads).filter(s => now - s.first < 540 * DAY).sort((a, b) => b.first - a.first).slice(0, 2).map(s => {
    const days = (u: RecentUpload) => Math.floor(at(u) / DAY) - Math.floor(s.first / DAY);
    const full = s.all.filter(u => classifyUploadFormat(u) !== 'short' && days(u) <= 90).sort((a, b) => at(a) - at(b)).slice(0, 6);
    const near = shorts.filter(u => days(u) >= -21 && days(u) <= 42), before = near.filter(u => days(u) < 0).length;
    return {
      song: s.name, out: new Date(s.first).toISOString().slice(0, 10),
      full_videos: full.map(u => `${NAMES[classifyUploadFormat(u)] ?? 'video'}, ${offset(days(u))}, ${figure(u.viewCount)} views so far`),
      shorts: near.length ? `${before} in the three weeks before, ${near.length - before} in the six weeks from release day` : 'we can’t find any in the three weeks before or six weeks after',
    };
  });
}

/** The biggest songs, what each has gained this week and what it has never had. */
export function songList(artist: string, uploads: RecentUpload[], moving: { title: string; gain: number }[] = []) {
  const total = (s: Song) => s.all.reduce((n, u) => n + u.viewCount, 0);
  return songsOf(artist, uploads).sort((a, b) => total(b) - total(a)).slice(0, 8).map(s => {
    const kinds = new Set(s.all.map(u => classifyUploadFormat(u))), gain = moving.filter(m => plain(m.title).includes(plain(s.name))).reduce((n, m) => n + m.gain, 0);
    const none = (['lyric', 'live', 'acoustic', 'short'] as const).filter(k => !kinds.has(k)).map(k => k === 'short' ? 'Short' : NAMES[k]);
    const newest = Math.max(...s.all.map(at));
    return `${s.name}: ${figure(total(s))} views in all, out ${new Date(s.first).toISOString().slice(0, 7)}, last upload ${new Date(newest).toISOString().slice(0, 7)}${gain ? `, +${figure(gain)} views this week` : ''}. ${none.length ? `We can’t find: ${none.join(', ')}` : 'It has had every kind'}`;
  });
}

/** What's really gone up each month, and the longest quiet spell. */
export function rhythm(uploads: RecentUpload[], now = Date.now()) {
  const out = uploads.filter(u => u.live !== 'upcoming' && at(u) <= now).sort((a, b) => at(a) - at(b)), since = now - 183 * DAY;
  if (!out.length || at(out[0]) > since) return {};
  const today = new Date(now), months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7));
  const marks = [since, ...out.map(at).filter(t => t > since), now], gaps = marks.slice(1).map((t, i) => ({ days: Math.round((t - marks[i]) / DAY), from: marks[i] })).sort((a, b) => b.days - a.days)[0];
  return {
    posting_by_month: months.map(m => { const mine = out.filter(u => u.publishedAt.startsWith(m)), s = mine.filter(u => classifyUploadFormat(u) === 'short').length; return `${m}: ${mine.length - s} full videos, ${s} Shorts${m === months[5] ? ' so far' : ''}`; }),
    longest_gap: gaps.days >= 14 ? `${gaps.days} days with nothing new, from ${new Date(gaps.from).toISOString().slice(0, 10)}` : undefined,
  };
}
