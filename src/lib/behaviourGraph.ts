import type { ClassifiedUpload } from './formatClassifier';
import { shortName } from './nextMove';

/** Where everything on the behaviour graph goes. Drawn by `BehaviourGraph.tsx`. */
const DAY = 86_400_000;
export type Group = { x: number; uploads: ClassifiedUpload[] };

/** A round number just above the highest point, and the lines to draw on the way up. */
export function scale(max: number): { top: number; lines: number[] } {
  if (!(max > 0)) return { top: 1, lines: [] };
  const size = 10 ** Math.floor(Math.log10(max / 2)), step = [1, 2, 2.5, 5, 10].map(n => n * size).find(s => max / s <= 4.2)!;
  const lines: number[] = [];
  for (let v = step; v <= max; v += step) lines.push(v);
  return { top: Math.max(max * 1.06, lines[lines.length - 1]), lines };
}

/** The first of each month, or every week or so for a short stretch. Never closer than the words need. */
export function ticks(start: string, end: string, width: number): { date: string; label: string }[] {
  const a = Date.parse(start), b = Date.parse(end), days = (b - a) / DAY, out: { date: string; label: string }[] = [];
  const room = Math.max(2, Math.floor(width / 62));
  if (days > 70) {
    const d = new Date(a); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
    const months: Date[] = [];
    for (; d.getTime() <= b; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(new Date(d));
    const every = Math.ceil(months.length / room);
    months.forEach((m, i) => { if (i % every === 0) out.push({ date: m.toISOString().slice(0, 10), label: m.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) }); });
  } else {
    const every = Math.max(1, Math.ceil(days / Math.min(room, 6)));
    for (let t = a + Math.floor(every / 2) * DAY; t <= b; t += every * DAY) out.push({ date: new Date(t).toISOString().slice(0, 10), label: new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) });
  }
  return out;
}

/** Names for uploads listed side by side. Two with the same name say what kind they are. */
export function namesApart(uploads: ClassifiedUpload[], artist: string): string[] {
  const names = uploads.map(u => nameOf(u, artist));
  return names.map((n, i) => names.filter(x => x === n).length > 1 ? `${n}, ${uploads[i].formatMeta.label.toLowerCase()}` : n);
}

/** Uploads too close together to tap apart share a mark, most watched first. */
export function groups(uploads: ClassifiedUpload[], toX: (date: string) => number, apart: number): Group[] {
  const out: (Group & { from: number })[] = [];
  for (const u of [...uploads].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))) {
    const x = toX(u.publishedAt), g = out[out.length - 1];
    if (g && x - g.from < apart) { g.uploads.push(u); g.x = (g.from + x) / 2; } else out.push({ x, from: x, uploads: [u] });
  }
  return out.map(g => ({ x: g.x, uploads: [...g.uploads].sort((a, b) => b.viewCount - a.viewCount) }));
}

/** What to call a video on the graph: its song when the title is "Artist - Song", or the start of its own title. */
export function nameOf(u: ClassifiedUpload, artist: string): string {
  const own = u.title.toLowerCase().startsWith(artist.toLowerCase()) ? u.title.slice(artist.length).replace(/^[\s:|,–—-]+/, '') : u.title;
  const s = (/^.{1,30}\s[-–—]\s/.test(u.title) && shortName(u.title, artist)) || (own.charAt(0).toUpperCase() + own.slice(1)) || u.title;
  return s.length <= 22 ? s : `${s.slice(0, 20).replace(/\s+\S*$/, '').replace(/[\s,.:;|([–—-]+$/, '')}…`;
}

export type Label = { x: number; text: string; anchor: 'start' | 'middle' | 'end' };
/** Names for the most watched, one each, and only where there's clear room. The rest say who they are when tapped. */
export function labels(marks: Group[], artist: string, width: number): Label[] {
  const placed: (Label & { a: number; b: number })[] = [], said = new Set<string>();
  for (const g of [...marks].sort((a, b) => b.uploads[0].viewCount - a.uploads[0].viewCount)) {
    const text = nameOf(g.uploads[0], artist), w = text.length * 7.1;
    if (said.has(text.toLowerCase())) continue;
    const anchor = g.x - w / 2 < 0 ? 'start' : g.x + w / 2 > width ? 'end' : 'middle';
    const x = anchor === 'start' ? 0 : anchor === 'end' ? width : g.x, a = anchor === 'start' ? 0 : anchor === 'end' ? width - w : x - w / 2, b = a + w;
    if (placed.some(p => a < p.b + 12 && b > p.a - 12)) continue;
    said.add(text.toLowerCase()); placed.push({ x, text, anchor, a, b });
  }
  return placed.map(({ x, text, anchor }) => ({ x, text, anchor }));
}
