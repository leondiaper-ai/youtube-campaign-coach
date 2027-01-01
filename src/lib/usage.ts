import advice from '../../public/intelligence/advice.json';

/** How often each part is opened, a day at a time. A count and nothing else: not who, not which artist, not what they typed. */
export const DAY_KEY = (day: string) => `used:${day}`;
export const KEEP_DAYS = 400;
const DECKS = new Set((advice as { href: string }[]).flatMap(a => /^\/[a-z0-9-]+$/i.test(a.href) ? [a.href.slice(1)] : []));
const NAMES: Record<string, string> = {
  growth: 'Channel Health', watcher: 'Artist pages', coach: 'Campaigns', campaigns: 'Active Campaigns', teams: 'Workspaces', team: 'Territory boards',
  'youtube-uk': 'Pages for YouTube', 'partner-briefing': 'Pages for YouTube', 'weekly-pulse': 'Weekly briefings', intelligence: 'Hub', foundry: 'Foundry', resources: 'Resources',
};

/** What an address counts as, or null when it isn't worth counting. */
export function counted(parts: string[], q: URLSearchParams): string | null {
  const [first = '', second] = parts;
  if (first === 'labels') return second ? `label:${second}` : null;
  if (DECKS.has(first) && parts.length === 1) return `deck:${first}`;
  if (first === 'growth' && second) return null;
  if (q.get('partner') === 'youtube-uk') return 'Pages for YouTube';
  if (first === 'coach') return !second ? 'Campaign list' : parts.length > 2 ? null : q.has('share') ? 'Campaigns sent as a link' : 'Campaigns';
  if (first === 'campaigns' && q.has('behaviour')) return 'Channel behaviour';
  return NAMES[first] ?? null;
}

/** Leon's own phone, once he's opened his private link. Its visits are never counted. */
export const OWNER_COOKIE = 'usage_owner';
export const WHO_KEY = (day: string, step: string) => `used:who:${day}:${step}`;
export const KEEP_WHO = 90;

/** How far into a tool an address is. Each of these is counted in people as well as opens, from this fixed list. */
export function steps(method: string, parts: string[], q: URLSearchParams): string[] {
  const reading = method === 'GET' || method === 'HEAD', first = parts[0];
  if (!reading) {
    if (parts[parts.length - 1] === 'ask') return first === 'growth' ? ['watcher:ask'] : first === 'coach' ? ['coach:ask'] : [];
    return /^api\/(coach(\/(decisions|link-video|drive-assets))?|campaign-notes|active-campaigns)$/.test(parts.join('/')) ? ['coach:change'] : [];
  }
  if (first === 'deep-dive' && parts.length === 1) return ['bloom:in'];
  const what = counted(parts, q);
  if (what === 'Artist pages') return ['watcher:in', 'watcher:artist'];
  if (what === 'Channel Health' || what === 'Channel behaviour' || what === 'Territory boards' || what?.startsWith('label:')) return ['watcher:in'];
  if (what === 'Campaigns') return ['coach:in', 'coach:campaign'];
  return what === 'Campaign list' || what === 'Active Campaigns' ? ['coach:in'] : [];
}

/** Which tool an address belongs to, for when something breaks or is slow. */
export function toolOf(path: string): string {
  const p = path.replace(/^\/(api\/)?/, '');
  return /^deep-dive/.test(p) ? 'bloom' : /^surf/.test(p) ? 'surf' : /^(coach|campaign|active-campaigns)/.test(p) ? 'coach' : /^(growth|watcher|team|labels|artists|channel)/.test(p) ? 'watcher' : 'rest';
}

const ROBOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|embed|lighthouse|headless|curl|python|node|axios/i;
/** A person opening a page: not a robot making a link preview, and not the browser fetching ahead in case they tap. */
export const isRobot = (h: Headers) => ROBOT.test(h.get('user-agent') || 'bot');
export const opened = (h: Headers) => !isRobot(h) && !h.get('next-router-prefetch') && !/prefetch/i.test(`${h.get('purpose') ?? ''}${h.get('sec-purpose') ?? ''}`)
  && (h.get('sec-fetch-dest') === 'document' || h.get('rsc') === '1');

export type Row = { name: string; week: number; before: number; month: number };
/** Totals from the days, newest first. */
export function totals(days: Record<string, number>[], group: (key: string) => string | null): Row[] {
  const rows = new Map<string, Row>();
  days.forEach((day, i) => Object.entries(day).forEach(([key, n]) => {
    const name = group(key); if (!name) return;
    const row = rows.get(name) ?? { name, week: 0, before: 0, month: 0 };
    row.month += n; if (i < 7) row.week += n; else if (i < 14) row.before += n;
    rows.set(name, row);
  }));
  return Array.from(rows.values()).sort((a, b) => b.week - a.week || b.month - a.month || a.name.localeCompare(b.name));
}
