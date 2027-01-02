/**
 * Where the work goes against where the views come from. The one comparison most teams have never seen for their own
 * channel, so it's said in two numbers. Also how a DJ's channel talks, because sets do there what live versions do for a band.
 */
import { cap, DAY, median, short, t, words, type Analysis } from './analyse';
import { next } from './chapters';
import type { Clip, Format, Slide } from './types';

const SONGS: Format[] = ['omv', 'lyric', 'visualiser', 'audio', 'remix', 'acoustic', 'cover'];
export type Group = { key: 'shorts' | 'songs' | 'live' | 'films'; name: string; n: number; views: number; up: number; v: number; mid: number; best: Clip };
/** Everything on the channel in four piles, each with its share of the uploads and its share of the views. */
export function groupsOf(A: Analysis, xs: Clip[]): Group[] {
  const pile = (c: Clip): Group['key'] => (c.short ? 'shorts' : c.fmt === 'live' ? 'live' : SONGS.includes(c.fmt) ? 'songs' : 'films'), all = xs.reduce((n, c) => n + c.views, 0);
  const NAME: Record<Group['key'], string> = { shorts: 'Shorts', songs: 'The songs', live: A.dj ? 'Sets' : 'Live', films: A.dj ? 'Vlogs and films' : 'Everything else' };
  return (['shorts', 'songs', 'live', 'films'] as Group['key'][]).map(key => {
    const mine = xs.filter(c => pile(c) === key), views = mine.reduce((n, c) => n + c.views, 0);
    return mine.length ? { key, name: NAME[key], n: mine.length, views, up: Math.round(mine.length / xs.length * 100), v: Math.round(views / Math.max(1, all) * 100), mid: median(mine.map(c => c.views)), best: [...mine].sort((p, q) => q.views - p.views)[0] } : null;
  }).filter((g): g is Group => !!g);
}

export function effortSlide(A: Analysis): Slide | null {
  const year = A.clips.filter(c => A.now - t(c.at) < 365 * DAY), recent = year.length >= 24, xs = recent ? year : A.clips, G = groupsOf(A, xs); if (xs.length < 12 || G.length < 2) return null;
  const sh = G.find(g => g.key === 'shorts'), long = G.filter(g => g.key !== 'shorts'), star = [...long].filter(g => g.n >= 2).sort((p, q) => (q.v - q.up) - (p.v - p.up))[0], heavy = !!sh && sh.up - sh.v >= 25, lift = !!sh && sh.v - sh.up >= 10;
  if (!heavy && !lift && !(star && star.v - star.up >= 15)) return null;
  // The rest of the top ten: how much of it isn't a song at all.
  const ten = A.top.slice(0, 10), odd = ten.filter(c => !SONGS.includes(c.fmt)), sets = odd.filter(c => c.fmt === 'live').length, kinds = !A.dj ? 'live videos and films' : sets === odd.length ? 'sets' : sets ? 'sets and vlogs' : 'vlogs', aside = ten.length === 10 && odd.length >= 3 ? `${cap(words(odd.length))} of the ten biggest videos aren’t songs. They’re ${kinds}.` : heavy && star && star.mid >= sh!.mid * 1.5 ? `A typical ${ONE[star.key](A)} gets ${short(star.mid)} views. A typical Short gets ${short(sh!.mid)}.` : undefined;
  const head = heavy ? `${sh!.up}% of uploads are Shorts.\nThey bring ${sh!.v}% of the views.` : lift ? `Shorts are ${sh!.up}% of uploads\nand ${sh!.v}% of the views.` : `${star!.name}: ${star!.up}% of uploads,\n${star!.v}% of the views.`;
  return {
    id: 'effort', scene: 'effort', art: (star ?? G[0]).best.id,
    say: { kicker: `Where the work goes, and where the views come from${recent ? '. The last 12 months' : ''}`, head, punch: aside },
    data: { keep: true, rows: G.map(g => ({ key: g.key, name: g.name, n: g.n, up: g.up, v: g.v, mid: short(g.mid), id: g.best.id, hot: heavy ? g === star : lift ? g === sh : g === star })) },
    next: heavy ? next({ key: 'point', title: 'Give every Short somewhere to go', do: 'Shorts bring people in. Link each one to a full video, starting with the ones doing best.', effort: 'Nothing new to film', practice: 'related', clips: [star?.best.id ?? sh!.best.id], score: 5.2, start: '' })
      : lift ? next({ key: 'point', title: 'Send the Shorts crowd to the full videos', do: 'They’re finding the channel through Shorts. Link each one to a full video, starting with the biggest.', effort: 'Nothing new to film', practice: 'related', clips: [sh!.best.id], score: 5, start: '' }) : undefined,
  };
}
const ONE: Record<Group['key'], (A: Analysis) => string> = { shorts: () => 'Short', songs: () => 'song video', live: A => (A.dj ? 'set' : 'live video'), films: A => (A.dj ? 'vlog' : 'film') };

/* ── A DJ isn't a band ───────────────────────────────────────────── */

const SAY = new Set(['head', 'act', 'body', 'punch', 'kicker', 'do', 'title', 'why', 'what', 'says', 'how', 'start', 'diary']);
/** Nobody asks a DJ for a live version. They ask for the moment it dropped. */
export const forDj = (slides: Slide[]): Slide[] => JSON.parse(JSON.stringify(slides), (k, v) => (SAY.has(k) && typeof v === 'string'
  ? v.replace('A lyric video, a live take or a visualiser all count.', 'A full set, a clip from one or a vlog all count.').replace(/\bno live versions\b/g, 'no clips from the sets').replace(/\bNo live versions\b/g, 'No clips from the sets').replace(/\blive versions\b/g, 'clips from the sets').replace(/\blive version\b/g, 'clip from a set').replace(/\blive take\b/g, 'clip from a set').replace(/^Live\. (?=[\d.]+[KMB]? views)/, 'Clip from a set. ')
  : v)) as Slide[];
/** What to do about a song that's never been cut out of a set. */
export const fromSets = (A: Analysis, names: string): { title: string; do: string } => {
  const best = A.top.find(c => c.fmt === 'live');
  return { title: `Cut ${names} out of the sets`, do: `The sets are already filmed${best ? `, and the biggest has ${short(best.views)} views` : ''}. Find where each one drops, and put that up as its own video.` };
};
