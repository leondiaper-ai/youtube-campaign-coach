/**
 * What makes this channel theirs: the names they keep using, the series they've built, the places they go,
 * and how they talk. Read from their own titles and comments, so nothing here is our description of them.
 */
import { nameKey } from '../surf';
import { alike, DAY, t, type Analysis } from './analyse';
import type { ChannelRead, Clip } from './types';

export type Thing = { name: string; kind: 'series' | 'phrase' | 'word' | 'person' | 'place'; clips: Clip[]; /** How it reads in a sentence. */ note: string };
export type Line = { text: string; clip: Clip; score: number };
export type World = { things: Thing[]; lines: Line[]; series: Thing | null; casing: 'lower' | 'upper' | 'mixed'; places: string[]; people: Thing[]; mark: string };

const EMO = new RegExp('[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{FE0F}\\u{200D}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}]', 'gu');
const NOTW = new RegExp('[^\\p{L}\\p{N} ]', 'gu');
const MARK = new RegExp('[♫♡★《》🎀🖤]', 'gu');
const LET = new RegExp('\\p{L}', 'gu');
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f\u2060-\u206f\u200b-\u200f]/g, '').toLowerCase().replace(/[’']/g, '');

// Words that say what kind of video it is, or sell something. Every artist has these, so they say nothing about one.
const GENERIC = new Set(('official video videos audio lyric lyrics visualiser visualizer music live performance performs session sessions remix version edit remaster remastered full song songs track tracks album albums ep single singles record tour tours tickets ticket sale '
  + 'out now new teaser trailer preview clip shorts short feat ft featuring with prod part pt vol volume episode ep. day days week weeks month year years today tomorrow tonight yesterday last first next one two three four five show shows festival gig concert stage crowd backstage '
  + 'thank thanks you your we us our they their it its this that these those the a an and or of to in on at for from by is are was be been will can just so very all more most what who when where how why not no yes up down back here there again ever always never get got go going come coming see seen watch listen hear play played playing playing '
  + 'love loved like really good great best favourite favorite big little night morning time moment moments everyone everybody people band fans youtube channel link bio pre order preorder save stream streaming available everywhere date dates announcement announced announcing uk us usa eu europe world top 2 1 3 4 5 hd 4k mv amp vs him her his she he i me my im ive dont cant were youre lets some any other another make made making behind scenes interview documentary film '
  + 'january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday then than but if as into over about after before right only own special happy ready soon much many way ways thing things say said says tell told know think feel feeling feels want need take took give gave find found look looking head heart life man men woman girl girls boy boys home house room comes coming limited edition premium jackets deluxe available starring family via brings bringing energy pure joy deep cuts access studio ally pally floor hour hours old young long high low hard easy').split(/\s+/));
const PROMO = /\b(tickets?|on sale|pre-?order|pre-?save|out now|out today|link in|bio|available|stream(ing)?|subscribe|watch the|full (video|version|set|show|song)|listen|announc\w*|tour dates?|dates|vinyl|merch|vote|nominat\w*|competition|win a|sign ?up|tune in|new (single|album|video|song|ep)|album|drops?|teaser|trailer|official|visuali[sz]er|lyric|audio|remix|feat\.?|ft\.?|screening|playlist|podcast|episode|by [A-Z]|recruiting|vacanc\w*|live (on|at|from|in))\b/i;
/** A slip in a caption is charming on a Short and embarrassing on a slide. */
const SLIP = /\b(your (never|not|always|welcome|gonna|going|the best)|its (a|been|not|the|time)|(could|would|should) of|teh|alot)\b/i;
const ROUGH = /\b(fuck\w*|f\*+k?\w*|shit\w*|cunt\w*|cunk\w*|bitch\w*|dick\w*|nigg\w*|fag\w*|suicid\w*|died|death|passing|rip|cancer|gaza|israel\w*|palestin\w*|trump|dildo|sex)\b/i;

/** Titles as people type them, cut where they pause. */
const parts = (title: string, artist: string) => title.replace(/#\S+/g, ' ').replace(/@\S+/g, ' ').replace(EMO, ' ').replace(new RegExp(artist.replace(/[^\w\s]/g, '.'), 'gi'), ' | ')
  .split(/[.,!?:;|()[\]"“”《》…\n/]|\s[-–—]\s|[–—]/).map(s => s.trim()).filter(Boolean);

const CITY = 'London|Manchester|Glasgow|Leeds|Bristol|Dublin|Belfast|Cardiff|Birmingham|Brighton|Liverpool|Sheffield|Stockport|Paris|Berlin|Amsterdam|Barcelona|Madrid|Lisbon|Milan|Rome|Brussels|Antwerp|Copenhagen|Stockholm|Oslo|Vienna|Prague|Budapest|Warsaw|Istanbul|New York|NYC|Brooklyn|Los Angeles|LA|San Francisco|Chicago|Nashville|Austin|Dallas|Boston|Philadelphia|Seattle|Denver|Red Rocks|Atlanta|Detroit|Minneapolis|Michigan|Toronto|Montreal|Vancouver|Mexico City|S[ãa]o Paulo|Rio|Buenos Aires|Santiago|Bogot[áa]|Tokyo|Osaka|Seoul|Shenzhen|Shanghai|Hong Kong|Singapore|Jakarta|Manila|Bangkok|Mumbai|Delhi|Lagos|Nairobi|Accra|Cape Town|Johannesburg|Sydney|Melbourne|Brisbane|Perth|Adelaide|Auckland|Wellington|Glastonbury|Coachella|Primavera|Roskilde|Fuji Rock|Lollapalooza|Bonnaroo|Rock Werchter|Ally Pally|Alexandra Palace|Roundhouse|Barrowlands?|Hollywood Forever|Tiny Desk|KEXP';

export function readWorld(read: ChannelRead, A: Analysis): World {
  const artist = A.artist, me = nameKey(artist), mine = new Set(plain(artist).split(/\s+/));
  const songKeys = new Set(Array.from(A.songs.keys())), records = A.eras.map(e => nameKey(e.name)).concat(A.coming ? [A.coming.key] : []);
  const isSong = (k: string) => songKeys.has(k) || records.some(r => r.length > 3 && (r === k || r.includes(k) || k.includes(r)));
  const songText = Array.from(A.songs.values()).map(s => ` ${plain(s.name)} `);

  /* Names and phrases that come back across different uploads. */
  const seen = new Map<string, { clips: Set<Clip>; forms: Map<string, number>; n: number; caps: number; long: number }>();
  for (const c of A.clips) {
    const once = new Set<string>();
    for (const p of parts(c.title, artist)) {
      const w = p.split(/\s+/).filter(Boolean), shout = p === p.toUpperCase();
      for (let i = 0; i < w.length; i++) for (let n = 1; n <= 4 && i + n <= w.length; n++) {
        const form = w.slice(i, i + n).join(' ').replace(/^['’‘]+|['’‘]+$/g, ''), key = plain(form).replace(NOTW, '');
        if (!key || once.has(key)) continue; once.add(key);
        const ks = key.split(' '), g = ks.map(k => GENERIC.has(k) || /^\d+$/.test(k) || mine.has(k));
        if (/\d/.test(key) || g[g.length - 1] || (g[0] && !(ks[0] === 'the' && n > 1)) || g.filter(Boolean).length > ks.length / 2) continue;
        if (n === 1 && (key.length < 4)) continue;
        const e = seen.get(key) ?? { clips: new Set<Clip>(), forms: new Map<string, number>(), n, caps: 0, long: 0 };
        e.clips.add(c); e.forms.set(form, (e.forms.get(form) ?? 0) + 1); if (!shout && /^[A-Z]/.test(form)) e.caps++; if (!c.short) e.long++;
        seen.set(key, e);
      }
    }
  }
  const cityRe = new RegExp(`\\b(${CITY})\\b`, 'g');
  const isPlace = (s: string) => new RegExp(`^(the )?(${CITY})( .*)?$|\\s(${CITY})$`, 'i').test(s);
  // Guests are people, not phrases.
  const guests = new Map<string, Set<Clip>>();
  for (const c of A.clips) {
    const m = c.title.match(/\b(?:feat|ft|featuring)\.?\s+([^()[\]|]+?)(?=\s*[()[\]|]|\s[-–—]\s|$)/i);
    for (const g of (m?.[1] ?? '').split(/\s*(?:,|&|\band\b)\s*/)) if (g.length > 2 && g.length < 30) guests.set(g.trim(), (guests.get(g.trim()) ?? new Set()).add(c));
  }
  const guestKeys = Array.from(guests.keys()).map(nameKey);
  let found = Array.from(seen.entries()).map(([key, e]) => {
    const clips = Array.from(e.clips), k = nameKey(key), days = new Set(clips.map(c => c.at.slice(0, 10))).size;
    const form = Array.from(e.forms.entries()).sort((a, b) => b[1] - a[1])[0][0];
    return { key, k, form, clips, n: e.n, days, caps: e.caps / clips.length, long: e.long };
  }).filter(x => x.clips.length >= (x.n === 1 ? 4 : 3) && x.days >= 2 && x.k !== me && !isSong(x.k) && !isPlace(x.form) && !guestKeys.some(g => g.includes(x.k) || x.k.includes(g))
    && !(x.n === 2 && x.key.startsWith('the ') && x.caps < 0.5)
    // "T A N G K" spelt out isn't a phrase, and nor is half of "Divide & Conquer".
    && !x.form.split(' ').some(p => nameKey(p).length < 1) && x.form.split(' ').some(p => nameKey(p).length > 2)
    // Part of a song title that turns up in every version of that song.
    && !songText.some(s => s.includes(` ${x.key} `))
    && (x.n > 1 || x.caps > 0.6 || x.clips.length >= Math.max(6, A.clips.length * 0.035)));
  // Keep the longest form: "Rehearsal Tapes", not "Rehearsal" and "Tapes".
  found = found.filter(x => !found.some(y => y !== x && y.n > x.n && ` ${y.key} `.includes(` ${x.key} `) && y.clips.length >= x.clips.length * 0.6));
  found = found.filter(x => !found.some(y => y !== x && y.n < x.n && ` ${x.key} `.includes(` ${y.key} `) && x.clips.length < y.clips.length * 0.6));

  /* Numbered runs: "Drop 1" to "Drop 7", "Wsk Life 4". */
  const runs = new Map<string, { form: string; clips: Clip[]; nums: Set<number> }>();
  for (const c of A.clips) for (const p of parts(c.title, artist)) {
    const m = p.match(/^(.{3,28}?)\s*#?\s*(\d{1,2})$/);
    if (!m || !/[a-z]{3}/i.test(m[1]) || isPlace(m[1].trim()) || /\d{1,2}[./]\d{1,2}[./]\d{2}/.test(c.title) || /\b(top|pt|part|day|act|live|at|may|june?|july?|sept?\w*|octo?\w*|nov\w*|dec\w*|jan\w*|feb\w*|mar\w*|apr\w*|aug\w*)$/i.test(m[1]) || isSong(nameKey(m[1])) || isSong(nameKey(p))) continue;
    const k = nameKey(m[1]), r = runs.get(k) ?? { form: m[1].trim(), clips: [], nums: new Set<number>() }; r.clips.push(c); r.nums.add(+m[2]); runs.set(k, r);
  }
  const recency = (cs: Clip[]) => Math.max(...cs.map(c => t(c.at)));
  const fresh = (cs: Clip[]) => A.now - recency(cs) < 800 * DAY;
  const by = (cs: Clip[]) => [...cs].sort((a, b) => b.views - a.views);
  const things: Thing[] = [];
  for (const r of Array.from(runs.values())) if (r.nums.size >= 3) things.push({ name: r.form, kind: 'series', clips: by(r.clips), note: `${r.nums.size} so far` });
  for (const x of found.sort((a, b) => b.clips.length * (b.n > 1 ? 2 : 1) - a.clips.length * (a.n > 1 ? 2 : 1))) {
    if (things.some(q => alike(nameKey(q.name), x.k) > 0.7 || nameKey(q.name).includes(x.k) || x.k.includes(nameKey(q.name)))) continue;
    // A name on several full-length videos is a series. In captions only, it's just how they talk.
    // "Live from El Coyote" is where it was filmed. A series has its name in front.
    const fronts = x.clips.filter(c => !c.short && !new RegExp(`\\b(?:from|at|in)\\s+(?:the\\s+)?${x.form.replace(/[^\w\s]/g, '.')}`, 'i').test(c.title)).length;
    const kind: Thing['kind'] = x.n > 1 && x.long >= 3 && fronts >= 3 ? 'series' : x.n > 1 ? 'phrase' : 'word';
    things.push({ name: x.form, kind, clips: by(x.clips), note: '' });
  }

  /* People they keep working with. */
  const who = new Map<string, Set<Clip>>();
  for (const c of A.clips) {
    const d = c.desc.match(/\bdirect(?:ed by|or)\s*[:\-–]?\s*([A-Z][\w’'.-]+(?:\s+[A-Z][\w’'.-]+){1,2})/);
    if (d && !/little|rep|photography/i.test(d[1])) who.set(d[1].trim(), (who.get(d[1].trim()) ?? new Set()).add(c));
  }
  const people: Thing[] = Array.from(who.entries()).filter(([n, s]) => s.size >= 2 && alike(nameKey(n), me) < 0.7).sort((a, b) => b[1].size - a[1].size).slice(0, 2)
    .map(([name, s]) => ({ name, kind: 'person' as const, clips: by(Array.from(s)), note: `directed ${s.size} videos here` }));

  const guest = Array.from(guests.entries()).filter(([, s]) => new Set(Array.from(s).map(c => c.song ?? c.id)).size >= 2).sort((a, b) => b[1].size - a[1].size)[0];
  if (guest) people.push({ name: guest[0], kind: 'person', clips: by(Array.from(guest[1])), note: `on ${new Set(Array.from(guest[1]).map(c => c.song ?? c.id)).size} songs here` });

  const pc = new Map<string, number>();
  for (const c of A.clips) if (A.now - t(c.at) < 500 * DAY) for (const m of Array.from(new Set(c.title.match(cityRe) ?? []))) pc.set(m, (pc.get(m) ?? 0) + 1);
  const places = Array.from(pc.entries()).sort((a, b) => b[1] - a[1]).map(x => x[0]);

  /* How they talk. Lines a stranger could only have got from them. */
  const typical = [...A.shorts.map(c => c.views)].sort((a, b) => a - b)[Math.floor(A.shorts.length / 2)] || 1;
  const lines: Line[] = [];
  for (const c of A.clips) {
    if (!c.short && c.fmt !== 'other' || A.now - t(c.at) > 900 * DAY) continue;
    const text = c.title.replace(/\s*#\S+/g, '').replace(/[\u2060-\u206f]/g, '').replace(/\s+/g, ' ').trim();
    const w = text.split(' '), letters = (text.match(LET) ?? []).length;
    if (w.length < 3 || w.length > 15 || text.length > 84 || letters < text.length * 0.6 || /@|https?:|\d{4}|\s[-–—]\s|\|/.test(text) || PROMO.test(text) || ROUGH.test(text) || SLIP.test(text) || nameKey(text).includes(me) && me.length > 4 || /^(live|backstage|bts)\b/i.test(text)) continue;
    if (w.filter(k => /[a-z]/i.test(k)).length < 4 && !/^[^!]*[a-z][.?]?$/i.test(text)) continue;
    if (c.song && nameKey(text).length < c.song.length + 8) continue;
    if (/\b(jools|kimmel|fallon|graham norton|colbert|letterman|snl)\b/i.test(text)) continue;
    // "alita and abena!! angels" is a shout-out. Nobody outside the room knows who that is.
    if (/^\w+ (?:and|&|\+) \w+\s*[!.,]/i.test(text)) continue;
    // Cut off mid-sentence by whoever scheduled it.
    if (/\b(the|a|an|and|to|of|in|on|at|for|with|have|by|who|is|x)$/i.test(text.replace(/[\s.!?]+$/, ''))) continue;
    const own = plain(text).split(' ').filter(k => !GENERIC.has(k.replace(/[^a-z0-9]/g, ''))).length;
    const thanks = /\b(thank|thanks|see you|tonight|tomorrow|last night|this week|happy birthday|festival)\b/i.test(text);
    const age = (A.now - t(c.at)) / (365 * DAY);
    const flat = plain(text).replace(NOTW, ''), named = things.some(q => flat.includes(plain(q.name))) || songText.some(s => s.length > 6 && ` ${flat} `.includes(s));
    const shout = text === text.toUpperCase(), proper = shout ? 0 : w.slice(1).filter(k => /^[A-Z][a-z]/.test(k)).length;
    const score = Math.min(1.6, own * 0.4) - (named ? 1.6 : 0) - proper * 0.7 + (/[!?]|\b(i|we|you|your|my|our|im|ur)\b/i.test(text) ? 1 : 0) + (w.length <= 7 ? 1.6 : w.length <= 10 ? 0.8 : 0) + Math.min(1.5, Math.log10(Math.max(1, c.views / typical)) * 1.2) - (thanks ? 1.8 : 0) - age * 0.7 - (new RegExp(`\\b(${CITY})\\b`, 'i').test(text) ? 1.2 : 0);
    lines.push({ text, clip: c, score });
  }
  lines.sort((a, b) => b.score - a.score);
  const picked: Line[] = [];
  for (const l of lines) { if (l.score < 2.3 || picked.some(p => alike(nameKey(p.text), nameKey(l.text)) > 0.5 || p.clip.at.slice(0, 7) === l.clip.at.slice(0, 7) && picked.length < 3)) continue; picked.push(l); if (picked.length === 5) break; }

  /* Do they shout or whisper? Only titles typed by hand count, not label ones. */
  const hand = A.clips.filter(c => A.now - t(c.at) < 900 * DAY && !/ [-–—] |official/i.test(c.title)).map(c => c.title.replace(/#\S+|@\S+/g, '')).filter(s => (s.match(/[a-z]/gi) ?? []).length > 6);
  const low = hand.filter(s => /^[^A-Z]*$/.test(s.replace(/\bI\b/g, ''))).length, up = hand.filter(s => (s.match(/[A-Z]/g) ?? []).length > (s.match(/[a-z]/gi) ?? []).length * 0.8).length;
  const lower = artist === artist.toLowerCase() && /[a-z]/.test(artist);
  const casing = lower || (hand.length >= 8 && low > hand.length * 0.4) ? 'lower' as const : hand.length >= 8 && up > hand.length * 0.3 ? 'upper' as const : 'mixed' as const;

  // A venue they played, or a film they wrote a song for, belongs to somebody else.
  const away = (q: Thing) => {
    const name = q.name.replace(/[^\w\s]/g, '.'), gig = new RegExp(`\\b(?:live|at|from|in|for)\\s+(?:the\\s+|london.s\\s+)?${name}`, 'i');
    const where = new RegExp(`${name}[\\s,|–—-]*(?:(?:${CITY})\\b|\\d{1,2}[./]\\d{1,2}|\\d{1,2}(?:st|nd|rd|th))|(?:${CITY})[\\s,|–—-]+${name}`, 'i');
    return q.kind === 'phrase' && q.clips.filter(c => gig.test(c.title) || where.test(c.title) || /soundtrack|motion picture/i.test(c.desc.slice(0, 500))).length * 2 >= q.clips.length || /^(?:north|south|latin|central) america$/i.test(q.name);
  };
  const live = things.filter(q => fresh(q.clips) && !away(q));
  const series = live.find(q => q.kind === 'series' && q.clips.filter(c => !c.short).length >= 2) ?? null;
  const em = new Map<string, number>();
  for (const c of A.clips) for (const e of Array.from(new Set(c.title.match(MARK) ?? []))) em.set(e, (em.get(e) ?? 0) + 1);
  return { things: live.slice(0, 8), lines: picked, series, casing, places, people, mark: Array.from(em.entries()).filter(e => e[1] >= 5).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' };
}
