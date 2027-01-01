import type { NextRequest } from 'next/server';
import { labelOfMarket, labelOfRecord, sameSecret, sessionToken } from './labelAccess';
import { getTeam, tokenMatches } from './teams';

/**
 * The main site's login. Off until Leon chooses a password at /sign-in/set, and he can turn it off again there.
 * It covers our own pages and everything that saves, changes or deletes. What we've already sent people keeps opening:
 * label workspaces (their own login), territory boards (their key), YouTube's pages, campaigns sent as a link, and every deck.
 * The middleware asks `gate` about each address. Anything not named here needs the login, so a new page or route starts closed.
 */
export const SITE_COOKIE = 'site_team', BOARD_COOKIE = 'site_board', KEEPER_COOKIE = 'site_keeper';
/** `v` changes with the password, so changing it signs everyone out. */
export type Lock = { on: boolean; v: string; salt: string; hash: string; /** The browser that set it, scrambled. */ keeper: string; since: string };

const PLACE = () => process.env.VERCEL_ENV === 'production' ? '' : ':preview';
export const LOCK_KEY = () => `site:lock${PLACE()}`;
const settings = () => ({ url: process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN });
export const siteSecret = () => `site-lock:${settings().token ?? ''}`;

/** A few commands to the store, over plain fetch so the middleware can use it too. Null when there's no store, as in tests and on a laptop. */
export async function redis<T = unknown>(commands: (string | number)[][]): Promise<T[] | null> {
  const { url, token } = settings();
  if (!url || !token) return null;
  const r = await fetch(`${url}/pipeline`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(2500), headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(commands) });
  if (!r.ok) throw new Error(`store ${r.status}`);
  return (await r.json() as { result?: T; error?: string }[]).map(x => { if (x.error) throw new Error(x.error); return x.result as T; });
}

let held: { at: number; lock: Lock | null } | null = null;
const FRESH = 20_000;
export const forgetLock = () => { held = null; };
/** The lock as it stands. Remembered for a few seconds. If the store can't be reached we use what we last knew, and if we know nothing it throws: closed, not open. */
export async function readLock(now = Date.now()): Promise<Lock | null> {
  if (held && now - held.at < FRESH) return held.lock;
  for (let go = 0; ; go++) try {
    const raw = (await redis<string | null>([['GET', LOCK_KEY()]]))?.[0];
    held = { at: now, lock: raw ? JSON.parse(raw) as Lock : null };
    return held.lock;
  } catch (error) { if (held) return held.lock; if (go) throw error; }
}

export const siteToken = (lock: Pick<Lock, 'v'>) => sessionToken(`team:${lock.v}`, siteSecret());
export const boardToken = (board: string) => sessionToken(`board:${board}`, siteSecret());
type Cookies = Pick<NextRequest, 'cookies'>;
export const signedIn = async (req: Cookies, lock: Lock) => sameSecret(req.cookies.get(SITE_COOKIE)?.value ?? '', await siteToken(lock));
/** The territory board, or YouTube's shared page, this browser has opened. */
export async function boardOf(req: Cookies): Promise<string | null> {
  const value = req.cookies.get(BOARD_COOKIE)?.value ?? '', board = value.match(/^board:([a-z-]+)\./)?.[1];
  return board && await sameSecret(value, await boardToken(board)) ? board : null;
}
export async function keeps(req: Cookies, lock: Lock | null): Promise<boolean> {
  const value = req.cookies.get(KEEPER_COOKIE)?.value;
  if (!lock || !value) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return sameSecret(Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''), lock.keeper);
}

export type Pass = 'open' | 'team' | { /** The one board this belongs to, or any of them. */ board: string | true; /** 'any' when it doesn't matter which label it's for. */ label?: true | 'any' } | { label: true };
/** One value, said once. Twice, and the page may read it differently from us. */
const only = (q: URLSearchParams, name: string) => { const all = q.getAll(name); return all.length === 1 ? all[0] : null; };

/** Read by decks and the pages we send out. Public YouTube figures, and never a plan. */
const OPEN_READS = /^(full-catalogue|campaign-cover|channel-shelf|channel-spotlight|artist-live|comment-scan|video-series|video-stats|debug\/snapshots|label-watch|foundry|weekly-snapshots|format-split|conversion|sync-meta|partner-briefing|chartmetric\/territories\/[^/]+|fan-response\/[^/]+|campaign-behaviour\/[^/]+)$/;
/** These check a secret or a login of their own. */
const OWN_LOCK = /^(site-lock|usage|mcp|cron\/.+|market-watch\/.+|deep-dive\/.+|surf(\/.+)?|admin\/.+|chartmetric\/uk-batch)$/;
const OWN_LOCK_POST = /^(research-review|intelligence|intelligence\/verification-run|uk-landscape\/(ingest|classify)|debug\/repair-snapshots)$/;
/** A label's own pages call these. Each one checks what it's sent belongs to that label. */
const LABEL_ROUTES = /^(coach(\/.+)?|active-campaigns|campaign-notes|artists)$/;
const LABEL_PAGES = new Set(['growth', 'watcher', 'campaigns', 'coach', 'weekly-pulse']);
const OPEN_PAGES = new Set(['sign-in', 'privacy', 'labels', 'team', 'youtube-uk', 'partner-briefing', 'system', 'market-watch', 'blondshell', 'opengraph-image', 'icon', 'apple-icon']);
/** Every page of ours that isn't named above. A test checks each page is in one list or the other. */
export const TEAM_PAGES = new Set(['', 'agent-memory', 'app', 'campaign-progress', 'campaigns', 'coach', 'coach-bot', 'coach-home', 'cockpit', 'demo', 'email-briefing', 'growth', 'opportunities', 'plan', 'preview', 'read', 'research-review', 'researcher', 'resources', 'team-watcher', 'teams', 'uk-landscape', 'usage', 'watcher', 'weekly-pulse']);
export const isOurs = (first: string) => OPEN_PAGES.has(first) || TEAM_PAGES.has(first);

