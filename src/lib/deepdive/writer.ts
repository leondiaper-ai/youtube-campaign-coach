/**
 * The writing step. The analysis decides what is true, which idea leads and what to do about it. A writer then says it
 * in a way that could only be about this artist. It gets a fact sheet, never the raw channel, and every line it sends
 * back is checked here. A line that adds a number, a name or an absolute we can't back up is dropped, and the plain
 * line it was replacing stays. So the worst a bad answer can do is nothing.
 */
import { digits as digits_ } from './agree';
import { analyse } from './analyse';
import { LESSONS } from './intel';
import { PRACTICE } from './practice';
import { PAST, pastFor, type Past } from './library';
import type { ChannelRead, Deck, Say, Slide } from './types';

export type Lines = Record<string, { head?: string; punch?: string }>;
export type Dropped = { id: string; line: string; why: string };

/** Lines from other people's decks. */
const USED = () => PAST.flatMap(p => p.lines.map(l => [p.artist, bare(l)] as const));

/** What the last few dozen decks said, so this one doesn't. */
export type Said = { artist: string; lines: string[] };
export const linesOf = (d: Deck): string[] => d.slides.filter(s => d.plain?.say[s.id]).flatMap(s => [s.say.head, s.say.punch !== d.plain!.say[s.id].punch ? s.say.punch : undefined]).filter((l): l is string => !!l);

/** Their own words, straight off the channel, and slides where the wording is the product. */
const LEAVE = new Set(['tools', 'pairs', 'compare', 'lessons', 'roll', 'three', 'check', 'rhythm']);
const left = (s: Slide) => LEAVE.has(s.scene) || s.data?.keep === true || ['plan', 'moment', 'since', 'ways', 'ready'].includes(s.id);

/** Which of our past decks had the same problem. */
const LIKE: Record<string, string> = { nolive: 'live', winner: 'unsung', unsung: 'unsung', onefmt: 'alone', quiet: 'gaps', old: 'catalogue', busy: 'busy', build: 'release' };
const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/\u2011/g, '-');
const bare = (s: string) => ` ${flat(s).replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function factSheet(deck: Deck, read: ChannelRead, said: Said[] = [], learned: string[] = []): { said: Said[]; /** Lessons the owner has approved from finished campaigns. */ learned: string[]; artist: string; records: string[]; songs: string[]; captions: string[]; past: Past[]; slides: (Say & { id: string; facts: unknown; do?: string })[] } {
  const A = analyse(read);
  const caption = A.clips.filter(c => c.short || c.fmt === 'other' || c.fmt === 'bts').sort((p, q) => q.at.localeCompare(p.at)).map(c => c.title.replace(/#\S+|https?:\S+/g, '').replace(/\s+/g, ' ').trim());
  return {
    said: said.filter(q => q.artist !== deck.artist), learned,
    artist: deck.artist, records: A.eras.filter(e => e.named).map(e => e.name),
    songs: Array.from(A.songs.values()).map(s => s.name).slice(0, 60),
    captions: Array.from(new Set(caption)).filter(s => s.length > 5).slice(0, 60),
    past: pastFor([...deck.slides.filter(s => s.scene === 'idea').map(s => LIKE[String(s.data?.key)] ?? ''), ...deck.slides.map(s => s.id)], [...deck.slides, ...(deck.more ?? []).map(m => m.slide)].some(s => s.id === 'check'), deck.artist),
    slides: deck.slides.filter(s => !left(s)).map(s => ({ id: s.id, ...s.say, facts: slim(s) })),
  };
}
/** What the slide shows, without the ids and measurements that only the page needs. */
function slim(s: Slide): unknown {
  const skip = new Set(['id', 'clip', 'clips', 'strip', 'share', 'key', 'link', 'v', 'from', 'to', 'drop']);
  const go = (v: unknown): unknown => Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => (!skip.has(k) || Array.isArray(x) && x.some(q => typeof q === 'object')) && x !== null && k !== 'strip').map(([k, x]) => [k, go(x)])) : v;
  return go(s.data ?? {});
}

/** The brief. Everything the writer needs to work the way we do, with nobody there to ask. */
export const BRIEF = `You write the headlines for a deep dive on one artist's YouTube channel. It goes to people who work in music: the artist, managers, label teams, YouTube. They are busy. They should get each page in two seconds and know what to do. The research is finished and correct. You are not adding to it. You are saying it straighter, and making it sound like it could only be about this artist.

