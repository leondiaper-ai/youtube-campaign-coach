/**
 * The market: what a typical channel does, and what most of them are missing. It adds up figures from channels with
 * different owners, which YouTube only allows once it has said yes in writing. So nothing here is kept or shown until
 * the owner has recorded that yes, and taking it back deletes everything.
 */
import { analyse, DAY, median, t, type Analysis } from './analyse';
import { backing } from './numbers';
import { hash } from './people';
import { pulseKeys } from './pulse';
import { load, save, store } from './store';
import type { ChannelRead, Table } from './types';

export type Yes = { who: string; when: string; by: string };
const LONG = 1095 * 86_400;
export const theYes = () => load<Yes>('dd:approved');
export const isApproved = async () => process.env.YOUTUBE_KEEP_APPROVED === 'on' || !!await theYes();
export async function sayYes(v: Yes) {
  await save('dd:approved', v, LONG); const s = store(); if (!s) return;
  // Results already here were due to go after 30 days. Now they can stay.
  for (const id of await s.zrange<string[]>('dd:cases', 0, 499)) await s.expire(`dd:went:${id}`, LONG);
}
export async function takeBack() {
  const s = store(); if (!s) return; await s.del('dd:approved', 'dd:market');
  for (const k of await pulseKeys()) { const f = Object.keys(await s.hgetall<Record<string, number>>(k) ?? {}).filter(q => q.startsWith('needs:')); if (f.length) await s.hdel(k, ...f); }
  for (const id of await s.zrange<string[]>('dd:cases', 0, 499)) await s.expire(`dd:went:${id}`, 30 * 86_400);
}

/* ── One channel, as a line with no name on it ── */
export const BANDS = ['Under 10K', '10K to 100K', '100K to 1M', 'Over 1M'] as const;
export const bandOf = (subs: number | null) => (subs === null ? null : subs < 1e4 ? 0 : subs < 1e5 ? 1 : subs < 1e6 ? 2 : 3);
/** Counts for the last 12 months; `of` songs are the five biggest, and each figure is how many of them have one. */
export type Fact = { at: string; band: number; full: number; shorts: number; wait: number; of: number; words: number; live: number; short: number; premiere: boolean | null; spotlight: boolean | null };
export function factOf(read: ChannelRead, A: Analysis): Fact | null {
  const band = bandOf(read.channel.subs); if (band === null) return null;
  const since = A.now - 365 * DAY, year = A.clips.filter(c => t(c.at) >= since), full = year.filter(c => !c.short).map(c => t(c.at)).sort((p, q) => p - q), B = backing(A, 5), have = (i: number) => B.filter(r => r.found[i].length).length;
  if (B.length < 3) return null;
  let wait = 0, last = Math.max(since, A.clips.length ? t(A.clips[0].at) : since); for (const x of full.concat(A.now)) { wait = Math.max(wait, x - last); last = x; }
  const vids = A.long.filter(c => c.fmt === 'omv' && t(c.at) >= A.now - 5 * 365 * DAY);
  return { at: new Date(A.now).toISOString().slice(0, 7), band, full: full.length, shorts: year.length - full.length, wait: Math.round(wait / DAY), of: B.length, words: have(0), live: have(1), short: have(4), premiere: vids.length >= 2 ? vids.some(c => c.premiere) : null, spotlight: read.channel.featured === undefined ? null : !!read.channel.featured };
}
export const idOf = (channelId: string) => `m-${hash(`market:${channelId}`).slice(0, 20)}`;
/** A channel we can't use is marked as looked at, so it isn't read again and again. */
export async function keepFact(channelId: string, read: ChannelRead | null) { const f = read && factOf(read, analyse(read)); await store()?.hset('dd:market', { [idOf(channelId)]: JSON.stringify(f ?? { at: new Date().toISOString().slice(0, 7), band: -1 }) }); }
export const real = (all: Record<string, Fact>) => Object.values(all).filter(f => f.band >= 0);
export async function facts(): Promise<Record<string, Fact>> {
  const got = await store()?.hgetall<Record<string, unknown>>('dd:market') ?? {}, old = new Date(Date.now() - LONG * 1000).toISOString().slice(0, 7), out: Record<string, Fact> = {};
  for (const [k, v] of Object.entries(got)) { const f = (typeof v === 'string' ? JSON.parse(v) : v) as Fact; if (f.at >= old) out[k] = f; }
  return out;
}