/** What an address needs when the login is on. `parts` is the path, already decoded. */
export function gate(method: string, parts: string[], q: URLSearchParams): Pass {
  const [first = '', second] = parts, reading = method === 'GET' || method === 'HEAD';
  // A slash hidden inside one part of an address is never a real page of ours.
  if (parts.some(p => /[/\\]|^\.{1,2}$/.test(p))) return 'team';
  if (first === 'api') {
    const route = parts.slice(1).join('/');
    if (method === 'OPTIONS' || OWN_LOCK.test(route) || (!reading && OWN_LOCK_POST.test(route)) || (reading && OPEN_READS.test(route))) return 'open';
    if (route === 'team-watcher') return { board: q.has('team') ? only(q, 'team') ?? 'none' : 'nordics' };
    if (route === 'youtube-uk/add' || route === 'youtube-uk/hide') return { board: 'youtube-uk' };
    if ((route === 'artists' && method === 'POST') || /^channel-audit\/[^/]+$/.test(route)) return { board: true, label: true };
    // Looks a channel up on YouTube.
    if (route === 'channel' && reading) return { board: true, label: 'any' };
    return LABEL_ROUTES.test(route) ? { label: true } : 'team';
  }
  if (OPEN_PAGES.has(first)) return 'open';
  // A deck, or an address that doesn't exist.
  if (!TEAM_PAGES.has(first)) return 'open';
  if (only(q, 'partner') === 'youtube-uk' && ((['watcher', 'coach'].includes(first) && parts.length === 2) || (first === 'campaigns' && parts.length === 1))) return 'open';
  if (first === 'coach' && parts.length === 2 && ['1', 'youtube'].includes(only(q, 'share') ?? '')) return 'open';
  if (first === 'weekly-pulse' && ['campaign-briefing', 'channel-spotlight', 'channel-health'].includes(parts[parts.length - 1])) return 'open';
  // A question from a territory board. The route checks the board's key.
  if (first === 'growth' && second === 'ask' && q.has('team')) return 'open';
  return LABEL_PAGES.has(first) ? { label: true } : 'team';
}

/** The labels an address names, however it names them. The middleware has already checked their logins by the time this is used. */
export function labelsIn(parts: string[], q: URLSearchParams): (string | null)[] {
  return [
    ...Array.from(q.entries()).map(([key, value]) => key.toLowerCase() === 'market' ? labelOfMarket(value) : labelOfRecord(value)),
    ...parts.map(labelOfRecord), parts[0] === 'weekly-pulse' ? labelOfMarket(parts[1]) : null,
  ];
}

/** Whether to let them through. `label` is the label they're signed in to, if any. */
export async function allowed(req: Cookies & { method: string; headers: Headers }, lock: Lock, parts: string[], q: URLSearchParams, label: string | null): Promise<boolean> {
  const need = gate(req.method, parts, q);
  if (need === 'open' || await signedIn(req, lock)) return true;
  // Our own agents, with a key kept in the server's settings.
  const bearer = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.{12,})$/i)?.[1];
  if (parts[0] === 'api' && bearer) for (const key of [process.env.MCP_TOKEN, process.env.REVIEW_TOKEN, process.env.CRON_SECRET]) if (key && await sameSecret(bearer, key)) return true;
  if (need === 'team') return false;
  if ('board' in need) { const board = await boardOf(req); if (board && (need.board === true || need.board === board)) return true; }
  if (!need.label || !label) return false;
  // Reading has to say which label it's for. What's being saved says so in what's sent, and the route checks it (labelRefused).
  return need.label === 'any' || labelsIn(parts, q).includes(label) || (parts[0] === 'api' && req.method !== 'GET' && req.method !== 'HEAD');
}

/** The key a territory board is opened with, or YouTube's page, worth remembering so the board's buttons work. */
export function boardOpened(parts: string[], q: URLSearchParams): string | null {
  if (parts[0] === 'youtube-uk') return 'youtube-uk';
  const team = parts[0] === 'team' ? getTeam(parts[1]) : null;
  return team && tokenMatches(team, only(q, 'k')) ? team.slug : null;
}

/** Somewhere on this site to go back to, or the front door. */
export const safeReturn = (to: unknown) => typeof to === 'string' && /^\/(?![/\\])[^\\\s]*$/.test(to) && !to.startsWith('/sign-in') ? to : '/growth';
