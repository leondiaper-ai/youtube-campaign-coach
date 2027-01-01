import { commentScore } from './surf';
import { PLACES, PLACE } from './comePlaces';

/** "Come play here": turning what fans write under an artist's videos into a list of places asking for them. */

/** One comment as we keep it. `who` is a number for this reading only: it stops one keen fan counting ten times, and says nothing about them. */
export type Note = { t: string; l: number; at: string; v: string | null; id: string; who: number };
/** n fans, l likes on what they wrote, asks: how many of those fans asked the artist to come. q is the one we show, `en` its translation, `id` and `v` lead to it on YouTube. */
export type Row = { p: string; off: boolean; la: number; lo: number; n: number; l: number; asks: number; q: string; en: string; town: string; at: string; v: string | null; id: string };
/** What Gemini made of one comment. */
export type Read = { place: string; ask: boolean; town: string; en: string; show: number };

/** Ways of asking, in the languages that turn up most. Each is one search. */
export const ASKS = ['come to', 'please come', 'tour in', 'concert in', 'never comes', 'vengan a', 'ven a', 'venham', 'vem pro', 'konser', 'приезжайте', 'концерт', '来て', 'gel'];

/** Words that mean the place is there for some other reason. */
const OTHER = /\bwars?\b|bomb|\bkill|deploy|soldier|genocide|\bmovie|\bscene\b|burnt|inspired by|dictator|subscrib|#\d|years? old|my (mum|mom|dad)|saddam|upheaval|invad|invasion|politic|president|government|regime|refugee|terror|protest|hostage|sanction|\bdied\b|\bdead\b|\bnazi|hitler|trump|putin|\bbank\b|ბანკ|войн|guerra|\brip\b|free palestine|\bflag\b|\bal chile\b|(?:was|is) (?:this|it) (?:video )?(?:shot|filmed|made)/i;
const ASKING = new RegExp("(?<![\\p{L}])(?:come (?:to|in|here|back to|perform|play)|pl+(?:ea+)?[sz]+e* come|(?:please|pls|plz).{0,25}visit|will you come|when are you coming|visitar a|(?:concert|tour|perform|gig|show|play) (?:in|at)|next tour|ven a|ven[ií] a|vengan|venham|vem pro|vem para|gene? gel|bekliyoruz|konser di|приезжай\\p{L}*|приедь\\p{L}*|приїж\\p{L}*|ждём|ждем)(?![\\p{L}])|来て|来日|내한|와주세요|تعال", 'iu');
/** Nobody reads these before they show, and the screen only knows our alphabet, so other scripts are counted but not quoted until Gemini has read them. */
const LATIN = (t: string) => !new RegExp('[^\\p{Script=Latin}\\P{L}]', 'u').test(t);
const FLAGS = new RegExp('[\\u{1F1E6}-\\u{1F1FF}]{2}', 'gu');
const ADVERT = /https?:|www\.|check (out )?my|promo/i;

/** Where a comment says it's from. Lists of countries, long essays and arguments say nothing useful, so they come back empty. */
export function placesIn(text: string): string[] {
  const t = text.trim(), low = t.toLowerCase(), flags = new Set(t.match(FLAGS) ?? []);
  if (t.length > 240 || OTHER.test(t) || ADVERT.test(t) || flags.size > 3) return [];
  const hit = PLACES.filter(p => p.there.test(low) || (p.local?.test(low) ?? false) || (flags.size < 3 && flags.has(p.emoji))).map(p => p.p);
  return hit.length > 3 ? [] : hit;
}
export const asksIn = (text: string) => ASKING.test(text);

