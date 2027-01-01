/**
 * What people need from YouTube, in counts. How many asked for a release plan, which advice they said they'd act on,
 * which of YouTube's guides they opened. Never who, never which artist, never anything they typed. A tally has nothing
 * in it to trace back, so there's nothing to ask permission for and nothing to leak.
 */
import { fanTaps, lens, mine, SURE, type Lens } from './lens';
import { PRACTICE, type PracticeKey } from './practice';
import { store } from './store';
import type { Answers, Deck } from './types';
import { DAY_KEY, KEEP_DAYS } from '../usage';

const KEYS = Object.keys(PRACTICE), PAGES = Array.from(new Set(Object.values(PRACTICE).map(p => p.page as string)));
/** Everything a page is allowed to count. Anything else is ignored. */
export const allowed = (e: unknown): e is string => typeof e === 'string' && (['open', 'numbers', 'share', 'present', 'live'].includes(e) || e.startsWith('guide:') && PAGES.includes(e.slice(6)) || e.startsWith('do:') && KEYS.includes(e.slice(3)) || mine(e));

/** One deep dive, as ticks on a sheet. */
export function ticksFor(ans: Answers, deck: Pick<Deck, 'phase' | 'slides' | 'before'>, approved = false): string[] {
  const back = !!deck.before, moves = (deck.slides.find(s => s.id === 'moves')?.data?.moves ?? []) as { practice?: string }[];
  return ['made', ...(back ? [`back:${deck.phase}`] : [`job:${ans.job ?? 'all'}`, ...(ans.next !== 'none' ? [`next:${ans.next}`] : []), ...(ans.asset ? [`asset:${ans.asset}`] : []), ...ans.have.map(h => `have:${h}`), ...(ans.planned ?? []).map(p => `plan:${p}`)]),
    // What channels are missing comes from YouTube's data, and adding that up across owners needs YouTube's yes first.
    ...(approved ? moves.filter(m => m.practice && KEYS.includes(m.practice)).map(m => `needs:${m.practice}`) : [])];
}
const month = (d = new Date()) => d.toISOString().slice(0, 7);
/** Only the live site counts, and never the owner, so our own testing stays out of it. */
export async function count(ticks: string[], owner: boolean) {
  const s = store(); if (!s || owner || process.env.VERCEL_ENV !== 'production' || !ticks.length) return;
  const key = `dd:pulse:${month()}`; await Promise.all(ticks.map(t => s.hincrby(key, t, 1)));
  // The same few by the day, for Leon's private page.
  const main = ticks.filter(t => t === 'made' || t === 'share' || t === 'open'), today = DAY_KEY(new Date().toISOString().slice(0, 10));
  if (main.length) { await Promise.all(main.map(t => s.hincrby(today, `bloom:${t}`, 1))); await s.expire(today, KEEP_DAYS * 86_400); }
}

export type Row = { name: string; n: number };
export type Need = { heading: string; rows: Row[] };
const JOB: Record<string, string> = { plan: 'Planning a release', after: 'Comparing the last one', fix: 'What’s wrong', moment: 'A video that went viral', good: 'What’s working', audit: 'What’s missing', fans: 'What fans love', all: 'The full deep dive' };
const DO: Record<PracticeKey, string> = { tease: 'Tease with Shorts and a trailer', premiere: 'Premiere the video', spread: 'Spread release day out', formats: 'Make another version of a song', longform: 'Full-length videos more often', shorts: 'A Short a week', related: 'Link Shorts to the full video', tour: 'Shorts from the tour', refresh: 'Update old descriptions', playlists: 'Sort out playlists', spotlight: 'Set the top video', covers: 'Post covers', anniversary: 'Mark an anniversary', more: 'Do more of what works', comments: 'Reply to and pin comments', collab: 'Add collaborators' };
const PAGE: Record<string, string> = { 'pre-release-strategy': 'Before release', 'release-day-strategy': 'Release day', 'post-release-strategy': 'After release', 'shorts-for-artists': 'Shorts', 'channel-optimization': 'The channel page', 'growing-your-fanbase': 'Growing a fanbase' };
const ASSET: Record<string, string> = { song: 'A big song', live: 'The live show', people: 'The artist on camera', look: 'The visuals', fans: 'The fans' };
const PLAN: Record<string, string> = { omv: 'Official videos', lyric: 'Lyric videos', visualiser: 'Visualisers', live: 'Live', bts: 'Behind the scenes', shorts: 'Shorts' };

/** Small numbers say nothing and could point at someone, so a group stays out until it's big enough. */
export const ENOUGH = SURE;
export function read(all: Record<string, number>, fans: Record<string, number> = {}) {
  const n = (k: string) => Number(all[k] ?? 0), group = (heading: string, pre: string, names: Record<string, string>): Need => ({ heading, rows: Object.keys(names).map(k => ({ name: names[k], n: n(`${pre}:${k}`) })).filter(r => r.n > 0).sort((p, q) => q.n - p.n) });
  const needs = [group('What they start with', 'job', JOB), group('Their best asset', 'asset', ASSET), group('What they plan to make', 'plan', PLAN), group('What they say they’ll do', 'do', DO), group('YouTube guides they open', 'guide', PAGE), group('What channels need most', 'needs', DO)].filter(g => g.rows.length);
  return { made: n('made'), back: n('back:during') + n('back:after'), opens: n('open'), shared: n('share'), needs, lens: lens(all, fans, DO) };
}
/** Something to paste into an email. Only the groups with enough behind them. */
export function summary(r: ReturnType<typeof read>, months: number): string | null {
  const L: Lens = r.lens, bars = (heading: string, rows: Row[]) => ({ heading, rows }), read_ = L.pages.filter(p => p.seen >= ENOUGH);
  const big = [bars('What stops them', L.why), ...r.needs, bars('What they’d do again', L.again), bars('What they’d change', L.change)].map(g => ({ ...g, all: g.rows.reduce((s, q) => s + q.n, 0) })).filter(g => g.all >= ENOUGH); if (!big.length) return null;
  return [`What music teams want from YouTube, and what gets in the way. ${r.made} deep dives, last ${months === 1 ? 'month' : `${months} months`}.`, ...(L.says.length ? [`\n${L.says.join('\n')}`] : []), ...big.map(g => `\n${g.heading} (${g.all})\n${g.rows.slice(0, 5).map(q => `- ${q.name}: ${Math.round(q.n / g.all * 100)}%`).join('\n')}`),
    ...(read_.length > 3 ? [`\nThe pages people stop to read\n${read_.slice(0, 5).map(p => `- ${p.name}: ${Math.round(p.read / p.seen * 100)}%`).join('\n')}`] : []), '\nCounts only. No artists, names or release plans.'].join('\n');
}
export const pulseKeys = () => { const now = new Date(); return Array.from({ length: 12 }, (_, i) => `dd:pulse:${month(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)))}`); };
export async function pulse() {
  const s = store(); if (!s) return null;
  const [got, fans] = await Promise.all([Promise.all(pulseKeys().map(k => s.hgetall<Record<string, number>>(k))), fanTaps().catch(() => ({}))]);
  const all: Record<string, number> = {}; got.forEach(g => Object.entries(g ?? {}).forEach(([k, v]) => { all[k] = (all[k] ?? 0) + Number(v); }));
  const months = Math.max(1, got.filter(Boolean).length), r = read(all, fans); return { ...r, months, summary: summary(r, months) };
}
