/**
 * Campaign mode: the page that sits above a deep dive while the campaign runs. It reads what's gone up since the
 * warm-up, two weeks before the first single, or the last seven days when there are no dates. Every figure is a public
 * count at the moment it was checked. A gain is only shown when there are two readings to take one from the other.
 */
import { DAY, daysBetween, fanLines, sortClips, t, type Analysis } from './analyse';
import { promises, type Mark } from './after';
import type { ChannelRead, Clip, Deck, Format } from './types';

export type CampDate = { kind: 'first' | 'single' | 'album' | 'other'; name?: string; date: string };
export type Camp = { on: string; name?: string; dates: CampDate[]; /** Typed in by someone, and not on the channel yet. */ priv?: boolean };
export const WARM = 14;
/** How long after the record the full read is worth doing, so there's something to look back on. */
export const SETTLE = 14;

const KINDS = ['first', 'single', 'album', 'other'];
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
const real = (s: unknown): s is string => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
/** Whatever arrives, only names and real dates get saved. */
export function cleanCamp(v: unknown, now: number): Camp {
  const b = (v && typeof v === 'object' ? v : {}) as { name?: unknown; dates?: unknown }, name = text(b.name, 60);
  const dates = (Array.isArray(b.dates) ? b.dates : []).slice(0, 20).flatMap((d): CampDate[] => {
    if (!d || !KINDS.includes(d.kind) || !real(d.date) || Math.abs(t(d.date) - now) > 800 * DAY) return [];
    const n = text(d.name, 60); return [{ kind: d.kind, date: d.date, ...(n ? { name: n } : {}) }];
  });
  // One first single and one album. A second of either is a mistake, not a plan.
  const once = dates.filter((d, i) => !['first', 'album'].includes(d.kind) || dates.findIndex(q => q.kind === d.kind) === i).slice(0, 10).sort((p, q) => p.date.localeCompare(q.date));
  return { on: new Date(now).toISOString(), ...(name ? { name } : {}), dates: once };
}

export type Window = { mode: 'week' | 'campaign'; from: number; start: string | null; day: number | null; out: string | null; stage: 'week' | 'soon' | 'warm' | 'running' | 'out' | 'done' };
/** Where the campaign is. Before the warm-up starts there's nothing to count, so it's the last seven days until then. */
export function windowOf(camp: Camp, now: number): Window {
  const first = camp.dates.find(d => d.kind === 'first') ?? camp.dates.find(d => d.kind === 'single') ?? camp.dates.find(d => d.kind === 'album'), album = camp.dates.find(d => d.kind === 'album')?.date ?? null;
  if (!first) return { mode: 'week', from: now - 7 * DAY, start: null, day: null, out: null, stage: 'week' };
  const from = t(first.date) - WARM * DAY, start = new Date(from).toISOString().slice(0, 10), last = camp.dates[camp.dates.length - 1].date, end = album ?? last;
  if (from > now) return { mode: 'week', from: now - 7 * DAY, start, day: null, out: album, stage: 'soon' };
  const stage = now >= t(end) + SETTLE * DAY ? 'done' : now >= t(end) ? 'out' : now >= t(first.date) ? 'running' : 'warm';
  return { mode: 'campaign', from, start, day: Math.floor((now - from) / DAY) + 1, out: album, stage };
}

export type Reading = { at: string; views: number | null; subs: number | null; /** Views on the campaign's own uploads, and the day it was counted from. */ camp?: { from: number; views: number } };
/** The change since the reading nearest to `days` ago, and how long ago that reading really was. */
export function gain(log: Reading[], now: Reading, days: number, field: 'views' | 'subs'): { n: number; days: number } | null {
  const at = t(now.at), v = now[field], old = log.filter(r => r[field] != null && at - t(r.at) >= DAY * 0.9).sort((p, q) => t(q.at) - t(p.at)); if (v == null || !old.length) return null;
  const base = old.find(r => at - t(r.at) >= (days - 0.5) * DAY) ?? old[old.length - 1], n = v - (base[field] as number);
  // YouTube rounds subscribers and trims views, so nothing or less says nothing.
  return n > 0 ? { n, days: Math.max(1, Math.round((at - t(base.at)) / DAY)) } : null;
}

const NAME: Partial<Record<Format, string>> = { omv: 'Official video', lyric: 'Lyric video', visualiser: 'Visualiser', audio: 'Audio', live: 'Live', acoustic: 'Acoustic', bts: 'Behind the scenes', interview: 'Interview', documentary: 'Film', cover: 'Cover', remix: 'Remix', trailer: 'Trailer', short: 'Short', other: 'Video' };
const MAIN: Format[][] = [['omv'], ['lyric', 'visualiser', 'live', 'acoustic', 'documentary', 'remix'], ['audio', 'bts', 'interview', 'cover', 'other', 'trailer']];
/** The one everything else points at: the newest official video, then the next best thing. A Short leads only when it's all there is. */
export function focusOf(clips: Clip[]): Clip | null {
  const late = [...clips].sort((p, q) => t(q.at) - t(p.at));
  for (const fs of MAIN) { const c = late.find(q => !q.short && fs.includes(q.fmt)); if (c) return c; }
  return [...clips].sort((p, q) => q.views - p.views)[0] ?? null;
}

