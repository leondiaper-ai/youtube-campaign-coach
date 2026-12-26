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

/** Lift or lower a colour until it can be read on its background. It gets lighter or darker, never greyer: red on black stays red and doesn't go salmon. */
export function readable(c: string, on: string, need = 4.5): string {
  const up = lum(rgb(on)) < 0.35, to = up ? '#ffffff' : '#000000', [h, s, l] = hsl(rgb(c));
  if (contrast(c, on) >= need) return c;
  if (s >= 0.35) for (let q = l; up ? q <= 0.78 : q >= 0.16; q += up ? 0.02 : -0.02) { const m = unhsl([h, Math.max(s, up ? 0.95 : 0.8), q]); if (contrast(m, on) >= need) return m; }
  for (let k = 0; k <= 1; k += 0.06) { const m = mix(c, to, k); if (contrast(m, on) >= need) return m; }
  return to;
}
const vivid = (cs: string[]) => [...cs].sort((a, b) => sat(rgb(b)) * Math.max(...rgb(b)) - sat(rgb(a)) * Math.max(...rgb(a)));

/** Good type only: nothing thin and wide, nothing jokey. A novelty font makes the whole deck look cheap.
 * Three voices each time, and never three of a kind: one that shouts, one that's cool, one that's set like print. */
const FONTS = {
  rap: { screen: ['Anton', 'Archivo Expanded', 'Archivo Black'], poster: ['League Gothic', 'Big Shoulders Display', 'Archivo Black'], sleeve: ['Abril Fatface', 'Big Shoulders Display', 'Gloock'] },
  electronic: { screen: ['Archivo Expanded', 'Unbounded', 'Anton'], poster: ['Big Shoulders Display', 'Familjen Grotesk', 'League Gothic'], sleeve: ['Syne', 'Familjen Grotesk', 'Big Shoulders Display'] },
  rock: { screen: ['Anton', 'Archivo Black', 'Big Shoulders Display'], poster: ['Archivo Black', 'League Gothic', 'Big Shoulders Display'], sleeve: ['Abril Fatface', 'DM Serif Display', 'Gloock'] },
  pop: { screen: ['Bricolage Grotesque', 'Archivo Expanded', 'Unbounded'], poster: ['Archivo Black', 'Familjen Grotesk', 'Anton'], sleeve: ['Gloock', 'DM Serif Display', 'Young Serif'] },
  quiet: { screen: ['Bricolage Grotesque', 'Young Serif', 'Familjen Grotesk'], poster: ['DM Serif Display', 'Abril Fatface', 'Familjen Grotesk'], sleeve: ['Gloock', 'Young Serif', 'DM Serif Display'] },
} as const;
export function voiceOf(genres: string[]): keyof typeof FONTS {
  const g = genres.join(' ').toLowerCase();
  if (/hip.?hop|rap|reggae/.test(g)) return 'rap';
  if (/electronic|house|techno/.test(g)) return 'electronic';
  if (/rock|metal|punk/.test(g)) return 'rock';
  if (/jazz|folk|country|classical|soul/.test(g)) return 'quiet';
  return 'pop';
}

/* ── Their colours ───────────────────────────────────────────────── */