/** Fine to count, not to put on a page. */
const NOT_QUOTED = /nyash|\b(ass|arse|booty|boobs?|tits?|sexy|sex|horny|naked|bitch\w*|hoe|dick|cock|pussy|shit\w*|fuck\w*|marry me|whats ?app)\b|should have come|if you|\d{6,}/i;
/** Fans sometimes give their address, number or email. Years, ages and counts are fine; any other number, an @ or a street word with a number beside it means we count them and never show it. */
const HARMLESS = new RegExp("\\b(?:19|20)\\d\\d\\b|\\b(day|days|año|años|ano|anos|part|top) ?#?\\d{1,4}\\b|\\b\\d{1,4}(?= ?(years?|yrs?|yo\\b|days?|times?|hours?|hrs?|minutes?|mins?|months?|weeks?|fans?|people|songs?|albums?|percent|%|million|k\\b|am\\b|pm\\b|st\\b|nd\\b|rd\\b|th\\b|años?|anos?|veces|vezes|horas?|días?|dias?|meses|ans\\b|fois|jahre|lat\\b|год|лет|年|回))|\\b\\d{1,2}[:.h]\\d\\d\\b|\\b(?:10|100|1000|24/7|3000|1|2|3)\\b", 'giu');
const STREET = new RegExp("(?<!\\p{L})(ul\\.|ulica|street|st\\.|road|rd\\.|avenue|ave\\.?|calle|rua|av\\.|avenida|via|rue|stra(?:ss|ß)e|str\\.|улица|ул\\.|cad\\.|caddesi|sokak|sk\\.|jalan|jl\\.|block|flat|apt\\.?|postcode|zip)(?!\\p{L}).{0,30}\\d|\\d{1,5} .{0,24}(?<!\\p{L})(street|road|avenue|lane|drive|close|stra(?:ss|ß)e)(?!\\p{L})", 'iu');
/** Somebody saying they're a child. That stays off the page too. */
const YOUNG = new RegExp("\\b(?:[3-9]|1[0-7]) ?(?:years?|yrs?|y)[ .-]?(?:old|o)\\b|\\b(?:i'?m|i am|im|soy de|tengo|tenho|j'ai|ich bin|ho) (?:only |just |solo |só |apenas )?(?:[3-9]|1[0-7])(?!\\d| ?(?:years? (?!old)|times|days|hours|songs|veces|vezes|%))|(?:мне|меня) (?:[3-9]|1[0-7])(?!\\d)|(?<!\\d)(?:[3-9]|1[0-7]) ?(?:yaşında|yasinda|歳|才|살)|\\b(?:my (?:little |young )?(?:son|daughter|kid|child)) (?:is|who'?s|aged)? ?\\d", 'iu');
export const tooPersonal = (t: string) => /@/.test(t) || YOUNG.test(t.replace(/[’‘]/g, "'")) || STREET.test(t) || /\d/.test(t.replace(HARMLESS, ' '));

/** Good enough to quote with nobody checking: the asking and the place sit together, as in "please come to Nepal". */
const together = (t: string, p: string) => {
  const low = t.toLowerCase(), ask = low.search(ASKING), rx = PLACE.get(p)!.there, at = low.search(rx);
  return ask >= 0 && at >= 0 && Math.abs(at - ask) < 32;
};

/** Gemini can guess. In our alphabet the place has to be there in the fan's own words (or their flag) before we believe it. Other scripts we take on trust. */
export function saysSo(text: string, place: string): boolean {
  const at = PLACE.get(place);
  if (!at) return false;
  if (!LATIN(text) || placesIn(text).includes(place) || (at.emoji && Array.from(text.match(FLAGS) ?? [], String).includes(at.emoji))) return true;
  const plain = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const t = plain(text);
  return at.names.some(n => t.includes(plain(n))) || at.there.test(text.toLowerCase());
}
const sameWords = (a: string, b: string) => a.toLowerCase().replace(/\W+/g, '') === b.toLowerCase().replace(/\W+/g, '');

/** A board from every comment read. With Gemini's reading of them it decides what counts; without, the rules above do. */
export function board(notes: Note[], reads?: Map<string, Read>): Row[] {
  const rows = new Map<string, Row & { best: number; fans: Set<number>; askers: Set<number> }>(), said = new Set<string>();
  for (const c of notes) {
    const t = c.t.trim(), g = reads?.get(c.id);
    if (reads && !g) continue;
    const places = g ? (saysSo(t, g.place) ? [g.place] : []) : placesIn(t), ask = g ? g.ask : asksIn(t);
    for (const p of places) {
      const key = `${p}:${t.toLowerCase().replace(/\s+/g, '').slice(0, 60)}`;
      if (said.has(key)) continue;
      said.add(key);
      const at = PLACE.get(p)!, r = rows.get(p) ?? { p, off: at.off, la: at.la, lo: at.lo, n: 0, l: 0, asks: 0, q: '', en: '', town: '', at: '', v: null, id: '', best: -1, fans: new Set<number>(), askers: new Set<number>() };
      r.fans.add(c.who); r.l += c.l; if (ask) r.askers.add(c.who);
      const safe = ask && LATIN(t) && t.length < 150 && !NOT_QUOTED.test(t) && !tooPersonal(t) && together(t, p) && commentScore(t, c.l) >= 0;
      // Gemini's favourites first. If it had none for a place, a plain request that passes our own screen will do.
      const fit = g && g.show > 0 && ask && !tooPersonal(t) ? g.show * 10 + Math.log10(c.l + 1) : safe ? Math.log10(c.l + 1) : -1;
      if (fit > r.best) { r.q = t; r.en = g?.en && !sameWords(g.en, t) ? g.en : ''; r.town = g?.town ?? ''; r.at = c.at; r.v = c.v; r.id = c.id; r.best = fit; }
      rows.set(p, r);
    }
  }
  return Array.from(rows.values()).map(r => ({ p: r.p, off: r.off, la: r.la, lo: r.lo, n: r.fans.size, l: r.l, asks: r.askers.size, q: r.q, en: r.en, town: r.town, at: r.at, v: r.v, id: r.id })).sort((a, b) => b.asks - a.asks || b.n - a.n || b.l - a.l);
}
