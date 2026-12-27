import type { RecentUpload } from './artists';
import { classifyUploadFormat, type UploadFormat } from './formatClassifier';

/**
 * The one kind of video a channel is going without, in a line anyone can read. It looks at what the channel has made
 * before and what people are getting instead, so it's a gap for this artist and not a checklist. "Can't find" is all we can say.
 */
const DAY = 86_400_000;
/** Filmed at a show or a session, going by the title. */
export const ONSTAGE = /\blive (?:from|at|in|on|session|version|performance)\b|[([]live\b|\btiny desk\b|\bin concert\b|\bfestival\b/i;
const KINDS: [UploadFormat, string][] = [['omv', 'music video'], ['lyric', 'lyric video'], ['live', 'live video'], ['acoustic', 'acoustic version'], ['visualiser', 'visualiser'], ['bts', 'behind the scenes']];
const isFull = (u: RecentUpload) => u.durationSec > 62 && classifyUploadFormat(u) !== 'short';
const at = (u: RecentUpload) => Date.parse(u.publishedAt);
const newestFirst = (list: RecentUpload[]) => [...list].sort((a, b) => at(b) - at(a));

/** How many of each kind of full-length video there are, and the newest. */
export function kindsOut(uploads: RecentUpload[]) {
  const full = newestFirst(uploads.filter(u => u.live !== 'upcoming' && isFull(u)));
  return { newest: full[0], kinds: KINDS.map(([kind, name]) => { const all = full.filter(u => classifyUploadFormat(u) === kind); return { kind, name, count: all.length, newest: all[0] as RecentUpload | undefined }; }) };
}

const KIND: Record<string, UploadFormat> = { LYRIC_VIDEO: 'lyric', VISUALIZER: 'visualiser', LIVE: 'live' };

export type Missing = { what: string; says: string };
/** `whole` when we hold the channel's full history, not only its recent uploads. `best` is the kind that does best here after the
 *  main video: when that's the one that stopped, the line says so, or it reads as if the page disagrees with itself. */
export function whatsMissing(uploads: RecentUpload[], whole: boolean, now = Date.now(), best?: string): Missing | null {
  const out = newestFirst(uploads.filter(u => u.live !== 'upcoming')), { newest, kinds } = kindsOut(out);
  if (out.length < 5) return null;
  const since = (u?: RecentUpload) => u ? (now - at(u)) / DAY : Infinity;
  const month = (u: RecentUpload) => new Date(u.publishedAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shorts = out.filter(u => !isFull(u)), lately = shorts.filter(u => since(u) <= 240), stage = lately.filter(u => ONSTAGE.test(u.title)).length;
  const live = kinds.find(k => k.kind === 'live')!;

  if (stage >= 2 && since(live.newest) > 180) return { what: 'Live', says: `Live. There are Shorts from shows, but ${live.newest ? `we can’t find a full live video since ${month(live.newest)}` : `${whole ? 'we can’t find a full live video' : 'no full live video in the uploads we can see'}`}` };
  if (lately.length >= 5 && since(newest) > 90) return { what: 'Full-length videos', says: newest ? `Full-length videos. It’s been nothing but Shorts since ${month(newest)}` : 'Full-length videos. Every upload we can see is a Short' };

  // Something they used to make, that stopped while the songs kept coming.
  const songs = out.filter(u => ['omv', 'audio'].includes(classifyUploadFormat(u)));
  const stopped = kinds.filter(k => ['lyric', 'live', 'acoustic', 'visualiser'].includes(k.kind) && k.count >= 2 && since(k.newest) > 180)
    .map(k => ({ k, after: songs.filter(u => at(u) > at(k.newest!)).length })).filter(x => x.after >= 2).sort((a, b) => b.k.count - a.k.count)[0];
  if (stopped) return { what: `${stopped.k.name.charAt(0).toUpperCase()}${stopped.k.name.slice(1)}s`, says: `${stopped.k.name.charAt(0).toUpperCase()}${stopped.k.name.slice(1)}s${best && KIND[best] === stopped.k.kind ? ', which do well here' : ''}. The last one we can find is from ${month(stopped.k.newest!)}, and ${stopped.after} songs have come out since` };
  if (since(newest) <= 60 && since(shorts[0]) > 60) return { what: 'Shorts', says: shorts[0] ? `Shorts. There hasn’t been one since ${month(shorts[0])}` : `Shorts. ${whole ? 'We can’t find any' : 'There aren’t any in the uploads we can see'}` };
  return null;
}
