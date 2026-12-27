import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * How many people use Channel Surf. Counts only: nothing about a person is kept.
 *
 *   fans:seen:{day}                 how often each thing happened, such as `finish` or `open:linkedin`
 *   fans:seen:people:{day}[:{from}] roughly how many different people. A Redis HyperLogLog, which can count people but cannot list them
 *
 * Days are London days and are dropped after 90. The owner's own devices are never counted.
 */
export const SEEN = ['open', 'start', 'own', 'finish', 'share', 'save'] as const;
export const FROM = ['linkedin', 'x', 'whatsapp', 'search', 'other', 'none'] as const;
export type Seen = typeof SEEN[number];
export type From = typeof FROM[number];

export const isSeen = (x: unknown): x is Seen => (SEEN as readonly unknown[]).includes(x);
export const toFrom = (x: unknown): From => ((FROM as readonly unknown[]).includes(x) ? x as From : 'none');

// The fingerprint of a long random key. The key itself is only in the link Leon was given, so this is safe in a public repository.
const OWNER = '274253d20461bcb426ca57add3f2cd4a2720c87d36c58869edbfff98bb00489c';
export function isOwner(key: string | null | undefined): boolean {
  if (!key || key.length < 20 || key.length > 60) return false;
  return timingSafeEqual(createHash('sha256').update(`channel-surf-owner:${key}`).digest(), Buffer.from(OWNER, 'hex'));
}

export const isRobot = (agent: string) => !agent || /bot|crawl|spider|headless|preview|lighthouse|facebookexternalhit|curl|python|node/i.test(agent);

const DAY_MS = 86_400_000, KEEP = 90 * 86_400, HOURLY = 60;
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
export async function record(store: SeenStore, e: { what: Seen; from: From; address: string; agent: string }, now: number): Promise<boolean> {
  if (isRobot(e.agent)) return false;
  const who = createHash('sha256').update(`channel-surf:${e.address}:${e.agent}`).digest('hex').slice(0, 24);
  const hour = `surf:seenhour:${new Date(now).toISOString().slice(0, 13)}:${who}`;
  const count = await store.incr(hour);
  if (count === 1) await store.expire(hour, 3600);
  if (count > HOURLY) return false;

  const day = londonDay(now), tally = `fans:seen:${day}`, people = `fans:seen:people:${day}`;
  await Promise.all([store.hincrby(tally, e.what, 1), store.hincrby(tally, `${e.what}:${e.from}`, 1)]);
  const keys = [tally];
  if (e.what === 'open') { keys.push(people, `${people}:${e.from}`); await Promise.all([store.pfadd(people, who), store.pfadd(`${people}:${e.from}`, who)]); }
  await Promise.all(keys.map(k => store.expire(k, KEEP)));
  return true;
}

export type Period = Record<Seen, number> & { people: number; from: { name: From; people: number; open: number }[] };

/** Today, the last 7 days and the last 30, today included. */
export async function numbers(store: SeenStore, now: number): Promise<{ today: Period; week: Period; month: Period }> {
  const days = Array.from({ length: 30 }, (_, i) => londonDay(now - i * DAY_MS));
  const rows = await Promise.all(days.map(d => store.hgetall(`fans:seen:${d}`)));
  const period = async (n: number): Promise<Period> => {
    const sum = (field: string) => rows.slice(0, n).reduce((a, r) => a + (Number(r?.[field]) || 0), 0);
    const people = (end = '') => { const [first, ...rest] = days.slice(0, n).map(d => `fans:seen:people:${d}${end}`); return store.pfcount(first, ...rest); };
    const from = await Promise.all(FROM.map(async name => { const open = sum(`open:${name}`); return { name, open, people: open ? await people(`:${name}`) : 0 }; }));
    return {
      open: sum('open'), start: sum('start'), own: sum('own'), finish: sum('finish'), share: sum('share'), save: sum('save'),
      people: await people(), from: from.filter(f => f.open).sort((a, b) => b.people - a.people || b.open - a.open),
    };
  };
  const [today, week, month] = await Promise.all([period(1), period(7), period(30)]);
  return { today, week, month };
}
