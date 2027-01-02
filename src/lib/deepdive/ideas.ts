/**
 * The thread from a deep dive to what happened. A team taps "We'll do this" on a piece of advice, and it joins their
 * plan. When something goes up that matches, we say so and show how it's doing. It says what went up and how many people
 * watched, never that the advice is why: ads, playlists and a tour can all be behind a number.
 * Kept beside the deck in `dd:ideas:`, so a deck that's been shared is never touched.
 */
import { promises, type Mark } from './after';
import { cap, DAY, days, median, plural, short, t, type Analysis } from './analyse';
import type { Advice, Clip, Deck, Format, Slide } from './types';

/** Something they said they'd do, in the words the deck used. `since` is when that deck read the channel. */
export type Idea = Advice & { at: string; since: string; /** They ticked it off themselves. */ done?: string };
/** More than this is a wish list, not a plan. */
export const MOST = 12;

/** What we need to know about an upload to match it. Small enough to keep beside the live page. */
export type Mini = Pick<Clip, 'id' | 'title' | 'label' | 'at' | 'views' | 'short' | 'hd' | 'fmt' | 'song'>;
export const mini = (c: Clip): Mini => ({ id: c.id, title: c.title, label: c.label, at: c.at, views: c.views, short: c.short, hd: c.hd, fmt: c.fmt, song: c.song });

const WORDS: Partial<Record<Format, string>> = { omv: 'official video', lyric: 'lyric video', visualiser: 'visualiser', audio: 'audio upload', live: 'live video', acoustic: 'acoustic video', bts: 'behind-the-scenes film', documentary: 'film', interview: 'interview', cover: 'cover', remix: 'remix', short: 'Short' };
/** Two ways of doing the same thing count as each other. */
const ALIKE: Format[][] = [['live', 'acoustic'], ['lyric', 'visualiser'], ['bts', 'documentary']];
const alike = (a: Format, b: Format) => a === b || ALIKE.some(g => g.includes(a) && g.includes(b));
/** Advice that's a habit, not a job. It's on track or it isn't, and it's never finished. */
const HABIT = new Set(['quiet', 'pace', 'shorts', 'stopped', 'noshorts', 'spike', 'busy', 'gapshorts', 'build']);

/** A typical upload of each kind, a month old or more, so a new one has something to stand next to. */
export function usualOf(A: Analysis): Deck['usual'] {
  const old = A.clips.filter(c => A.now - t(c.at) > 30 * DAY), out: Record<string, number> = {};
  for (const f of Object.keys(WORDS) as Format[]) { const v = old.filter(c => (f === 'short' ? c.short : !c.short && c.fmt === f)).map(c => c.views); if (v.length >= 3) out[f] = median(v); }
  return out;
}

/** What the last page lists. Older decks have only this. */
const moves = (deck: Deck | null) => (deck?.slides.find(s => s.id === 'moves')?.data?.moves ?? []) as Advice[];

export type Seen = {
  key: string; title: string; do: string; practice?: string; /** On their plan. */ mine: boolean;
  verdict: 'done' | 'partly' | 'missing' | null; /** It carries on, so it's on track and never finished. */ habit?: boolean; proof: string;
  clip?: { id: string; name: string; views: number; at: string; short: boolean; hd: boolean }; /** How that one's doing. */ how?: string; /** It's ahead of a typical one. */ up?: boolean;
  /** YouTube can't show us this one, so they tell us. */ tap?: boolean;
};

/** How a video's doing, next to what's typical here. Nothing's compared in its first week. */
export function howOf(c: Mini, now: number, usual: Deck['usual']): { how: string; up?: boolean } {
  const d = Math.floor((now - t(c.at)) / DAY), views = `${short(c.views)} ${c.views === 1 ? 'view' : 'views'}`, kind = c.short ? 'short' : c.fmt, base = usual?.[kind], word = WORDS[kind];
  if (d < 1) return { how: `${views} since it went up.` };
  const sofar = `${views} in ${days(d)}.`; if (d < 7) return { how: `${sofar} Too early to compare.` }; if (!base || !word) return { how: sofar };
  const typical = `A typical ${word} here has ${short(base)}`;
  return c.views >= base ? { how: `${sofar} ${typical}.`, up: true } : { how: `${sofar} ${typical}, and has had longer.` };
}

