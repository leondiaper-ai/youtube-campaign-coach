/**
 * The writing step. The analysis decides what is true, which idea leads and what to do about it. A writer then says it
 * in a way that could only be about this artist. It gets a fact sheet, never the raw channel, and every line it sends
 * back is checked here. A line that adds a number, a name or an absolute we can't back up is dropped, and the plain
 * line it was replacing stays. So the worst a bad answer can do is nothing.
 */
import { analyse } from './analyse';
import type { ChannelRead, Deck, Say, Slide } from './types';

export type Lines = Record<string, { head?: string; body?: string; punch?: string }>;
export type Dropped = { id: string; line: string; why: string };

/** Their own words, straight off the channel, and slides where the wording is the product. */
const LEAVE = new Set(['voice']);
/** One word fills this slide, so the line has to be tiny. */
const TINY: Record<string, number> = { power: 12 };

const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/\u2011/g, '-');
const bare = (s: string) => ` ${flat(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function factSheet(deck: Deck, read: ChannelRead) {
  const A = analyse(read);
  const caption = A.clips.filter(c => c.short || c.fmt === 'other' || c.fmt === 'bts').sort((p, q) => q.at.localeCompare(p.at)).map(c => c.title.replace(/#\S+|https?:\S+/g, '').replace(/\s+/g, ' ').trim());
  return {
    artist: deck.artist, records: A.eras.filter(e => e.named).map(e => e.name),
    songs: Array.from(A.songs.values()).map(s => s.name).slice(0, 60),
    captions: Array.from(new Set(caption)).filter(s => s.length > 5).slice(0, 60),
    slides: deck.slides.filter(s => !LEAVE.has(s.scene)).map(s => ({ id: s.id, ...s.say, facts: slim(s) })),
  };
}
/** What the slide shows, without the ids and measurements that only the page needs. */
function slim(s: Slide): unknown {
  const skip = new Set(['id', 'clip', 'clips', 'strip', 'share', 'key', 'link', 'v', 'from', 'to', 'drop']);
  const go = (v: unknown): unknown => Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => (!skip.has(k) || Array.isArray(x) && x.some(q => typeof q === 'object')) && x !== null && k !== 'strip').map(([k, x]) => [k, go(x)])) : v;
  return go(s.data ?? {});
}

export const BRIEF = `You write the headlines for a deep dive on one artist's YouTube channel. It goes to people who work in music: managers, label teams, the artist. The research is finished. You are not adding to it. You are making every line sound like it could only be about this artist.

You get a fact sheet: their songs, records and captions, then each slide with its plain line and its facts.

Start by finding the one idea. Look for a phrase, a running joke, a character or a mission in their captions. Let the cover say it, let two or three other slides come back to it, and let the last slide finish it. Do not force it onto every slide.

Rules
- Every slide keeps its meaning. If the plain line says one of five, yours can't suggest none.
- Use only facts on that slide. No new numbers, names, dates, reasons or feelings. Views are not people.
- Two short lines per headline, split with \\n. The second one turns. Under 44 characters each, 60 on the cover altogether.
- Talk like someone in the band's office: short, dry, warm. Real names of songs beat clever words.
- Never explain a joke. Never use: journey, unlock, elevate, leverage, moment(s) that matter, storytelling, content, engagement, algorithm, audience growth, game-changer, "not just X but Y".
- Be kind about what's missing. Say what's there and what's next.
- If the plain line is already the best way to say it, leave that slide out.

