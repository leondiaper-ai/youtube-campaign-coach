import { redis } from './siteLock';
import { DAY_KEY, WHO_KEY } from './usage';

/**
 * Leon's private page: one number for each tool, where people stop, what broke, and whether the last change helped.
 * The number is the thing that means the tool did its job, never how many people turned up.
 */
type Key = { /** Different people. */ who?: string; /** How many times. */ n?: string; in?: 'used' | 'surf' | 'cook' };
type Step = { label: string; key: Key };
export type Tool = { id: string; name: string; unit: 'people' | 'visits'; says: string; from: number; to: number; steps: Step[]; /** What to try when people stop after step i. */ fix: string[]; back?: string; href: string; c: [string, string] };
const who = (label: string, k: string): Step => ({ label, key: { who: k } }), n = (label: string, k: string, where: Key['in'] = 'used'): Step => ({ label, key: { n: k, in: where } });
export const TOOLS: Tool[] = [
  { id: 'watcher', name: 'Watcher', unit: 'people', says: 'of people who look at Watcher open an artist', from: 0, to: 1, back: 'watcher:in', href: '/growth', c: ['#ff3b2f', '#ff8f5a'],
    steps: [who('Came in', 'watcher:in'), who('Opened an artist', 'watcher:artist'), who('Asked a question', 'watcher:ask')],
    fix: ['People see the list but don’t pick anyone. Try making the top card more tempting to open.', 'People read an artist page but don’t ask anything. Try a sharper first question on the button.'] },
  { id: 'coach', name: 'Coach', unit: 'people', says: 'of people who open Coach change something in a plan', from: 0, to: 2, back: 'coach:in', href: '/coach', c: ['#62c0fa', '#c4ebff'],
    steps: [who('Came in', 'coach:in'), who('Opened a campaign', 'coach:campaign'), who('Changed the plan', 'coach:change')],
    fix: ['People see the list but don’t open a campaign. Try saying on each one what needs doing.', 'People read a plan but don’t touch it. Try making the next step one tap.'] },
  { id: 'bloom', name: 'Bloom', unit: 'visits', says: 'of deep dives made get shared', from: 1, to: 2, href: '/deep-dive', c: ['#a88bff', '#ddceff'],
    steps: [who('Saw the front page', 'bloom:in'), n('Deep dives made', 'bloom:made'), n('Shared', 'bloom:share')],
    fix: ['People look but don’t start one. Try showing a finished deep dive on the front page.', 'People make one but keep it to themselves. Try asking who they’d send it to, near the end.'] },
  { id: 'surf', name: 'Channel Surf', unit: 'visits', says: 'of visits get to the end', from: 0, to: 2, href: 'https://channel-surf.vercel.app', c: ['#b4ec2f', '#efffa3'],
    steps: [n('Visits', 'open', 'surf'), n('Switched it on', 'start', 'surf'), n('Got to the end', 'finish', 'surf'), n('Tapped share', 'share', 'surf')],
    fix: ['People land but don’t switch it on. Try a bigger, simpler first tap.', 'People start but don’t finish. Try making it a screen shorter.', 'People finish but don’t share. Try a funnier last card.'] },
  { id: 'cook', name: 'Brain Cook', unit: 'visits', says: 'of visits get to the end card', from: 0, to: 4, href: 'https://braincook.vercel.app', c: ['#ff86c0', '#ffd2e6'],
    steps: [n('Visits', 'open', 'cook'), n('Level 1', 'lvl1', 'cook'), n('Level 2', 'lvl2', 'cook'), n('Level 3', 'lvl3', 'cook'), n('The end card', 'finish', 'cook'), n('Tapped share', 'share', 'cook')],
    fix: ['People land but don’t start playing. Try getting to the first tap quicker.', 'People stop after level 1. Try ending it on a cliffhanger.', 'People stop after level 2. Try cutting a challenge.', 'People stop just before the end. Try shortening level 3.', 'People finish but don’t share. Try a funnier last card.'] },
];

/** Fewer than this and a percentage is just luck. */
export const ENOUGH = 20;
const DAY = 86_400_000;
export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const daysFrom = (ms: number, count: number) => Array.from({ length: count }, (_, i) => dayOf(ms - i * DAY));

export const rate = (t: Tool, got: number[]) => got[t.from] > 0 ? Math.min(100, Math.round(got[t.to] / got[t.from] * 100)) : null;
/** The step that loses the most people, once there are enough to tell. Most people, not the biggest percentage: an early leak matters more than a late one. */
export function stuck(t: Tool, got: number[]): { at: number; lost: number } | null {
  let worst: { at: number; lost: number } | null = null, most = 0;
  for (let i = 0; i < got.length - 1; i++) { if (got[i] < ENOUGH) continue; const gone = got[i] - got[i + 1]; if (gone > most) { most = gone; worst = { at: i, lost: Math.round(gone / got[i] * 100) }; } }
  return worst;
}

