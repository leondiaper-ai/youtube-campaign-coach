/**
 * Our own lens. YouTube can say what happened on a channel; this is the part it can't see: what stops a team, which
 * pages hold them, how a campaign felt, and what fans ask for against what gets made. Counts from fixed lists, like the
 * rest of the tallies: never who, never which artist, never anything typed. The buttons are in `public/deep-dive/ask.js`.
 */
import { PRACTICE, type PracticeKey } from './practice';
import { store } from './store';

type Names = Record<string, string>;
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export const WHY: Names = { footage: 'No footage', time: 'No time', budget: 'No budget', signoff: 'Needs sign-off', access: 'No access to the channel', artist: 'Artist isn’t keen', fit: 'Not right for us' };
export const AGAIN: Names = { omv: 'Official videos', shorts: 'Shorts', live: 'Live or acoustic', bts: 'Behind the scenes', lyric: 'Lyric videos', premiere: 'The Premiere', build: 'The build-up' };
export const CHANGE: Names = { earlier: 'Start earlier', film: 'Film more', signoff: 'Get sign-off sooner', more: 'Post more often', after: 'Keep going after release', budget: 'Set some budget aside', same: 'Nothing, it worked' };
/** Every kind of page, by what someone would call it. */
export const PAGES: Names = {
  cover: 'The cover', today: 'The channel today', rhythm: 'How often something goes up', idea: 'The big ideas', seq: 'The campaign in order', holes: 'The gaps, song by song', rise: 'A video on the rise', tools: 'YouTube’s tools',
  pairs: 'Single against single', lessons: 'Do it again, do it better', compare: 'The plan against last time', faves: 'What fans love most', audit: 'The audit', effort: 'Where the views come from', tune: 'The biggest videos, checked', home: 'The channel page mock-up', score: 'How the campaign scored',
  ready: 'What’s ready', versus: 'This campaign against the last', moved: 'What’s changed', loud: 'What works here', roll: 'One idea, spread over weeks', three: 'Do these three', shorts: 'The Shorts', noshorts: 'Songs with no Shorts', fans: 'What fans say', signs: 'Pointing old videos at the new thing', world: 'The artist’s world', check: 'The release checklist',
};
/** What a page is allowed to add to the tallies. */
export function mine(e: string): boolean {
  const [k, a, b, ...rest] = e.split(':'); if (rest.length) return false;
  if (k === 'why') return has(PRACTICE, a ?? '') && has(WHY, b ?? '');
  const list = ({ no: PRACTICE, see: PAGES, read: PAGES, again: AGAIN, change: CHANGE, more: PAGES } as Record<string, object>)[k]; return b === undefined && !!list && has(list, a ?? '');
}

export type Bar = { name: string; n: number };
export type Stop = { name: string; yes: number; no: number; why: string | null };
export type Page = { name: string; seen: number; read: number };
export type Side = { name: string; fans: number; teams: number };
export type Lens = { why: Bar[]; advice: Stop[]; pages: Page[]; again: Bar[]; change: Bar[]; more: Bar[]; sides: Side[]; said: { fans: number; teams: number }; says: string[] };
/** Six things a team can make and a fan can ask for, in both sets of words. */
const SAME: [string, string, string[]][] = [
  ['Live', 'live', ['wish:live', 'idea:live', 'idea:acoustic', 'format:live', 'format:acoustic']], ['Behind the scenes', 'bts', ['wish:bts', 'idea:making', 'idea:vlog', 'format:bts', 'format:documentary', 'format:vlog']], ['Shorts', 'shorts', ['wish:shorts']],
  ['Lyric videos', 'lyric', ['idea:lyric', 'idea:words', 'format:lyric']], ['Visualisers', 'visualiser', ['idea:visual', 'format:visualiser']], ['Official videos', 'omv', ['format:omv']],
];
const down = (rows: Bar[]) => rows.filter(r => r.n > 0).sort((p, q) => q.n - p.n), sum = (rows: { n: number }[]) => rows.reduce((s, r) => s + r.n, 0), pct = (n: number, of: number) => Math.round(n / of * 100);
/** Said out loud only once there's this much behind it. */
export const SURE = 20;