/** One idea against what's gone up since the deck was made. */
export function spot(a: Advice & { since: string; done?: string }, clips: Mini[], now: number): Pick<Seen, 'verdict' | 'proof' | 'habit' | 'tap'> & { hit?: Mini } {
  const from = t(a.since), since = clips.filter(c => t(c.at) > from).sort((p, q) => t(q.at) - t(p.at)), long = since.filter(c => !c.short && c.fmt !== 'trailer'), best = (cs: Mini[]) => [...cs].sort((p, q) => q.views - p.views)[0];
  const ticked = { verdict: a.done ? 'done' as const : 'missing' as const, proof: a.done ? `Ticked off on ${date(a.done)}.` : '' }, up = (c: Mini) => `${c.label} went up on ${date(c.at)}.`;
  if (a.makes?.length && !HABIT.has(a.key)) {
    // Any full-length version of the song counts, whatever kind they chose in the end.
    const songs = Array.from(new Map(a.makes.map(m => [m.song, m])).values()), got = songs.flatMap(m => { const c = long.find(q => q.song === m.song && alike(q.fmt, m.fmt)) ?? long.find(q => q.song === m.song); return c ? [{ m, c }] : []; });
    if (got.length) { const last = got.map(g => g.c).sort((p, q) => t(q.at) - t(p.at))[0], all = got.length === songs.length; return { verdict: all ? 'done' : 'partly', proof: `${up(last)}${all ? '' : ` ${cap(plural(songs.length - got.length, 'song'))} to go.`}`, hit: last }; }
    return ticked;
  }
  const [p] = promises({ clips: clips as Clip[], now } as unknown as Analysis, { at: a.since, moves: [{ key: a.key, title: a.title }] } as Mark);
  if (p) {
    const habit = HABIT.has(a.key), words = /lyric|visualiser/i.test(p.proof);
    const hit = a.key === 'quiet' || a.key === 'pace' ? long[0] : habit ? best(since.filter(c => c.short)) : a.key === 'onefmt' || a.key === 'winner' ? long.find(c => c.song && c.fmt !== 'omv') : best(long.filter(c => alike(c.fmt, words ? 'lyric' : 'live')));
    return { verdict: a.done && p.verdict === 'missing' ? 'done' : p.verdict, proof: a.done && p.verdict === 'missing' ? ticked.proof : p.proof, ...(habit ? { habit } : {}), ...(hit && p.verdict !== 'missing' ? { hit } : {}) };
  }
  if (a.fmt) { const c = best(a.fmt === 'short' ? since.filter(q => q.short) : long.filter(q => alike(q.fmt, a.fmt!))); return c ? { verdict: 'done', proof: up(c), hit: c } : ticked; }
  return { ...ticked, verdict: a.done ? 'done' : null, tap: true };
}
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const date = (s: string) => { const d = new Date(s); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };

/** Their plan, then whatever's left of the three things the deck said matter most. */
export function planOn(clips: Mini[], now: number, deck: Deck | null, ideas: Idea[]): Seen[] {
  if (!deck) return [];
  const start = deck.mark?.at ?? deck.readAt, full = new Map((deck.advice ?? []).map(a => [a.key, a])), took = new Set(ideas.map(i => i.key));
  const rest = moves(deck).filter(m => !took.has(m.key)).slice(0, Math.max(0, 3 - ideas.length)).map(m => ({ ...m, ...(full.get(m.key) ?? {}), title: m.title, do: m.do, since: start, mine: false }));
  return [...ideas.map(i => ({ ...i, mine: true })), ...rest].map(a => {
    const s = spot(a, clips, now), { hit, ...said } = s, age = (now - t(a.since)) / DAY;
    // In the first few days "not yet" says nothing, and a week is the least it takes to call something a habit.
    const early = said.verdict !== null && (said.habit ? age < 7 : said.verdict === 'missing' && age < 3), verdict = early ? null : said.verdict;
    return { key: a.key, title: a.title, do: a.do, ...(a.practice ? { practice: a.practice } : {}), mine: a.mine, ...said, verdict, proof: early || verdict === null ? '' : said.proof, ...(hit && !early ? { clip: { id: hit.id, name: hit.label, views: hit.views, at: hit.at, short: hit.short, hd: hit.hd }, ...howOf(hit, now, deck.usual) } : {}) };
  });
}

/** On the post-campaign deck: what they took on, and how each one went. */
export function tookOn(score: Slide | undefined, A: Analysis, first: Deck | null, ideas: Idea[]) {
  if (!score || !ideas.length) return;
  const seen = planOn(A.clips.map(mini), A.now, first, ideas).filter(s => s.mine);
  score.data = { ...score.data, took: true, said: seen.map(s => ({ title: s.title, verdict: s.verdict ?? 'missing', habit: s.habit, proof: [s.proof, s.how].filter(Boolean).join(' ') || (s.tap ? 'We can’t see this one from here.' : 'Nothing’s gone up for this one.') })) };
}
