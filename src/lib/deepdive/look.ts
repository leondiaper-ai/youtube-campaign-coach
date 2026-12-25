/**
 * How each deep dive gets its own look: colour from the artist's own frames, type from the kind of music they make.
 * Three directions every time, built from three different videos, so the person chooses with their eyes.
 */
import { analyse } from './analyse';
import type { ChannelRead, Frame, Look, Paint } from './types';

type RGB = [number, number, number];
const hex = (c: RGB) => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const rgb = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB;
const lum = ([r, g, b]: RGB) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * k) as RGB); };
const sat = ([r, g, b]: RGB) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
const hue = ([r, g, b]: RGB) => { const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };

const pop = (c: RGB) => sat(c) ** 1.2 * Math.max(...c) / 255;
/** Video is graded soft. Type needs the same colour with more nerve. */
export function richer(c: string, by = 1.45): string {
  const p = rgb(c), m = p.reduce((a, b) => a + b, 0) / 3;
  return sat(p) < 0.12 ? c : hex(p.map(v => m + (v - m) * by) as RGB);
}

/** The colours a person would name if you showed them the frame: the common ones, with vivid ones counting for more. */
export function coloursOf(px: Uint8Array | Buffer, channels = 3): { colours: string[]; light: number; detail: number } {
  const bins = new Map<number, { n: number; s: RGB }>();
  let total = 0, light = 0; const ls: number[] = [];
  for (let i = 0; i + 2 < px.length; i += channels) {
    const c: RGB = [px[i], px[i + 1], px[i + 2]];
    const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    ls.push(l); light += l; total++;
    const k = (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5), b = bins.get(k) ?? { n: 0, s: [0, 0, 0] as RGB };
    b.n++; for (let j = 0; j < 3; j++) b.s[j] += c[j];
    bins.set(k, b);
  }
  light /= Math.max(1, total);
  const detail = Math.sqrt(ls.reduce((s, l) => s + (l - light) ** 2, 0) / Math.max(1, total));
  const all = Array.from(bins.values()).map(b => { const c = b.s.map(v => v / b.n) as RGB; return { c, w: (b.n / total) ** 0.6 * (0.25 + sat(c) * 1.6) * (Math.max(...c) > 60 ? 1 : 0.35) }; }).sort((a, b) => b.w - a.w);
  const out: RGB[] = [];
  for (const { c } of all) { if (out.every(o => Math.hypot(...o.map((v, i) => v - c[i])) > 70)) out.push(c); if (out.length === 5) break; }
  // The one splash of colour people remember is often small: a red dress, a neon sign. Put it first.
  const splash = Array.from(bins.values()).filter(b => b.n / total >= 0.006).map(b => b.s.map(v => v / b.n) as RGB)
    .sort((a, b) => pop(b) - pop(a))[0];
  const colours = splash && pop(splash) > 0.22 ? [splash, ...out.filter(o => Math.hypot(...o.map((v, i) => v - splash[i])) > 60)] : out;
  return { colours: colours.slice(0, 5).map(hex), light, detail };
}

/** Lift or lower a colour until it can be read on its background. */
export function readable(c: string, on: string, need = 4.5): string {
  const to = lum(rgb(on)) < 0.35 ? '#ffffff' : '#000000';
  for (let k = 0; k <= 1; k += 0.06) { const m = mix(c, to, k); if (contrast(m, on) >= need) return m; }
  return to;
}
const vivid = (cs: string[]) => [...cs].sort((a, b) => sat(rgb(b)) * Math.max(...rgb(b)) - sat(rgb(a)) * Math.max(...rgb(a)));