HOW THE DECK WORKS
- One or two big ideas (idea1, idea2) run through the whole thing. Every other page proves them or acts on them.
- The big ideas say what's happening, why it matters and what to do. The what and the do are already written. You write the headline and, if you can beat it, the why ("punch").
- The picture on each page does the explaining: a pattern of what went out, songs with holes where a version is missing, formats set in type as big as their views. The headline says what the picture means. Never read out the numbers on the page: people can see them. “A typical video gets 93K. A live one gets 22K.” is a caption, not a headline.

WHAT TO DO
1. The cover carries the big idea, in this artist's own language if there is some. Read the captions: a phrase they repeat, a joke, a world. A song or record title can do it too. It has to land for someone who has never seen the channel. If a phrase would need explaining, don't use it. Be on the artist's side: no digs.
2. Every other headline is plain and blunt. Say the thing. "Five songs. One video each." beats anything clever. The plain line you're given is often already right: leave it out of your reply if yours isn't better.
3. "punch" is one sentence, 100 characters at most, on why it matters for this artist. Only for slides that have one already.

RULES
- Two short lines split by \\n, 34 characters a line at most. The cover is 56 characters at most in total. Shorter is better.
- Each slide keeps its meaning exactly. If the plain line says one of five, yours can't suggest none.
- Use only the facts on that slide. No new numbers, names, dates, reasons or feelings.
- We don't know why anything did well. Never say what caused it.
- We can't see the banner, the spotlight video, end screens or anything in YouTube Studio. Never say what they show or don't.
- Views are not people. Likes are not people.
- A live version is a moment in a campaign, not a box to tick on every single. Never suggest live for everything. If a slide's facts don't mention live, neither do you: plenty of artists don't play live, and that isn't a fault.
- The artist will read this. Play with the songs and the record, never with the artist as a person: no dating, flirting or falling for them, nothing about looks, age, body or private life.
- Talk like someone sure of their ground: short, warm, grown-up. No metaphors except on the cover. No puns after the cover.
- Leave alone: journey, unlock, elevate, leverage, storytelling, content, engagement, algorithm, moments that matter, "not just X but Y", and the word "door".
- No hedging and no small print. If it needs a caveat, choose a plainer line.
- ALREADY SAID is what other artists' decks say. Don't reuse a line or a sentence shape from it.

Reply with JSON only, no other words:
{"idea":"the big idea in one plain sentence","lines":{"slideId":{"head":"line one\\nline two","punch":"..."}}}`;

/** The second reader. It never sees the brief, so it isn't won over by a good line. */
export const PROOF = `You are a fact checker for a presentation about one artist's YouTube channel. You get their own words from the channel, then slides. Each slide has its facts, the plain headline we know is true, and a new headline. Some have a new closing line (punch). The facts are on the slide next to the headline, so the reader sees both.

Fail a line only if a careful reader would come away believing something false, or the artist would wince:
- it changes how many, which, who or when
- it turns "we didn't find it" into "it doesn't exist"
- it treats views, likes or comments as a number of people, or as people choosing something
- it states a reason, a feeling or a trend the facts don't give, or says as fact why a video or Short did well
- it says what the banner, the front page or the end screens show, which we can't see
- it is true of one item but says it of all
- it jokes about the artist as a person, such as dating, flirting with or falling for them, or mentions looks, age, body or private life. Playing with a song or record title is fine
- it makes no sense even with the slide's facts beside it

These are fine: a metaphor, a joke, a short instruction, general advice or experience about how music channels work, and any phrase or character from their own words, even a strange one. They named it, so using it claims nothing.