/* ── Each channel's own figures, collected the way Watcher does. Nothing here is added up. ── */
export type Channel = { name: string; subs: number; read: string; full: number; shorts: number; wait: number; of: number; words: number; live: number; short: number };
/** YouTube's limit is 30 days from the day it was read, and a read can be two days old when a deck is made from it. */
export const HOLD = 30;
const tooOld = (c: Channel, now = Date.now()) => now - Date.parse(c.read) > HOLD * DAY;
export function channelOf(read: ChannelRead, A: Analysis): Channel | null {
  const f = factOf(read, A); return f && read.channel.subs !== null ? { name: read.channel.name, subs: read.channel.subs, read: read.at, full: f.full, shorts: f.shorts, wait: f.wait, of: f.of, words: f.words, live: f.live, short: f.short } : null;
}
export async function channels(): Promise<Record<string, Channel>> {
  const got = await store()?.hgetall<Record<string, unknown>>('dd:chan') ?? {}, out: Record<string, Channel> = {}, gone: string[] = [];
  for (const [k, v] of Object.entries(got)) { const c = (typeof v === 'string' ? JSON.parse(v) : v) as Channel; if (tooOld(c)) gone.push(k); else out[k] = c; }
  if (gone.length) await store()?.hdel('dd:chan', ...gone); return out;
}
/** Each new one clears out any that have run out, and if nobody comes for a month they all go. */
export async function collect(read: ChannelRead, A: Analysis) {
  const c = channelOf(read, A), s = store(); if (!s) return; await channels();
  if (c && !tooOld(c)) { await s.hset('dd:chan', { [read.channel.id]: JSON.stringify(c) }); await s.expire('dd:chan', HOLD * 86_400); }
}

/* ── All of them together ── */
/** Fewer than this and it's gossip, not a market. */
export const FEW = 20;
const pct = (xs: Fact[], ok: (f: Fact) => boolean) => Math.round(xs.filter(ok).length / xs.length * 100), mid = (xs: Fact[], f: (x: Fact) => number) => Math.round(median(xs.map(f)));
export type Line = { n: string; says: string };
export function lines(xs: Fact[]): Line[] {
  if (xs.length < FEW) return [];
  const P = xs.filter(f => f.premiere !== null), S = xs.filter(f => f.spotlight !== null);
  return [
    { n: `${pct(xs, f => f.words < f.of)}%`, says: 'have a big song with no lyric video or visualiser' }, { n: `${pct(xs, f => f.live < f.of)}%`, says: 'have a big song with no live version' }, { n: `${pct(xs, f => f.short === 0)}%`, says: 'have no Short for any of their five biggest songs' },
    { n: `${pct(xs, f => f.wait > 42)}%`, says: 'went six weeks or more without a full-length video' }, { n: `${pct(xs, f => f.shorts < 52)}%`, says: 'post less than a Short a week' },
    ...(P.length >= FEW ? [{ n: `${pct(P, f => !f.premiere)}%`, says: 'never Premiered an official video in five years' }] : []), ...(S.length >= FEW ? [{ n: `${pct(S, f => !f.spotlight)}%`, says: 'have no video set for new visitors' }] : []),
  ];
}
export type Size = { name: string; n: number; full: number; shorts: number; wait: number };
export const sizes = (xs: Fact[]): Size[] => BANDS.map((name, band) => ({ name, q: xs.filter(f => f.band === band) })).filter(b => b.q.length >= 10).map(({ name, q }) => ({ name, n: q.length, full: mid(q, f => f.full), shorts: mid(q, f => f.shorts), wait: mid(q, f => f.wait) }));

/** For the Analysis sheet: this channel beside the middle one its size. */
export function beside(read: ChannelRead, A: Analysis, all: Record<string, Fact>): Table | null {
  const f = factOf(read, A); if (!f) return null;
  const me = idOf(read.channel.id), xs = Object.keys(all).filter(k => k !== me && all[k].band === f.band).map(k => all[k]); if (xs.length < FEW) return null;
  const row = (name: string, mine: number, typical: number, more: boolean, unit = '') => [name, { v: `${mine}${unit}`, tone: mine === typical ? undefined : (mine > typical) === more ? 'yes' as const : 'no' as const }, `${typical}${unit}`];
  const share = (k: 'words' | 'live' | 'short') => [Math.round(f[k] / f.of * 5), Math.round(median(xs.map(x => x[k] / x.of * 5)))] as const;
  return {
    heading: 'Beside channels this size', cols: ['', 'This channel', 'Typical'],
    rows: [row('Full-length videos in 12 months', f.full, mid(xs, x => x.full), true), row('Shorts in 12 months', f.shorts, mid(xs, x => x.shorts), true), row('Longest wait for a full-length video', f.wait, mid(xs, x => x.wait), false, ' days'),
      ...(f.of === 5 ? [row('Biggest five with a lyric video or visualiser', ...share('words'), true), row('Biggest five with a live version', ...share('live'), true), row('Biggest five with a Short', ...share('short'), true)] : [])],
    note: `Typical is the middle of ${xs.length} channels with ${BANDS[f.band].replace(/^[UO]/, c => c.toLowerCase())} subscribers that we’ve read. It isn’t every channel on YouTube, and more isn’t always better.`,
  };
}
/** The market part of the summary, ready to paste. */
export function marketText(xs: Fact[]): string | null {
  const l = lines(xs); if (!l.length) return null;
  return [`What music channels are missing. ${xs.length} channels.`, ...l.map(q => `- ${q.n} ${q.says}`), ...sizes(xs).map(s => `- ${s.name} subscribers (${s.n} channels): typically ${s.full} full-length videos and ${s.shorts} Shorts a year`), '\nFrom public YouTube figures. No artist or label is named.'].join('\n');
}