const pairs = (flat: unknown) => { const o: Record<string, number> = {}; if (Array.isArray(flat)) for (let i = 0; i < flat.length; i += 2) o[String(flat[i])] = Number(flat[i + 1]) || 0; return o; };
const HASH = { used: DAY_KEY, surf: (d: string) => `fans:seen:${d}`, cook: (d: string) => `fans:cook:${d}` };
const sum = (rows: Record<string, number>[], k: string) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);

/** Each step of a tool over some days. */
export async function measure(t: Tool, days: string[]): Promise<number[]> {
  if (!days.length) return t.steps.map(() => 0);
  const places = Array.from(new Set(t.steps.map(s => s.key.in).filter((x): x is 'used' | 'surf' | 'cook' => !!x))), people = t.steps.filter(s => s.key.who);
  const out = await redis<unknown>([...places.flatMap(p => days.map(d => ['HGETALL', HASH[p](d)])), ...people.map(s => ['PFCOUNT', ...days.map(d => WHO_KEY(d, s.key.who!))])]) ?? [];
  const rows = Object.fromEntries(places.map((p, i) => [p, out.slice(i * days.length, (i + 1) * days.length).map(pairs)])) as Record<string, Record<string, number>[]>, counts = out.slice(places.length * days.length).map(Number);
  return t.steps.map(s => s.key.who ? counts[people.indexOf(s)] || 0 : sum(rows[s.key.in!] ?? [], s.key.n!));
}

/** Of the people here last week, how many came back this week. */
async function cameBack(step: string, now: number): Promise<{ last: number; again: number } | null> {
  const a = daysFrom(now, 7).map(d => WHO_KEY(d, step)), b = daysFrom(now - 7 * DAY, 7).map(d => WHO_KEY(d, step));
  const got = await redis<number>([['PFCOUNT', ...a], ['PFCOUNT', ...b], ['PFCOUNT', ...a, ...b]]);
  return got ? { last: got[1], again: Math.max(0, Math.min(got[0], got[1], got[0] + got[1] - got[2])) } : null;
}

export type Change = { tool: string; text: string; at: string };
export const CHANGES = 'used:changes';
export const isTool = (x: unknown): x is string => TOOLS.some(t => t.id === x);

export async function readBoard(now = Date.now()) {
  const month = daysFrom(now, 30);
  const [cards, raw, notes] = await Promise.all([
    Promise.all(TOOLS.map(async t => { const [week, before, back] = await Promise.all([measure(t, daysFrom(now, 7)), measure(t, daysFrom(now - 7 * DAY, 7)), t.back ? cameBack(t.back, now) : null]); return { t, week, before, rate: rate(t, week), was: rate(t, before), stuck: stuck(t, week), back }; })),
    redis<unknown>(month.map(d => ['HGETALL', DAY_KEY(d)])), redis<unknown>([['LRANGE', CHANGES, 0, 19]]),
  ]);
  const days = (raw ?? []).map(pairs), week = days.slice(0, 7), names = (pre: string) => Array.from(new Set(week.flatMap(d => Object.keys(d).filter(k => k.startsWith(pre)))));
  const broke = names('broke:').map(k => { const [, tool, ...part] = k.split(':'); return { tool, part: part.join(':'), n: sum(week, k), today: days[0]?.[k] ?? 0 }; }).sort((a, b) => b.n - a.n);
  const speed = names('load:').map(k => { const tool = k.slice(5), all = sum(week, k); return { tool, all, slow: Math.round(sum(week, `slow:${tool}`) / all * 100) }; }).sort((a, b) => b.slow - a.slow);
  const said = ((notes?.[0] as string[] | null) ?? []).flatMap(x => { try { const c = JSON.parse(x) as Change; return isTool(c.tool) ? [c] : []; } catch { return []; } });
  // Seven days before each change, set against up to seven days after it.
  const changes = await Promise.all(said.slice(0, 8).map(async c => {
    const t = TOOLS.find(x => x.id === c.tool)!, at = Date.parse(c.at), since = Math.min(7, Math.floor((Date.parse(dayOf(now)) - Date.parse(dayOf(at))) / DAY));
    const [a, b] = await Promise.all([measure(t, daysFrom(at - DAY, 7)), measure(t, since > 0 ? daysFrom(at + since * DAY, since) : [])]);
    return { ...c, name: t.name, before: rate(t, a), after: rate(t, b), since, sure: a[t.from] >= ENOUGH && b[t.from] >= ENOUGH };
  }));
  return { cards, broke, speed, changes, days };
}
export type Board = Awaited<ReturnType<typeof readBoard>>;