export type Asset = { id: string; name: string; what: string; views: number; at: string; short: boolean; hd: boolean };
export type Live = {
  name: string | null; checked: string; window: Window; dates: CampDate[];
  focus: Asset | null; /** Nothing's gone up in the window, so this is the last thing that did. */ stale: boolean; assets: Asset[]; total: number; shorts: number; long: number; views: number; /** How far those views moved in about a week. */ week: { n: number; days: number } | null;
  channel: { views: number; subs: number | null; gained: { n: number; days: number } | null; subsUp: { n: number; days: number } | null };
  quotes: { text: string; likes: number; on: string; at: string; from?: string; was?: string }[];
  next: (CampDate & { in: number })[]; todo: { title: string; do: string; verdict: 'done' | 'partly' | 'missing' | null; proof: string }[];
};

const asset = (c: Clip): Asset => ({ id: c.id, name: c.short ? c.label : c.label || c.title, what: NAME[c.short ? 'short' : c.fmt] ?? 'Video', views: c.views, at: c.at, short: c.short, hd: c.hd });
/** `read` only holds recent uploads. `log` is every earlier reading of the channel's own counters. */
export function buildLive(read: ChannelRead, camp: Camp, deck: Deck | null, log: Reading[]): Live {
  const now = t(read.at), win = windowOf(camp, now), { clips } = sortClips(read), inside = clips.filter(c => t(c.at) >= win.from).sort((p, q) => t(q.at) - t(p.at));
  const newest = [...clips].sort((p, q) => t(q.at) - t(p.at)), focus = focusOf(inside) ?? focusOf(newest.slice(0, 5)), stale = !inside.length;
  const reading: Reading = { at: read.at, views: read.channel.views, subs: read.channel.subs }, mark = deck?.mark as Mark | undefined, span = win.mode === 'campaign' ? (now - win.from) / DAY : 7;
  // The newest thing people have said first, as long as it's worth reading.
  const fresh = { ...read, remarks: read.remarks.filter(r => t(r.at) >= Math.min(win.from, now - 30 * DAY)) }, lines = fanLines(fresh, clips, 3), late = (r: { at: string }) => Number(now - t(r.at) < 14 * DAY);
  const moves = (deck?.slides.find(s => s.id === 'moves')?.data?.moves ?? []) as { title: string; do: string }[], kept = new Map(mark ? promises({ clips, now } as unknown as Analysis, mark).map(p => [p.title, p]) : []);
  const seen = mark && daysBetween(mark.at, read.at) >= 3;
  const views = inside.reduce((n, c) => n + c.views, 0), ran = log.flatMap(r => (win.mode === 'campaign' && r.camp?.from === win.from ? [{ at: r.at, views: r.camp.views, subs: null }] : []));
  // A date with no name takes it from the video that came out that day.
  const dates = camp.dates.map(d => { const near = d.name || d.kind === 'album' ? null : focusOf(inside.filter(c => c.song && Math.abs(t(c.at) - t(d.date)) < 3 * DAY)); return near ? { ...d, name: near.label } : d; });
  return {
    name: camp.name ?? null, checked: read.at, window: win, dates, focus: focus ? asset(focus) : null, stale,
    assets: inside.filter(c => c.id !== focus?.id).slice(0, 60).map(asset), total: inside.length, shorts: inside.filter(c => c.short).length, long: inside.filter(c => !c.short).length, views, week: gain(ran, { at: read.at, views, subs: null }, 7, 'views'),
    channel: { views: read.channel.views, subs: read.channel.subs, gained: gain(log, reading, 7, 'views'), subsUp: gain(log, reading, Math.max(7, span), 'subs') },
    quotes: lines.sort((p, q) => late(q) - late(p)).slice(0, 4).map(l => ({ text: l.text, likes: l.likes, on: l.label, at: l.at })),
    next: dates.map(d => ({ ...d, in: Math.ceil((t(d.date) - now) / DAY) })).filter(d => d.in >= 0),
    // A verdict in the first few days would only say nothing's happened yet.
    todo: moves.slice(0, 3).map(m => { const p = seen ? kept.get(m.title) : undefined; return { title: m.title, do: m.do, verdict: p?.verdict ?? null, proof: p?.proof ?? '' }; }),
  };
}