export function lens(all: Record<string, number>, fans: Record<string, number>, does: Record<PracticeKey, string>): Lens {
  const n = (k: string) => Number(all[k] ?? 0), f = (k: string) => Number(fans[k] ?? 0), keys = Object.keys(PRACTICE) as PracticeKey[];
  const why = down(Object.keys(WHY).map(w => ({ name: WHY[w], n: keys.reduce((s, p) => s + n(`why:${p}:${w}`), 0) })));
  const advice = keys.map(p => ({ name: does[p], yes: n(`do:${p}`), no: n(`no:${p}`), why: down(Object.keys(WHY).map(w => ({ name: WHY[w], n: n(`why:${p}:${w}`) })))[0]?.name ?? null })).filter(a => a.yes + a.no > 0).sort((p, q) => q.no - p.no || q.yes - p.yes);
  // Everyone sees the cover, so it says nothing about what holds them.
  const pages = Object.keys(PAGES).filter(p => p !== 'cover').map(p => ({ name: PAGES[p], seen: n(`see:${p}`), read: Math.min(n(`read:${p}`), n(`see:${p}`)) })).filter(p => p.seen > 0).sort((p, q) => q.read / q.seen - p.read / p.seen || q.seen - p.seen);
  const again = down(Object.keys(AGAIN).map(k => ({ name: AGAIN[k], n: n(`again:${k}`) }))), change = down(Object.keys(CHANGE).map(k => ({ name: CHANGE[k], n: n(`change:${k}`) })));
  const more = down(Object.keys(PAGES).map(k => ({ name: PAGES[k], n: n(`more:${k}`) })));
  const sides = SAME.map(([name, team, asks]) => ({ name, fans: asks.reduce((s, k) => s + f(k), 0), teams: n(`plan:${team}`) })), said = { fans: sides.reduce((s, r) => s + r.fans, 0), teams: sides.reduce((s, r) => s + r.teams, 0) };
  const says: string[] = [], reasons = sum(why), sure = pages.filter(p => p.seen >= SURE), first = sure[0], last = sure[sure.length - 1];
  if (reasons >= SURE) says.push(`“${why[0].name}” is the reason teams give most. It’s ${pct(why[0].n, reasons)}% of them.`);
  const stuck = advice.filter(a => a.yes + a.no >= SURE).sort((p, q) => q.no / (q.yes + q.no) - p.no / (p.yes + p.no))[0]; if (stuck && stuck.no > stuck.yes) says.push(`“${stuck.name}” is the advice turned down most, ${stuck.no} times out of ${stuck.yes + stuck.no}.`);
  if (sure.length > 3 && pct(first.read, first.seen) - pct(last.read, last.seen) >= 20) says.push(`${pct(first.read, first.seen)}% stop to read “${first.name}”. For “${last.name}” it’s ${pct(last.read, last.seen)}%.`);
  if (said.fans >= SURE && said.teams >= SURE) { const gap = sides.map(s => ({ ...s, f: pct(s.fans, said.fans), t: pct(s.teams, said.teams) })).sort((p, q) => (q.f - q.t) - (p.f - p.t))[0]; if (gap.f - gap.t >= 10) says.push(`${gap.name}: ${gap.f}% of what fans ask for, ${gap.t}% of what teams plan.`); }
  return { why, advice, pages, again, change, more, sides: said.fans + said.teams ? sides.sort((p, q) => q.fans - p.fans || q.teams - p.teams) : [], said, says };
}
/** What fans have tapped on Channel Surf, all channels together. */
export async function fanTaps(): Promise<Record<string, number>> {
  const s = store(), ids = Object.keys(await s?.hgetall<Record<string, string>>('fans:names') ?? {}).slice(0, 500), out: Record<string, number> = {}; if (!s || !ids.length) return out;
  const ask = s.pipeline(); ids.forEach(id => ask.hgetall(`fans:channel:${id}`));
  for (const row of await ask.exec() as (Record<string, number> | null)[]) Object.entries(row ?? {}).forEach(([k, v]) => { out[k] = (out[k] ?? 0) + (Number(v) || 0); });
  return out;
}
