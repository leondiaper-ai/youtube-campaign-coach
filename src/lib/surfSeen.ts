import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * How many people use Channel Surf and Brain Cook. Counts only: nothing about a person is kept.
 *
 *   fans:seen:{day}                 how often each thing happened, such as `finish` or `open:linkedin`
 *   fans:seen:people:{day}[:{from}] roughly how many different people. A Redis HyperLogLog, which can count people but cannot list them
 *
 * Brain Cook's are the same under `fans:cook:`, plus what gets picked, such as `role:kid` or `goat:ksi`, from a fixed list.
 *
 * Days are London days and are dropped after 90. The owner's own devices are never counted.
 */
export const SEEN = ['open', 'start', 'own', 'finish', 'share', 'save'] as const;
export const FROM = ['friend', 'linkedin', 'x', 'whatsapp', 'tiktok', 'instagram', 'search', 'other', 'none'] as const;
/** Brain Cook: how far people get, and what they tap. */
export const COOK_STEPS = ['open', 'start', 'lvl1', 'lvl2', 'lvl3', 'live', 'finish', 'share', 'save', 'again', 'flip', 'sub'] as const;
export const COOK_ROLES = ['kid', 'zoomer', 'boomer', 'streamer'] as const;
export const COOK_STARS = ['mrbeast', 'pewdiepie', 'markrober', 'ishowspeed', 'dudeperfect', 'markiplier', 'jacksepticeye', 'dantdm', 'sidemen', 'ksi', 'caseoh_', 'kaicenat',
  'jynxzi', 'ludwig', 'pokimane', 'valkyrae', 'salishmatter', 'moriahelizabeth', 'ninja', 'typicalgamer', 'benazelart', 'stokestwins', 'unspeakable', 'aphmau', 'alanchikinchow', 'jordanmatter',
  'likenastyaofficial', 'vladandniki', 'kidsdianashow', 'ryansworld', 'blippi', 'msrachel', 'cocomelon'] as const;
export type Site = 'surf' | 'cook';
type Step = typeof COOK_STEPS[number];
export type Seen = typeof SEEN[number];
export type From = typeof FROM[number];

export const isSeen = (x: unknown): x is Seen => (SEEN as readonly unknown[]).includes(x);
export const isCook = (x: unknown): x is string => {
  if (typeof x !== 'string') return false;
  const [kind, pick, more] = x.split(':'), has = (list: readonly string[], v?: string) => v !== undefined && list.includes(v);
  if (more !== undefined) return false;
  return pick === undefined ? has(COOK_STEPS, kind) : kind === 'role' ? has(COOK_ROLES, pick) : (kind === 'goat' || kind === 'am') && has(COOK_STARS, pick);
};
export const toFrom = (x: unknown): From => ((FROM as readonly unknown[]).includes(x) ? x as From : 'none');

// The fingerprint of a long random key. The key itself is only in the link Leon was given, so this is safe in a public repository.
const OWNER = '274253d20461bcb426ca57add3f2cd4a2720c87d36c58869edbfff98bb00489c';
export function isOwner(key: string | null | undefined): boolean {
  if (!key || key.length < 20 || key.length > 60) return false;
  return timingSafeEqual(createHash('sha256').update(`channel-surf-owner:${key}`).digest(), Buffer.from(OWNER, 'hex'));
}

export const isRobot = (agent: string) => !agent || /bot|crawl|spider|headless|preview|lighthouse|facebookexternalhit|curl|python|node/i.test(agent);

const DAY_MS = 86_400_000, KEEP = 90 * 86_400, HOURLY = { surf: 60, cook: 200 }, ROOT = { surf: 'fans:seen', cook: 'fans:cook' };
export const londonDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

export type SeenStore = {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  hincrby(key: string, field: string, by: number): Promise<unknown>;
  hgetall(key: string): Promise<Record<string, unknown> | null>;
  pfadd(key: string, who: string): Promise<unknown>;
  pfcount(first: string, ...rest: string[]): Promise<number>;
};

/** False when it was not counted. */
export async function record(store: SeenStore, e: { site?: Site; what: string; from: From; address: string; agent: string }, now: number): Promise<boolean> {
  if (isRobot(e.agent)) return false;
  const site = e.site ?? 'surf', root = ROOT[site];
  const who = createHash('sha256').update(`channel-surf:${e.address}:${e.agent}`).digest('hex').slice(0, 24);
  const hour = `surf:seenhour:${site === 'cook' ? 'cook:' : ''}${new Date(now).toISOString().slice(0, 13)}:${who}`;
  const count = await store.incr(hour);
  if (count === 1) await store.expire(hour, 3600);
  if (count > HOURLY[site]) return false;

  const day = londonDay(now), tally = `${root}:${day}`, people = `${root}:people:${day}`;
  await Promise.all([store.hincrby(tally, e.what, 1), e.what.includes(':') ? null : store.hincrby(tally, `${e.what}:${e.from}`, 1)]);
  const keys = [tally];
  if (e.what === 'open') { keys.push(people, `${people}:${e.from}`); await Promise.all([store.pfadd(people, who), store.pfadd(`${people}:${e.from}`, who)]); }
  await Promise.all(keys.map(k => store.expire(k, KEEP)));
  return true;
}

type Where = { name: From; people: number; open: number }[];
export type Period = Record<Seen, number> & { people: number; from: Where };
export type CookPeriod = Record<Step, number> & { people: number; from: Where; role: Vote[]; goat: Vote[]; am: Vote[] };
type Vote = { name: string; n: number };
type Three<T> = { today: T; week: T; month: T };

/** Today, the last 7 days and the last 30, today included. */
async function periods<T>(store: SeenStore, now: number, site: Site, more: (sum: (field: string) => number) => T): Promise<Three<T & { people: number; from: Where }>> {
  const root = ROOT[site], days = Array.from({ length: 30 }, (_, i) => londonDay(now - i * DAY_MS));
  const rows = await Promise.all(days.map(d => store.hgetall(`${root}:${d}`)));
  const period = async (n: number) => {
    const sum = (field: string) => rows.slice(0, n).reduce((a, r) => a + (Number(r?.[field]) || 0), 0);
    const people = (end = '') => { const [first, ...rest] = days.slice(0, n).map(d => `${root}:people:${d}${end}`); return store.pfcount(first, ...rest); };
    const from = await Promise.all(FROM.map(async name => { const open = sum(`open:${name}`); return { name, open, people: open ? await people(`:${name}`) : 0 }; }));
    return { ...more(sum), people: await people(), from: from.filter(f => f.open).sort((a, b) => b.people - a.people || b.open - a.open) };
  };
  const [today, week, month] = await Promise.all([period(1), period(7), period(30)]);
  return { today, week, month };
}

export const numbers = (store: SeenStore, now: number): Promise<Three<Period>> =>
  periods(store, now, 'surf', sum => ({ open: sum('open'), start: sum('start'), own: sum('own'), finish: sum('finish'), share: sum('share'), save: sum('save') }));

export const cookNumbers = (store: SeenStore, now: number): Promise<Three<CookPeriod>> => periods(store, now, 'cook', sum => {
  const top = (kind: string, list: readonly string[]) => list.map(name => ({ name, n: sum(`${kind}:${name}`) })).filter(x => x.n).sort((a, b) => b.n - a.n);
  return { ...Object.fromEntries(COOK_STEPS.map(k => [k, sum(k)])) as Record<Step, number>, role: top('role', COOK_ROLES), goat: top('goat', COOK_STARS), am: top('am', COOK_STARS) };
});
