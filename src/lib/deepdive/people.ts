/**
 * Who someone is, and what they can see. Making, reading and sharing a deep dive never asks. Signing in is only for
 * people adding their own dates or artwork, and it's Face ID or a fingerprint: no password, no email, nothing to steal.
 */
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { load, save, store, take } from './store';

export type Person = { id: string; name: string; /** The first one is the one they're working in. */ teams: string[]; owner?: true };
export type Team = { id: string; name: string };
/** Kept beside the deck. Decks made before this have none, and open the way they always did. */
export type Access = { /** The browser that made it. */ device?: string; team?: string; /** The deck itself is written around something they typed in. */ typed?: true; /** They've chosen to let anyone with the link see it all. */ shown?: true; /** Shared before decks had owners, so whoever adds to it first can't delete it. */ old?: true };
export type You = { me: Person | null; device: string | null };

const YEAR = 365 * 86_400, STAY = 90 * 86_400, WEEK = 7 * 86_400;
export const SLUG = /^[a-z0-9]{1,24}-[0-9a-f]{10}$/;
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');
export const tidyName = (v: unknown, max = 40) => (typeof v === 'string' ? v.replace(/[<>\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* ── What someone can do ── */
export const member = (a: Access | null, me: Person | null) => !!a?.team && !!me && me.teams.includes(a.team);
/** A deck written around a private date or name opens for its team until they show it. Every other deck opens for anyone. */
export const canOpen = (a: Access | null, y: You) => !a?.typed || !!a.shown || member(a, y.me);
/** Dates and artwork added to a deck. */
export const canSee = (a: Access | null, y: You, priv: boolean | undefined) => !priv || !!a?.shown || member(a, y.me);
export const canEdit = (a: Access | null, y: You) => (a?.team ? member(a, y.me) : a?.device ? a.device === y.device : true);

/* ── Sessions ── */
export async function whois(req: NextRequest): Promise<You> {
  const s = req.cookies.get('dd_s')?.value, d = req.cookies.get('dd_d')?.value, ok = (v?: string) => !!v && /^[\w-]{43}$/.test(v);
  const pid = ok(s) ? await load<string>(`dd:ses:${hash(s!)}`) : null;
  return { me: pid ? await load<Person>(`dd:who:${pid}`) : null, device: ok(d) ? hash(d!).slice(0, 32) : null };
}
const COOKIE = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: process.env.NODE_ENV === 'production' };
export async function enter(res: NextResponse, person: Person) {
  const t = token(); await Promise.all([save(`dd:ses:${hash(t)}`, person.id, STAY), save(`dd:who:${person.id}`, person, YEAR * 3)]);
  res.cookies.set('dd_s', t, { ...COOKIE, maxAge: STAY });
}
export async function leave(req: NextRequest, res: NextResponse) { const s = req.cookies.get('dd_s')?.value; if (s) await store()?.del(`dd:ses:${hash(s)}`); res.cookies.set('dd_s', '', { ...COOKIE, maxAge: 0 }); }
/** So people can find the decks they made without signing in. It says nothing about who they are. */
export function stamp(res: NextResponse, y: You): string {
  if (y.device) return y.device;
  const t = token(); res.cookies.set('dd_d', t, { ...COOKIE, maxAge: YEAR }); return hash(t).slice(0, 32);
}
/** Only our own pages can change anything. */
export const ours = (req: NextRequest) => { try { return new URL(req.headers.get('origin') ?? '').host === req.headers.get('host'); } catch { return false; } };

/* ── Whose deck it is ── */
export const accessOf = (slug: string) => load<Access>(`dd:own:${slug}`);
export type Card = { slug: string; artist: string; avatar?: string; what: string; made: string };
/** Made here (d), a team's (t), or somebody else's that was kept here (k). */
const list = (kind: 'd' | 't' | 'k', id: string) => `dd:mine:${kind}:${id}`;
export async function keep(card: Card, a: Access) {
  const s = store(), n = Date.parse(card.made); if (!s) return;
  const to = [...(a.team ? [list('t', a.team)] : []), ...(a.device ? [list('d', a.device)] : [])];
  await Promise.all([save(`dd:own:${card.slug}`, a, YEAR), save(`dd:card:${card.slug}`, card, YEAR), s.zadd('dd:all', { score: n, member: card.slug }), ...to.map(async k => { await s.zadd(k, { score: n, member: card.slug }); await s.expire(k, YEAR); })]);
}
/** Signed in and adding something: the deck becomes their team's. */
export async function claim(slug: string, a: Access | null, me: Person, card?: Card): Promise<Access> {
  if (a?.team) return a;
  const now: Access = { ...(a ?? { old: true as const }), team: me.teams[0] }, known = card ?? await load<Card>(`dd:card:${slug}`);
  if (known) await keep(known, now); else await save(`dd:own:${slug}`, now, YEAR);
  return now;
}
export async function mine(y: You, team?: string): Promise<(Card & { private: boolean })[]> {
  const s = store(); if (!s) return [];
  const keys = [...(team && y.me?.teams.includes(team) ? [list('t', team)] : []), ...(y.device ? [list('d', y.device), list('k', y.device)] : [])];
  const got = await Promise.all(keys.map(k => s.zrange<string[]>(k, 0, 59, { rev: true }))), slugs = Array.from(new Set(got.reduce<string[]>((all, g) => all.concat(g), []))).slice(0, 60);
  const rows = await Promise.all(slugs.map(async slug => { const [c, a] = await Promise.all([load<Card>(`dd:card:${slug}`), accessOf(slug)]); return c && canOpen(a, y) && (!a?.team || !team || a.team === team || !member(a, y.me)) ? { ...c, private: !!a?.typed && !a.shown } : null; }));
  return rows.filter((r): r is Card & { private: boolean } => !!r).sort((p, q) => q.made.localeCompare(p.made));
}
/** Keeping a deep dive somebody sent. It goes on their list and nothing else about it changes: whose it is, who can open it, who can edit it. */
const shelf = (y: You) => (y.me ? list('t', y.me.teams[0]) : y.device ? list('k', y.device) : null);
export async function hold(slug: string, y: You, on = true) {
  const s = store(), k = shelf(y); if (!s || !k) return;
  if (!on) { await s.zrem(k, slug); return; }
  await s.zadd(k, { score: Date.now(), member: slug }); await s.expire(k, YEAR);
}
export const madeIt = (a: Access | null, y: You) => member(a, y.me) || !!a?.device && a.device === y.device;
export async function holds(slug: string, y: You): Promise<boolean> { const s = store(), k = shelf(y); return !!s && !!k && await s.zscore(k, slug) !== null; }
/** Whatever they made on this browser before signing in comes with them. */
export async function bring(y: You, me: Person) {
  const s = store(); if (!s || !y.device) return;
  // Ones they kept move across, and come off the browser. They never become theirs to change.
  const held = list('k', y.device), kept = await s.zrange<string[]>(held, 0, 59); for (const slug of kept) await hold(slug, { me, device: null }); if (kept.length) await s.del(held);
  for (const slug of await s.zrange<string[]>(list('d', y.device), 0, 59, { rev: true })) { const a = await accessOf(slug); if (a && !a.team && a.device === y.device) await claim(slug, a, me); }
}

/* ── Face ID and fingerprints. The phone keeps the key; we only ever hold the half that checks it. ── */
type Ask = { kind: 'new' | 'in'; challenge: string; host: string; pid?: string; name?: string; team?: string; invite?: string };
export const challenge = async (a: Omit<Ask, 'challenge'>) => { const id = token(), c = token(); await save(`dd:ask:${hash(id)}`, { ...a, challenge: c }, 300); return { ask: id, challenge: c }; };
/** Each one works once. */
export const answered = (id: unknown) => (typeof id === 'string' && /^[\w-]{43}$/.test(id) ? take<Ask>(`dd:ask:${hash(id)}`) : Promise.resolve(null));
const raw = (v: unknown, max = 4000) => (typeof v === 'string' && v.length <= max && /^[\w-]+$/.test(v) ? Buffer.from(v, 'base64url') : null);
/** The parts both steps share: it's our question, answered on our page, by a person who looked at the phone. */
export function sound(a: Ask, origin: string, type: 'webauthn.create' | 'webauthn.get', client: unknown, auth: unknown): { client: Buffer; auth: Buffer } | null {
  const c = raw(client), d = raw(auth); if (!c || !d || d.length < 37) return null;
  let j: { type?: string; challenge?: string; origin?: string; crossOrigin?: boolean }; try { j = JSON.parse(c.toString()); } catch { return null; }
  if (j.type !== type || j.challenge !== a.challenge || j.origin !== origin || j.crossOrigin === true) return null;
  if (!d.subarray(0, 32).equals(createHash('sha256').update(a.host).digest())) return null;
  return (d[32] & 5) === 5 ? { client: c, auth: d } : null;
}
/** A new key has to be the one named in the phone's own answer, and a kind we can check. */
export function newKey(auth: Buffer, id: unknown, key: unknown): { id: string; key: string } | null {
  const i = raw(id, 1400), k = raw(key); if (!i || !k || !(auth[32] & 0x40) || auth.length < 55) return null;
  const n = auth.readUInt16BE(53); if (!auth.subarray(55, 55 + n).equals(i)) return null;
  try { const p = createPublicKey({ key: k, format: 'der', type: 'spki' }); if (p.asymmetricKeyType !== 'ec' && p.asymmetricKeyType !== 'rsa') return null; } catch { return null; }
  return { id: i.toString('base64url'), key: k.toString('base64') };
}
export function signed(got: { client: Buffer; auth: Buffer }, key: string, sig: unknown): boolean {
  const s = raw(sig); if (!s) return false;
  try { return verify('sha256', Buffer.concat([got.auth, createHash('sha256').update(got.client).digest()]), createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), s); } catch { return false; }
}

/* ── Asking a colleague in ── */
type Invite = { team: string; by: string };
export async function invite(me: Person) { const t = token(); await save(`dd:inv:${hash(t)}`, { team: me.teams[0], by: me.name } satisfies Invite, WEEK); return t; }
/** The one link that makes someone the owner. It works once, then never again. */
export const OWNER = { hash: 'e92a755eea71c178f0b6fe58f3beb8b6f31179b44ee06cf021bc8a2193de3a15', until: '2027-01-03' };
const ownerKey = (host: string) => `dd:owner:${host}`;
export async function invited(t: unknown, host: string): Promise<(Invite & { owner?: false }) | { owner: true } | null> {
  if (typeof t !== 'string' || !/^[\w-]{43}$/.test(t)) return null;
  if (hash(t) === OWNER.hash) return Date.now() < Date.parse(OWNER.until) && !await store()?.get(ownerKey(host)) ? { owner: true } : null;
  return load<Invite>(`dd:inv:${hash(t)}`);
}
export async function useInvite(t: string, host: string, me: Person): Promise<Person | null> {
  if (hash(t) === OWNER.hash) { const first = await invited(t, host) && await store()?.set(ownerKey(host), me.id, { nx: true }); return first ? { ...me, owner: true } : null; }
  // Taken, not read, so one link lets in one person.
  const i = await take<Invite>(`dd:inv:${hash(t)}`); return i ? { ...me, teams: me.teams.includes(i.team) ? me.teams : [...me.teams, i.team] } : null;
}
export const newId = (kind: 'p' | 't') => `${kind}-${randomBytes(9).toString('hex')}`;