const FONTS = {
  rap: ['Anton', 'Archivo Black', 'Dela Gothic One', 'Bowlby One', 'Climate Crisis'], electronic: ['Unbounded', 'Archivo Expanded', 'Krona One', 'Michroma', 'Rubik Mono One'], rock: ['Big Shoulders Display', 'Anton', 'League Gothic', 'Alfa Slab One', 'Bowlby One'],
  pop: ['Bricolage Grotesque', 'Familjen Grotesk', 'Syne', 'Gloock', 'Chango'], quiet: ['Young Serif', 'DM Serif Display', 'Bricolage Grotesque', 'Abril Fatface', 'Gloock'],
} as const;
export function voiceOf(genres: string[]): keyof typeof FONTS {
  const g = genres.join(' ').toLowerCase();
  if (/hip.?hop|rap|reggae/.test(g)) return 'rap';
  if (/electronic|house|techno/.test(g)) return 'electronic';
  if (/rock|metal|punk/.test(g)) return 'rock';
  if (/jazz|folk|country|classical|soul/.test(g)) return 'quiet';
  return 'pop';
}

/** One video's colours, worn three ways. */
export function paint(style: Look['style'], cs: string[]): Paint {
  const v = vivid(cs.length ? cs : ['#d9a441', '#5b7fa6']).map(c => richer(c));
  const main = v[0], other = v.slice(1).find(c => Math.abs(((hue(rgb(c)) - hue(rgb(main)) + 540) % 360) - 180) < 140) ?? v[1] ?? main;
  if (style === 'sleeve') {
    const bg = mix(main, '#ffffff', 0.9), ink = mix(main, '#0c0c0c', 0.88);
    return { bg, ink, accent: readable(main, bg, 4.5), second: readable(other, bg, 3) };
  }
  if (style === 'screen') {
    // The artist's colour fills the slide, taken down until it's nearly dark, so their pictures are the brightest thing on the page.
    let bg = mix(main, '#000000', 0.35);
    for (let k = 0.35; k < 0.96 && contrast('#ffffff', bg) < 14.5; k += 0.03) bg = mix(main, '#000000', k);
    return { bg, ink: '#ffffff', accent: readable(mix(main, '#ffffff', 0.55), bg, 5.5), second: readable(other, bg, 4.5) };
  }
  const bg = mix(main, '#070707', 0.93), ink = mix(main, '#ffffff', 0.93);
  return { bg, ink, accent: readable(main, bg, 5), second: readable(other, bg, 4.5) };
}
/** A slide's own colours. The big statements fill the screen with them, whichever look is on. */
export const tintOf = (cs: string[], flood: boolean) => ({ poster: paint(flood ? 'screen' : 'poster', cs), sleeve: paint(flood ? 'screen' : 'sleeve', cs), screen: paint('screen', cs) });

export function buildLooks(read: ChannelRead, frames: Record<string, Frame>): Look[] {
  const ids = coverPicks(read).filter(id => frames[id]);
  const covers = ids.length ? ids : coverPicks(read);
  const seed = Array.from(read.channel.id).reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const fonts = FONTS[voiceOf(read.channel.genres)];
  const styles: Look['style'][] = ['poster', 'sleeve', 'screen'];
  return styles.map((style, i) => {
    const cover = covers[i % covers.length];
    const cs = frames[cover]?.colours ?? [];
    const font = fonts[(seed + i) % fonts.length];
    return { id: style, name: { poster: 'Poster', sleeve: 'Sleeve', screen: 'Colour' }[style], style, font, ...paint(style, cs), cover };
  });
}

/** Videos worth putting on a cover: this campaign first, then the ones people know. */
export function coverPicks(read: ChannelRead): string[] {
  const A = analyse(read);
  const era = A.eras[A.eras.length - 1];
  const mine = (era?.clips ?? []).filter(c => !c.short && c.hd);
  const order = [
    ...mine.filter(c => c.fmt === 'omv').sort((a, b) => b.views - a.views), ...A.top.filter(c => c.hd && c.fmt === 'omv').slice(0, 6),
    ...mine.filter(c => c.fmt === 'live'), ...mine.sort((a, b) => b.views - a.views), ...A.top.filter(c => c.hd),
  ];
  const seen = new Set<string>();
  return order.filter(c => { const k = c.song ?? c.id; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => c.id).slice(0, 6);
}