const hsl = ([r, g, b]: RGB): RGB => { const p = [r, g, b].map(v => v / 255), mx = Math.max(...p), mn = Math.min(...p), l = (mx + mn) / 2, d = mx - mn; return [hue([r, g, b]), d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
const unhsl = ([h, s, l]: RGB): string => { const f = (n: number) => { const k = (n + h / 30) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; }; return hex([f(0), f(8), f(4)]); };
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The same colour at full strength, the way it looks on a sleeve and not through a camera. Deep ones stay deep. */
export function loud(c: string): string { const [h, s, l] = hsl(rgb(c)); return s < 0.12 ? c : unhsl([h, Math.min(1, Math.max(0.74, s * 1.2)), Math.max(0.36, Math.min(h > 40 && h < 75 ? 0.56 : 0.6, l))]); }

/** What they chose to stand behind counts for most: the banner, the picture on the channel, the sleeves. Then the videos. */
const WEIGH = (id: string, sleeves: string[]) => { const i = sleeves.indexOf(id); return id === '@banner' ? 2.6 : id === '@avatar' ? 2.4 : i >= 0 ? (i < 2 ? 2.4 : 1.4) : 0.8; };

/** The colours that keep coming back across everything they've made, strongest first. Up to four, all clearly different. */
export function paletteOf(frames: Record<string, Pick<Frame, 'colours'>>, ids: string[], sleeves: string[] = []): string[] {
  const seen: { c: string; h: number; w: number; p: number; dull: boolean }[] = [];
  for (const id of ids) (frames[id]?.colours ?? []).forEach((c, i) => {
    const [h, s, l] = hsl(rgb(c)); if (s < 0.26 || l < 0.1 || l > 0.93) return;
    // Skin and stage light turn up in every video ever made, in the same soft oranges. They only count when they're bright.
    const warm = h > 6 && h < 44 && s < 0.78 ? 0.22 : 1, p = pop(rgb(c));
    seen.push({ c, h, w: WEIGH(id, sleeves) * warm * p / (1 + i * 0.3), p: p * warm, dull: warm < 1 });
  });
  const groups: { h: number; w: number; best: typeof seen[number] }[] = [];
  for (const x of seen.sort((a, b) => b.w - a.w)) { const g = groups.find(q => apart(q.h, x.h) < 20); if (g) g.w += x.w; else groups.push({ h: x.h, w: x.w, best: x }); }
  const all = groups.sort((a, b) => b.w - a.w), clean = all.filter(g => !g.best.dull), top = clean.length >= 2 ? clean : all; return top.filter((g, i) => !i || g.w > top[0].w * 0.1).slice(0, 4).map(g => loud(g.best.c));
}

const INK = '#0b0b0c';
/** Full strength, but never so close to its own text that a small line gets lost. Goes brighter unless that would wash it out. */
function solid(c: string): string {
  const go = (ink: string, to: string) => { for (let k = 0; k <= 1; k += 0.03) { const m = mix(c, to, k); if (contrast(ink, m) >= 6) return { m, k }; } return { m: to, k: 1 }; }, up = go(INK, '#ffffff'), down = go('#ffffff', '#000000');
  return up.k <= down.k + 0.1 ? up.m : down.m;
}
const onIt = (bg: string) => (contrast('#ffffff', bg) >= 4.5 ? '#ffffff' : INK);
/** Of these, the one that needs changing least to be read here. A yellow on white turns to mud, so it isn't picked. */
const easiest = (cs: string[], on: string, or: string) => { const xs = cs.map(c => { const r = readable(c, on, 4.5), p = rgb(c), q = rgb(r); return { r, far: Math.hypot(...p.map((v, i) => v - q[i])) }; }).sort((a, b) => a.far - b.far)[0]; return xs && xs.far < 150 ? xs.r : or; };
const spare = ['#d9a441', '#5b7fa6'];

export type Ground = 'full' | 'deep' | 'night' | 'paper';
/** One page's colours. `k` moves the lead round the palette, so page after page is theirs and no two in a row match. */
export function wear(ground: Ground, pal: string[], k = 0): Paint {
  const cs = (pal.length ? pal : spare.map(loud)).map(solid), n = cs.length, main = cs[k % n], rest = [...cs.slice(k % n + 1), ...cs.slice(0, k % n)], other = rest[0] ?? main;
  const popped = { pop: main, onpop: onIt(main), pop2: n > 1 ? other : INK, onpop2: n > 1 ? onIt(other) : '#ffffff' };
  if (ground === 'full') { const ink = onIt(main), acc = easiest(rest, main, ink); return { bg: main, ink, accent: acc, second: readable(mix(other, ink, 0.3), main, 3), ...popped, pop: n > 1 ? other : ink, onpop: n > 1 ? onIt(other) : main, pop2: main, onpop2: ink }; }
  if (ground === 'paper') { const bg = mix(main, '#ffffff', 0.9), ink = mix(main, '#0a0a0a', 0.9); return { bg, ink, accent: easiest([main, ...rest], bg, ink), second: readable(other, bg, 3), ...popped }; }
  let bg = mix(main, '#000000', 0.35);
  if (ground === 'deep') for (let q = 0.35; q < 0.96 && contrast('#ffffff', bg) < 13; q += 0.03) bg = mix(main, '#000000', q);
  else bg = mix(main, '#070707', 0.93);
  return { bg, ink: '#ffffff', accent: ground === 'deep' ? easiest([...rest, main], bg, readable(main, bg, 5)) : readable(main, bg, 5), second: readable(other, bg, 4.5), ...popped };
}

/** Which ground each page stands on. Pages made of pictures stay dark, so the pictures do the shouting. */
const PICTURES = new Set(['holes', 'faves', 'tools', 'pairs', 'compare', 'lessons', 'score', 'versus', 'fans', 'moved', 'shorts', 'noshorts', 'audit', 'world']);
export function dressPages(scenes: string[], pal: string[]): Record<Look['style'], Paint>[] {
  let f = 0, d = 0, p = 0;
  return scenes.map(s => {
    const pics = PICTURES.has(s);
    return {
      // One or two colours can't carry every page, so black takes a turn.
      screen: s === 'cover' || s === 'today' ? wear('full', pal) : pics ? wear('deep', pal, d++) : pal.length < 3 && ++f % 2 ? wear('night', pal, f >> 1) : wear('full', pal, pal.length < 3 ? f >> 1 : ++f),
      poster: s === 'idea' ? wear('deep', pal, d) : wear('night', pal, p++),
      sleeve: s === 'idea' || s === 'three' || s === 'today' ? wear('full', pal, s === 'today' ? 0 : ++f) : wear('paper', pal, p),
    };
  });
}

/* ── Three ways in ───────────────────────────────────────────────── */

export type Cut = NonNullable<Look['cut']>;
/** Lyric videos, visualisers and audio: the closest thing YouTube has to a rack of their sleeves. */
export function sleevePicks(read: ChannelRead): string[] {
  const A = analyse(read), seen = new Set<string>(), flat = [...A.long].reverse().filter(c => ['lyric', 'visualiser', 'audio'].includes(c.fmt) && c.hd);
  const spread = [...A.eras].reverse().map(e => flat.filter(c => e.clips.some(q => q.id === c.id)).sort((a, b) => b.views - a.views)), out: string[] = [];
  // One from each record before a second from any: an album's lyric videos usually share a sleeve.
  for (let i = 0; i < 3; i++) for (const xs of [...spread, flat]) { const c = xs[i]; if (c && !seen.has(c.song ?? c.id)) { seen.add(c.song ?? c.id); out.push(c.id); } }
  return out.slice(0, 8);
}
/** Everything worth reading for colour before the looks are made. */
export const lookPicks = (read: ChannelRead): string[] => Array.from(new Set([...coverPicks(read), ...sleevePicks(read)]));

export function buildLooks(read: ChannelRead, frames: Record<string, Frame>): Look[] {
  const picks = coverPicks(read), sleeves = sleevePicks(read), pal = paletteOf(frames, ['@banner', '@avatar', ...lookPicks(read)], sleeves);
  const seed = Array.from(read.channel.id).reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7), fonts = FONTS[voiceOf(read.channel.genres)];
  const pics = picks.length ? picks : sleeves, avatar = !!read.channel.avatar, banner = !!frames['@banner'], many = pics.length >= 4;
  const by = (xs: (Cut | false)[], n: number): Cut => { const ok = xs.filter((x): x is Cut => !!x); return ok[(seed + n) % ok.length] ?? 'full'; };
  // On the wall and in the slices, the brightest pictures go first. Someone on a stage beats a dark scene from a story.
  const stage = new Set(analyse(read).long.filter(c => c.fmt === 'live' || c.fmt === 'acoustic').map(c => c.id)), glow = (id: string) => { const f = frames[id]; return f ? Math.max(0, ...f.colours.map(c => pop(rgb(c)))) + Math.min(110, f.light) / 110 + (stage.has(id) ? 0.35 : 0) : 0; };
  const lit = Array.from(new Set([...pics, ...sleeves])).sort((a, b) => glow(b) - glow(a));
  const cuts: Record<Look['style'], Cut> = {
    screen: by([avatar && 'face', many && 'wall'], 0), poster: banner ? 'full' : many ? 'slices' : 'full', sleeve: by([sleeves.length >= 4 && 'rack', avatar && 'card'], 2),
  };
  const NAME: Record<Look['style'], string> = { screen: 'Loud', poster: 'After dark', sleeve: 'In print' };
  return (['screen', 'poster', 'sleeve'] as const).map((style, i) => ({
    id: style, name: NAME[style], style, font: fonts[style][(seed + i) % fonts[style].length], ...wear(style === 'screen' ? 'full' : style === 'poster' ? 'night' : 'paper', pal, style === 'sleeve' ? 1 : 0),
    cover: pics[i % Math.max(1, pics.length)], cut: cuts[style], pal, ids: cuts[style] === 'rack' ? sleeves.slice(0, 6) : (cuts[style] === 'slices' ? lit.filter(v => !sleeves.includes(v)).concat(lit) : lit.filter(v => !(sleeves.indexOf(v) > 1))).filter((v, k, l) => l.indexOf(v) === k).slice(0, 12),
  }));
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
  const one = (xs: typeof order, n: number) => xs.filter(c => { const k = c.song ?? c.id; if (seen.has(k)) return false; seen.add(k); return true; }).map(c => c.id).slice(0, n);
  const first = one(order, 6); return [...first, ...one([...A.long].filter(c => c.hd && (c.fmt === 'live' || c.fmt === 'acoustic') && A.now - Date.parse(c.at) < 3 * 365 * 864e5).sort((a, b) => b.views - a.views), 5)];
}
