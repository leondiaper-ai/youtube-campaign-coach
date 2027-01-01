import type { RecentUpload } from '@/lib/artists';
import { neat } from './shape';

/**
 * The videos and artists an answer talks about, so people can go and look. Found in our own lists by reading the finished
 * answer, never asked of Claude, so a link is always real and only ever to something this person can already open.
 */
export type Look = { videos: { id: string; title: string; views: number; short: boolean; artist?: string }[]; artists: { name: string; href: string }[] };
export type LookIn = { /** Left out on an artist's own page. */ artists?: { name: string; href: string }[]; videos: { artist: string; uploads: RecentUpload[] }[] };

const letter = new RegExp('[\\p{L}\\p{N}]', 'u');
const plain = (s: string) => ` ${s.toLowerCase().normalize('NFKD').replace(new RegExp('\\p{M}', 'gu'), '').replace(/['’]/g, '').replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), ' ').trim()} `;
/** "KayMuni Official" gets called KayMuni, and "pendulumlive" Pendulum. Capitals count, or an artist called "bed" is in half the answers. */
const called = (name: string) => {
  const full = name.trim(), short = full.replace(/^the /i, '').replace(/ ?(?:official|music|topic|tv|live|band|records)$/i, '').replace(/[ -]+$/, ''), latin = short.replace(/[^\u0000-\u024f]+/g, ' ').trim();
  const forms = [full, short, latin].flatMap(n => [n, n.charAt(0).toUpperCase() + n.slice(1)]);
  return Array.from(new Set(forms)).filter(n => n.length > 2 && n !== n.toLowerCase());
};
const placeOf = (text: string, name: string) => {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) if (!letter.test(text[at - 1] ?? '') && !letter.test(text[at + name.length] ?? '')) return at;
  return -1;
};

export function lookFor(answer: string, { artists = [], videos }: LookIn): Look {
  const text = neat(answer);
  const named = <T,>(list: T[], nameOf: (x: T) => string) => list.map(x => ({ x, at: Math.min(...called(nameOf(x)).map(n => placeOf(text, n)).filter(i => i >= 0), Infinity) })).filter(f => f.at < Infinity).sort((a, b) => a.at - b.at).map(f => f.x);
  const who = named(artists, a => a.name).slice(0, 3);
  // A song title alone could be anybody's, so it's looked for under the artists the answer names.
  const theirs = named(videos, v => v.artist), from = (videos.length === 1 ? videos : theirs).flatMap(v => v.uploads.filter(u => u.live !== 'upcoming').map(u => ({ u, artist: v.artist })));
  const found: Look['videos'] = [];
  for (const line of text.split('\n')) for (const [, quote] of Array.from(line.matchAll(/“([^”]{2,80})”/g))) {
    const song = plain(quote), said = new Set(plain(line).trim().split(' ')), wantsShort = /\bShorts?\b/.test(line) && !/\bfull\b/i.test(line);
    if (song.length < 5) continue;
    const best = from.filter(({ u }) => plain(u.title).includes(song)).map(f => {
      const short = f.u.durationSec <= 62, extra = Array.from(new Set(plain(f.u.title).replace(song, ' ').trim().split(' '))).filter(w => w.length > 2 && said.has(w)).length;
      return { ...f, short, fit: extra * 2 - (short && !wantsShort ? 1 : 0) };
    }).sort((a, b) => b.fit - a.fit || b.u.viewCount - a.u.viewCount)[0];
    if (best && !found.some(v => v.id === best.u.id)) found.push({ id: best.u.id, title: best.u.title, views: best.u.viewCount, short: best.short, artist: videos.length === 1 ? undefined : best.artist });
  }
  // One song said three times is one video to watch.
  return { videos: found.slice(0, 3), artists: who };
}
