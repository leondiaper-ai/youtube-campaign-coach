/** The picture and words people see when a deep dive is shared: the artist's name in the artist's colours, with Bloom's flower growing round their picture. */
import { contrast, mix, richer } from './look';
import type { Deck } from './types';

export type Shared = Pick<Deck, 'id' | 'artist' | 'avatar' | 'look'>;
const plain = (s: string) => s.replace(/[&<>"']/g, q => `&#${q.charCodeAt(0)};`);

/** The page every deep dive is served by, with this artist's name and picture in place of ours. If the page has changed shape, it goes out as it is. */
export function tagged(page: string, d: Pick<Shared, 'id' | 'artist'>, origin: string): string {
  const title = plain(`${d.artist}: a YouTube deep dive`), about = plain(`What’s working, what’s missing and what to do next for ${d.artist}. Made with Bloom.`);
  const set = (html: string, name: string, v: string) => html.replace(new RegExp(`(<meta (?:property|name)="${name}" content=")[^"]*`), (_, a: string) => a + v);
  return [['og:title', title], ['og:description', about], ['description', about], ['og:image', `${origin}/deep-dive/${d.id}/card.jpg`], ['og:image:alt', plain(`${d.artist} beside a glowing flower in their colours`)]]
    .reduce((html, [name, v]) => set(html, name, v), page).replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`);
}

/* ── The name ── */

/** How wide each letter is in our type, so the name can be as big as it'll go. */
const WIDE: Record<string, number> = { i: .28, j: .28, l: .27, I: .29, '1': .35, J: .37, f: .4, t: .4, r: .43, ' ': .23, '.': .23, '-': .35, "'": .18, '’': .2, m: .95, w: .86, M: .94, W: .99, N: .78, '&': .75 };
const wide = (s: string) => Array.from(s).reduce((n, c) => n + (WIDE[c] ?? (c.charCodeAt(0) > 0x2e80 ? 1 : c !== c.toLowerCase() ? .7 : .63)) - .035, 0);
/** One line or up to four, whichever lets it be biggest. */
export function fit(name: string, w = 560, h = 340): { lines: string[]; size: number } {
  const words = name.trim().split(/\s+/), LINE = .92; let best = { lines: [name], size: 0 };
  const go = (left: string[], lines: string[]) => {
    if (!left.length) { const size = Math.min(210, w / Math.max(...lines.map(wide)), h / (lines.length * LINE)); if (size > best.size * 1.04) best = { lines, size: Math.floor(size) }; return; }
    if (lines.length < 4) for (let k = left.length; k > 0; k--) go(left.slice(k), [...lines, left.slice(0, k).join(' ')]);
  };
  go(words.length > 9 ? [...words.slice(0, 8), `${words[8]}…`] : words, []);
  return best;
}

/* ── The flower ── */

const flower = (R: number, n = 6) => {
  const r = (R * Math.sin(Math.PI / n) * 1.02).toFixed(2), at = Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * (i + .5) / n; return `${(R * Math.sin(a)).toFixed(2)} ${(-R * Math.cos(a)).toFixed(2)}`; });
  return `M${at[n - 1]}${at.map(p => `A${r} ${r} 0 0 1 ${p}`).join('')}Z`;
};
/** Their colours from the middle out, each bright enough to glow on the dark. One colour becomes three of itself. */
export function petals(look: Deck['look']): { ground: string; rings: [string, string, string, string] } {
  const all = (look.pal?.length ? look.pal : [look.pop, look.accent, look.bg]).filter((c): c is string => /^#[0-9a-f]{6}$/i.test(c ?? '')), base = all[0] ?? '#ff3b2f', ground = mix(base, '#0b0b0b', .8);
  const lit = (c: string, need = 3.4) => { let m = richer(c, 1.15); for (let k = .06; k < 1 && contrast(m, ground) < need; k += .06) m = mix(c, '#ffffff', k); return m; };
  const a = lit(base), b = all[1] ? lit(all[1]) : lit(mix(base, '#ffffff', .38)), c = all[2] ? lit(all[2]) : mix(b, '#ffffff', .42);
  return { ground, rings: [mix(c, '#ffffff', .3), a, b, mix(c, '#ffffff', .12)] };
}
/** Everything but the words and their picture. */
export function backdrop(look: Deck['look']): string {
  const { ground, rings: [heart, a, b, tip] } = petals(look);
  const glow = (id: string, c: string, o: number) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".55" stop-color="${c}" stop-opacity="${o * .38}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs>${glow('g', a, .62)}${glow('h', b, .3)}<radialGradient id="p" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100"><stop offset=".36" stop-color="${heart}"/><stop offset=".56" stop-color="${a}"/><stop offset=".78" stop-color="${b}"/><stop offset="1" stop-color="${tip}"/></radialGradient></defs>`
    + `<rect width="1200" height="630" fill="${mix(ground, '#0d0d0d', .55)}"/><ellipse cx="900" cy="315" rx="560" ry="520" fill="url(#g)"/><ellipse cx="260" cy="700" rx="700" ry="240" fill="url(#h)"/>`
    + `<g transform="translate(900 315) scale(2.82)" fill="none" stroke="url(#p)" stroke-linejoin="round" stroke-width="7.6">${[45, 60.5, 76].map(R => `<path d="${flower(R)}"/>`).join('')}<circle r="33" fill="${heart}" stroke="none"/></g>`
    + `<g transform="translate(84 548) scale(.24)" fill="none" stroke="${tip}" stroke-linejoin="round" stroke-width="13">${[30, 53, 75].map(R => `<path d="${flower(R)}"/>`).join('')}<circle r="11" fill="${tip}" stroke="none"/></g></svg>`;
}
/** Where their picture goes: the middle of the flower. */
export const FACE = { left: 900 - 93, top: 315 - 93, size: 186 };