Send back JSON only: { "slideId": { "head": "...", "body": "optional", "punch": "optional" } }`;

const STOCK = /\b(journey|unlock\w*|elevat\w+|leverag\w+|storytelling|content|engagement|algorithm\w*|game.?chang\w+|seamless\w*|resonat\w*|ecosystem|strateg\w+|optimi[sz]\w+|watcher|not just|more than just|retention|impressions|click.?through|went viral|viral)\b/i;
/** Words that turn a finding into a claim. Fine if the plain line already made it. */
const SURE = /\b(never|always|everyone|everybody|nobody|no one|none|nothing|only|first|best|biggest|worst|every|all|most|because|proves?|guarantee\w*)\b/gi;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twice: 2, both: 2, couple: 2, half: 0.5, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
/** “Four million” and “4M” are the same figure. */
const sized = (s: string) => flat(s).replace(/\b([a-z]+|[\d.,]+)\s+(thousand|million|billion)\b/g, (_, n: string, u: string) => `${n in NUM ? NUM[n] : n}${u === 'thousand' ? 'k' : u[0]}`);
const figures = (s: string) => Array.from(sized(s).matchAll(/(\d[\d,]*(?:\.\d+)?)\s*([kmb]\b|%)?|\b([a-z]+)\b/g) as unknown as RegExpMatchArray[]).map(m => m[1] ? `${Number(m[1].replace(/,/g, ''))}${m[2] ?? ''}` : m[3] in NUM ? String(NUM[m[3]]) : '').filter(Boolean);

/** Check every line and put the good ones in. The plain words are kept alongside, so the two can be compared. */
export function rewrite(deck: Deck, lines: Lines, sheet: ReturnType<typeof factSheet>): { deck: Deck; dropped: Dropped[] } {
  const dropped: Dropped[] = [], plain: Record<string, Say> = {};
  const words = bare([sheet.artist, ...sheet.records, ...sheet.songs, ...sheet.captions, JSON.stringify(sheet.slides), ...deck.slides.map(s => s.say.head)].join(' '));
  const heads = new Set<string>();
  const slides = deck.slides.map(s => {
    const want = lines[s.id]; if (!want || LEAVE.has(s.scene)) return s;
    const facts = [JSON.stringify(slim(s)), s.say.kicker, s.say.head, s.say.body, s.say.punch].filter(Boolean).join(' '), told = bare(facts);
    const has = (name: string) => { const n = name.replace(/[’']s$/i, ''), m = MONTHS.find(k => k === n.toLowerCase()); return m ? told.includes(` ${m.slice(0, 3)} `) || told.includes(` ${m} `) : words.includes(bare(n)) || words.includes(bare(name)); };
    // The slide's own figures, and how many things are on it: a list of three can be called three.
    const known = new Set(figures(facts)); for (const v of Object.values(s.data ?? {})) if (Array.isArray(v)) known.add(String(v.length));
    for (const k of Array.from(known)) { const m = k.match(/^(\d+)\.\d+([kmb%]?)$/); if (m) known.add(m[1] + m[2]); }
    if (s.id === 'cover') figures(sheet.captions.join(' ')).forEach(k => known.add(k));
    const wrong = (line: string, max: number): string => {
      if (line.length > max) return 'too long';
      if (STOCK.test(line)) return `stock phrase: ${line.match(STOCK)![0]}`;
      const extra = figures(line).find(k => !known.has(k) && !(k === '1' && !/\b1\b/.test(line)));
      if (extra) return `a figure that isn’t on the slide: ${extra}`;
      // In a song title or a caption these words aren't claims.
      const sure = (line.match(SURE) ?? []).find(w => !told.includes(` ${bare(w).trim()} `) && !(w.toLowerCase() === 'first' && /\bfirst[.\n]/i.test(line)) && !(/^(none|nobody|never|nothing|only|all|every)$/i.test(w) && /\b(none|nobody|never|nothing|no|not|don t|didn t|dont|didnt|only|all|every)\b/.test(told)));
      if (sure) return `claims too much: ${sure}`;
      // Names: capitals that aren't opening a sentence have to be on the channel.
      for (const m of Array.from(line.matchAll(/([^\s])?(\s+)([A-Z][\w’']+(?:\s+[A-Z][\w’']+)*)/g) as unknown as RegExpMatchArray[])) if (m[1] && !/[.!?:“"\n]/.test(m[1]) && !m[2].includes('\n') && !has(m[3])) return `a name we don’t have: ${m[3]}`;
      for (const m of Array.from(line.matchAll(/“([^”]+)”/g) as unknown as RegExpMatchArray[])) if (!words.includes(bare(m[1]))) return `a quote we can’t find: ${m[1]}`;
      return '';
    };
    const say = { ...s.say }; let used = false;
    const take = (k: 'head' | 'body' | 'punch', max: number) => {
      const line = want[k]?.trim(); if (!line || line === s.say[k]) return;
      const parts = line.split('\n');
      const bad = k === 'head' && (parts.length > 2 || parts.some(p => p.length > 50)) ? 'too long' : k === 'head' && heads.has(bare(line)) ? 'said already' : wrong(line, max);
      if (bad) { dropped.push({ id: s.id, line, why: bad }); return; }
      if (k === 'head') heads.add(bare(line));
      say[k] = line; used = true;
    };
    take('head', TINY[s.scene] ?? (s.id === 'cover' ? 66 : 92)); take('body', 170); take('punch', 170);
    if (!used) return s;
    plain[s.id] = s.say;
    return { ...s, say };
  });
  // If a headline has already used their line, don't show the same line again as its own slide.
  const said = bare(slides.filter(s => s.scene !== 'voice').map(s => s.say.head).join(' '));
  const kept = slides.filter(s => s.scene !== 'voice' || !said.includes(bare(s.say.head)));
  const cover = kept.find(s => s.id === 'cover');
  return { deck: { ...deck, title: cover ? cover.say.head.replace('\n', ' ') : deck.title, slides: kept, plain: Object.keys(plain).length ? { say: plain, slides: deck.slides.map(s => s.id), cut: slides.filter(s => !kept.includes(s)) } : undefined }, dropped };
}