Reply with JSON only: {"fail":{"slideId":"why, in under 15 words"}}. If everything is fine: {"fail":{}}`;

/** Models wrap JSON in all sorts of things. Take the outermost object. */
export function readJson(s: string): Record<string, any> | null {
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  try { return a >= 0 && b > a ? JSON.parse(s.slice(a, b + 1)) : null; } catch { return null; }
}

export type Ask = (system: string, user: string, kind: 'write' | 'check') => Promise<string>;
type Sheet = ReturnType<typeof factSheet>;
const clean = (v: unknown): Lines => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).map(([id, l]) => [id, Object.fromEntries(Object.entries(l && typeof l === 'object' ? l : {}).filter(([k, x]) => ['head', 'punch'].includes(k) && typeof x === 'string'))]));

export const writePrompt = (sheet: Sheet) => `PAST DEEP DIVES, for how to think. Never reuse their words.\n${sheet.past.map(p => `${p.artist}. ${p.idea}\n${p.lines.map(l => `  “${l}”`).join('\n')}`).join('\n')}\n\nWHAT WE'VE LEARNED, across about thirty channels\n${[...LESSONS.map(l => l.think), ...sheet.learned].map(l => `- ${l}`).join('\n')}\n\nALREADY SAID\n${sheet.said.slice(-12).map(q => `${q.artist}: ${q.lines.slice(0, 9).map(l => l.replace('\n', ' / ')).join(' | ')}`).join('\n') || '(nothing yet)'}\n\nTHIS ARTIST\n${JSON.stringify({ ...sheet, past: undefined, said: undefined, learned: undefined })}`;
export const checkPrompt = (before: Deck, after: Deck, sheet: Sheet, only?: string[]) => JSON.stringify({
  their_own_words: sheet.captions,
  slides: after.slides.filter(s => after.plain?.say[s.id] && (!only || only.includes(s.id))).map(s => { const plain = before.slides.find(q => q.id === s.id)!.say; return { id: s.id, facts: slim(s), plain, new: { head: s.say.head, ...(s.say.punch !== plain.punch ? { punch: s.say.punch } : {}) } }; }),
});

/** Write, check, fix once, check again. Anything still in doubt goes back to the plain line. */
export async function write(deck: Deck, sheet: Sheet, ask: Ask): Promise<{ deck: Deck; idea?: string; dropped: Dropped[] }> {
  const user = writePrompt(sheet), first = readJson(await ask(BRIEF, user, 'write'));
  if (!first?.lines) return { deck, dropped: [] };
  let lines = clean(first.lines), out = rewrite(deck, lines, sheet);
  const dropped: Dropped[] = [];
  /** Null means the reader didn't answer, and then nothing it hasn't seen is used. */
  const proof = async (only?: string[]): Promise<Dropped[] | null> => {
    if (!out.deck.plain) return [];
    const r = readJson(await ask(PROOF, checkPrompt(deck, out.deck, sheet, only), 'check').catch(() => ''));
    return r && r.fail && typeof r.fail === 'object' ? Object.entries(r.fail).filter(([id]) => lines[id]).map(([id, why]) => ({ id, line: lines[id].head ?? '', why: String(why).slice(0, 140) })) : null;
  };
  const doubt = await proof();
  if (!doubt) return { deck, dropped };
  const bad = [...out.dropped, ...doubt.filter(d => !out.dropped.some(q => q.id === d.id))];
  dropped.push(...bad);
  for (const d of bad) delete lines[d.id];
  if (bad.length) {
    const again = readJson(await ask(BRIEF, `${user}\n\nYour idea was: ${String(first.idea ?? '')}\nLines already in use: ${JSON.stringify(Object.values(lines).map(l => l.head))}\nThese lines didn't pass. Write only these slides again, keeping the idea, or leave a slide out.\n${bad.map(d => `${d.id}: “${d.line.replace('\n', ' / ')}” ${d.why}`).join('\n')}`, 'write').catch(() => ''));
    const fixed = clean(again?.lines), ids = bad.map(d => d.id).filter(id => fixed[id]);
    if (ids.length) {
      const sure = lines; lines = { ...lines }; for (const id of ids) lines[id] = fixed[id];
      out = rewrite(deck, lines, sheet);
      const still = await proof(ids);
      dropped.push(...out.dropped, ...(still ?? []));
      if (!still) lines = sure; else for (const d of [...out.dropped, ...still]) delete lines[d.id];
    }
  }
  out = rewrite(deck, lines, sheet);
  return { deck: out.deck, idea: typeof first.idea === 'string' ? first.idea.slice(0, 240) : undefined, dropped };
}

const STOCK = /\b(journey|unlock\w*|elevat\w+|leverag\w+|storytelling|content|engagement|algorithm\w*|game.?chang\w+|seamless\w*|resonat\w*|ecosystem|strateg\w+|optimi[sz]\w+|watcher|not just|more than just|retention|impressions|click.?through|went viral|viral)\b/i;
const LIVE = /\b(live (?!on\b|forever\b|for\b)|live[.!?]?$|acoustic|unplugged|gigs?|on stage)/im;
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
  // When some of the big songs have a live version, “no live versions” is wrong wherever it's said.
  const grid = [...deck.slides, ...(deck.more ?? []).map(m => m.slide)].find(s => s.scene === 'holes')?.data as { hole: number; rows: { slots: unknown[] }[] } | undefined;
  // The full grid says the same thing when that's the one in the deck.
  const wide = [...deck.slides, ...(deck.more ?? []).map(m => m.slide)].find(s => s.scene === 'audit')?.data as { cols: { label: string }[]; rows: { slots: unknown[]; shorts: unknown }[] } | undefined;
  const has = (r: { slots: unknown[]; shorts: unknown }, re: RegExp) => wide!.cols.some((c, i) => re.test(c.label) && !!r.slots[i]);
  const rows: unknown[][] | undefined = grid?.rows.map(r => r.slots) ?? wide?.rows.map(r => [true, has(r, /lyric|visualiser/i), has(r, /live|set/i), r.shorts]);
  const some = rows && [2, 1, 3].filter(i => { const n = rows.filter(r => r[i]).length; return n > 0 && n < rows.length; });
  const NONE: Record<number, RegExp> = { 1: /\b(no|not one|not a single|zero) (lyric|visualiser|words)/i, 2: /\b(no|not one|not a single|zero) (live|acoustic)/i, 3: /\b(no|not one|not a single|zero) shorts?\b/i };
  const slides = deck.slides.map(s => {
    const want = lines[s.id]; if (!want || left(s)) return { ...s };
    const facts = [JSON.stringify(slim(s)), s.say.kicker, s.say.head, s.say.body, s.say.punch, s.next?.title, s.next?.do].filter(Boolean).join(' '), told = bare(facts);
    const has = (name: string) => { const n = name.replace(/[’']s$/i, ''), m = MONTHS.find(k => k === n.toLowerCase()); return m ? told.includes(` ${m.slice(0, 3)} `) || told.includes(` ${m} `) : words.includes(bare(n)) || words.includes(bare(name)); };
    // The slide's own figures, and how many things are on it: a list of three can be called three.
    const known = new Set(figures(facts)); for (const v of Object.values(s.data ?? {})) if (Array.isArray(v)) known.add(String(v.length));
    // Four of five leaves one.
    for (const m of Array.from(flat(facts).matchAll(/\b(\w+)(?: of (?:the )?| ?\/ ?)(\w+)\b/g) as unknown as RegExpMatchArray[])) { const [x, y] = [m[1], m[2]].map(w => (w in NUM ? NUM[w] : Number(w))); if (y > x && y <= 30) known.add(String(y - x)); }
    for (const k of Array.from(known)) { const m = k.match(/^(\d+)\.\d+([kmb%]?)$/); if (m) known.add(m[1] + m[2]); }
    if (s.id === 'cover') figures(sheet.captions.join(' ')).forEach(k => known.add(k));
    const wrong = (line: string, max: number): string => {
      if (line.length > max) return 'too long';
      const twin = sheet.said.find(q => q.lines.some(l => l.trim().split(/\s+/).length > 3 && bare(line) === bare(l))); if (twin) return `already said about ${twin.artist}`;
      const copy = USED().find(([, l]) => l.trim().split(' ').length > 2 && bare(line).includes(l)); if (copy) return `already said about ${copy[0]}`;
      if (STOCK.test(line)) return `stock phrase: ${line.match(STOCK)![0]}`;
      const none = some?.find(i => NONE[i].test(line)); if (none && !/\b(most|some|\w+ of the|two|three|four|five)\b/i.test(line)) return 'says none, when some do';
      // YouTube's own advice lists live among the versions. That's not the slide saying it.
      if (LIVE.test(line) && !LIVE.test(facts.split(PRACTICE.formats.line).join(' '))) return 'brings up live when the slide doesn’t';
      const extra = figures(line).find(k => !known.has(k) && !(k === '1' && !/\b1\b/.test(line)));
      if (extra) return `a figure that isn’t on the slide: ${extra}`;
      // In a song title or a caption these words aren't claims.
      const sure = (line.match(SURE) ?? []).find(w => !told.includes(` ${bare(w).trim()} `) && !(w.toLowerCase() === 'first' && /\bfirst[.\n]/i.test(line)) && !(['fans', 'works'].includes(s.id) && /^(first|most)$/i.test(w)) && !(/^(none|nobody|never|nothing|only|all|every)$/i.test(w) && /\b(none|nobody|never|nothing|no|not|don t|didn t|dont|didnt|only|all|every)\b/.test(told)));
      if (sure) return `claims too much: ${sure}`;
      // Names: capitals that aren't opening a sentence have to be on the channel.
      for (const m of Array.from(line.matchAll(/([^\s])?(\s+)([A-Z][\w’']+(?:\s+[A-Z][\w’']+)*)/g) as unknown as RegExpMatchArray[])) if (m[1] && !/[.!?:“"\n]/.test(m[1]) && !m[2].includes('\n') && !has(m[3])) return `a name we don’t have: ${m[3]}`;
      for (const m of Array.from(line.matchAll(/“([^”]+)”/g) as unknown as RegExpMatchArray[])) if (!words.includes(bare(m[1]))) return `a quote we can’t find: ${m[1]}`;
      return '';
    };
    const say = { ...s.say }; let used = false;
    const take = (k: 'head' | 'punch', max: number) => {
      const line = want[k]?.trim(); if (!line || line === s.say[k]) return;
      const parts = line.split('\n');
      const digits = (x: string) => (x.match(/\d[\d.,]*/g) ?? []).length;
      const bad = k === 'head' && s.id !== 'cover' && digits(line) > digits(s.say.head) ? 'reads out the numbers' : k === 'head' && (parts.length > 2 || parts.some(p => p.length > 38)) ? 'too long' : k === 'head' && heads.has(bare(line)) ? 'said already' : k === 'punch' && digits_(s.say.body).some(d => digits_(line).includes(d)) ? 'repeats a figure from the line above' : wrong(line, max);
      if (bad) { dropped.push({ id: s.id, line, why: bad }); return; }
      if (k === 'head') heads.add(bare(line));
      say[k] = line.replace(/(\w)'(?=\w)/g, '$1’'); used = true;
    };
    take('head', s.id === 'cover' ? 62 : 74); if (s.say.punch) take('punch', 120);
    if (!used) return { ...s };
    plain[s.id] = s.say;
    return { ...s, say };
  });
  const cover = slides.find(s => s.id === 'cover');
  return { deck: { ...deck, title: cover ? cover.say.head.replace('\n', ' ') : deck.title, slides, plain: Object.keys(plain).length ? { say: plain, slides: deck.slides.map(s => s.id), cut: [] } : undefined }, dropped };
}
