/**
 * Dates out of whatever somebody pastes: an email, a few cells from a sheet, a plan typed in a hurry. The Content Planner
 * already works out which year a list means, so this only gets each line into the shape it reads, then says what each date is.
 * Nothing is guessed to fill a gap: a month with no day comes back as a line we couldn't use.
 */
import { parseTimeline } from '../planEngine';
import { MONTHS } from './analyse';
import type { CampDate } from './live';

const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYS = '(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:day)?';
const YR = `(?:,?\\s*(20\\d\\d)|,?\\s*['’](\\d\\d))?(?!\\d|:\\d)`;
/** Every way a date gets written. Numbers on their own are read day first, the way they are in the UK, unless that can't be a date. */
const WRITTEN = new RegExp([
  `\\b(20\\d\\d)-(\\d\\d)-(\\d\\d)\\b`,
  `(?<!\\d[/.])\\b(\\d{1,2})[/.](\\d{1,2})(?:[/.](20\\d\\d|\\d\\d))?(?![\\d/%]|\\.\\d)`,
  `\\b(\\d{1,2})(?:st|nd|rd|th)?(?:(\\s*(?:[-–—/]|to)\\s*)(\\d{1,2})(?:st|nd|rd|th)?)?[\\s-]+(?:of\\s+)?(${MON})\\b\\.?${YR}`,
  `\\b(${MON})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*[-–—]\\s*\\d{1,2}(?:st|nd|rd|th)?)?\\b${YR}`,
].join('|'), 'gi');
type Found = { at: number; end: number; d: number; m: number; y?: number };
const monthOf = (s: string) => MONTHS.findIndex(x => x.toLowerCase().startsWith(s.slice(0, 3).toLowerCase()));
function datesIn(line: string): Found[] {
  return (Array.from(line.matchAll(WRITTEN)) as unknown as (RegExpMatchArray & { index: number })[]).flatMap((m): Found[] => {
    const at = m.index, end = at + m[0].length, yr = (a?: string, b?: string) => (a ? (a.length === 2 ? 2000 + Number(a) : Number(a)) : b ? 2000 + Number(b) : undefined);
    let d: number, mo: number, y: number | undefined;
    if (m[1]) [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    // “3/4 of the budget” and “24/7” aren't dates. Short ones with no year have to stand at one end of the line, or of a part of it.
    else if (m[4]) { if (!m[6] && (m[0] === '24/7' || !(m[4].length === 2 && m[5].length === 2) && (/^\s*of\b/.test(line.slice(end)) || line.slice(0, at).replace(/^[\s\-•*]+/, '') && !/\b(?:on|out|from|by|released?)\s*$/i.test(line.slice(0, at)) && !/^\s*(?:$|[.,;:!)]|(?:and|then)\b)/i.test(line.slice(end))))) return []; [d, mo, y] = [Number(m[4]), Number(m[5]) - 1, yr(m[6])]; if (mo > 11 && d <= 12) [d, mo] = [mo + 1, d - 1]; }
    else if (m[7]) {
      [d, mo, y] = [Number(m[7]), monthOf(m[10]), yr(m[11], m[12])];
      // “12-14 March” is a festival. “Single 1 - 15 Jan” is a list, and the 15th.
      if (m[9] && (/^\s+\S+\s+$/.test(m[8]) && Number(m[7]) < 10 || /\b(?:singles?|track|song|album|ep|lp|phase|week|part|vol(?:ume)?|no|number)\.?\s*#?$/i.test(line.slice(0, at)))) return [{ at: at + m[0].indexOf(m[9], m[7].length + m[8].length), end, d: Number(m[9]), m: mo, y }];
    }
    else [mo, d, y] = [monthOf(m[13]), Number(m[14]), yr(m[15], m[16])];
    return d >= 1 && d <= 31 && mo >= 0 && mo <= 11 ? [{ at, end, d, m: mo, y }] : [];
  });
}

const trim = (s: string) => s.replace(new RegExp(`\\b${DAYS}\\b\\.?`, 'gi'), ' ').replace(/^\s*(?:w\/c|week commencing)\b/i, ' ').replace(/\b\d{1,2}(?::\d\d)?\s?(?:am|pm)\b(?:\s*(?:gmt|bst|uk))?/gi, ' ').replace(/[\t|]+/g, ' - ').replace(/\s+/g, ' ').replace(/^(?:[\s\-–—:,;.•*·>)]|\(\s*\)|\[\s*\])+|[\s\-–—:,;•*·(]+$/g, '').replace(/(?:\s*-\s*){2,}/g, ' - ').trim();
/** What comes before a date often leans on it: “out on”, “week commencing”. What comes after is theirs, and “Hold On” is a song. */
const before = (s: string) => trim(trim(s).replace(/^\d{1,2}[.)](?=\s|$)/, ' ').replace(/\s*\b(?:w\/c|week commencing|is (?:out|released)|on|at|from|by)$/i, ''));
type Row = { found: Found; words: string };
/** One row for each date, with the words that go with it, whichever side of it they were on. */
function rowsOf(text: string): { rows: Row[]; left: string[]; loose: string[] } {
  const rows: Row[] = [], left: string[] = [], loose: string[] = [];
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 200).flatMap(l => {
    if (datesIn(l).length < 2) return [l];
    // “First single 15 January, album 5 March” is two lines written as one.
    const bits = l.split(/\s*(?:;|,(?!\s*(?:20\d\d|['’]\d\d))|\.\s|\band\b|\bthen\b)\s*/i).filter(Boolean), out: string[] = [];
    for (const b of bits) { const last = out[out.length - 1]; if (last !== undefined && (!datesIn(b).length || !datesIn(last).length)) out[out.length - 1] = `${last} - ${b}`; else out.push(b); }
    return out;
  });
  // Cells pasted out of a table land one to a line: the date, then what it is, or the other way round.
  const bare = lines.map(l => { const f = datesIn(l); return f.length === 1 && !trim(l.slice(0, f[0].at) + ' ' + l.slice(f[0].end)); }), first = bare.findIndex(Boolean), after = first <= 0 || bare[first - 1] || !!datesIn(lines[first - 1]).length, used = new Set<number>();
  lines.forEach((l, i) => {
    const f = datesIn(l)[0]; if (!f) return;
    let words = [before(l.slice(0, f.at)), trim(l.slice(f.end))].filter(Boolean).join(' - ');
    if (!words) { const j = after ? i + 1 : i - 1; if (lines[j] && !datesIn(lines[j]).length && !used.has(j)) { words = trim(lines[j]); used.add(j); } }
    rows.push({ found: f, words });
  });
  lines.forEach((l, i) => { if (datesIn(l).length || used.has(i)) return; if (new RegExp(`\\b${MON}\\b\\.?\\s*(?:20\\d\\d)?\\b|\\bTB[CDA]\\b`, 'i').test(l) && !/\bmay (?:be|not|have|need|want|also)\b/i.test(l)) left.push(l.slice(0, 80)); else loose.push(l); });
  return { rows, left, loose };
}

const ALBUM = /\b(album|l\.?p|e\.?p|mixtape|record)\b/i, SINGLE = /\b(singles?|lead track|focus track|track \d)\b/i;
/** Things that happen around a record without being the day it lands. */
const AROUND = /\b(announc\w*|pre-?(?:order|save|add)s?|artwork|cover reveal|track ?list\w*|listening|playback|tour|tickets?|shows?|gigs?|festival|trailer|teasers?|tease|press|interview|radio|premiere|videos?|visuali[sz]er|lyric|shorts?|vinyl|merch|deluxe|photo ?shoot|shoot|deadline|deliver\w*|masters?|launch party|party|signing|in-?stores?|assets?|meeting|call)\b/i;
// Built from strings because the site compiles to an older JavaScript that won't take these written out.
const EDGES = new RegExp('^[^\\p{L}\\p{N}]+|[^\\p{L}\\p{N}!?.)]+$', 'gu'), LETTER = new RegExp('[\\p{L}\\p{N}]', 'u');
const WHICH = '(?:(?:the|our|my|a|an|new|debut|first|second|third|fourth|fifth|lead|main|title|focus|next|final|last)\\s+)*', KIND = '(?:album|l\\.?p|e\\.?p|mixtape|record|singles?|track)\\b', NTH = '(?:\\s*(?:#|no\\.?|number)?\\s*(?:\\d{1,2}|one|two|three|four|five)\\b)?', HAPPENS = '(?:\\s+(?:releases?|released|release day|is|out|now|day|date|drops?|lands?|arrives?)\\b)*';
/** “second single Lantern” and “Night Bus album release”, down to the name. Only ever off the ends, so a song can have any of these words in it. */
const own = (s: string) => s.replace(/^.*\bcalled\s+/i, '').replace(new RegExp(`^\\s*${WHICH}${KIND}${NTH}${HAPPENS}`, 'i'), ' ').replace(new RegExp(`(?:^|\\s)${WHICH}${KIND}${NTH}${HAPPENS}\\W*$`, 'i'), ' ').replace(/\s+(?:lands?|arrives?|drops?|released?|is out|out now)\s*$/i, '').replace(EDGES, '').trim();
function nameIn(words: string): string {
  const q = words.match(/“([^”]{1,60})”|"([^"]{1,60})"|(?:^|[\s(])[‘']([^’']{2,60}(?:['’]\w[^’']*)*)[’'](?=$|[\s),.:;!-])/); if (q) return (q[1] ?? q[2] ?? q[3]).trim();
  // “Signal (first single)”, “Single 2: Lantern”, “Night Bus album out”: whichever side isn't saying what it is.
  const parts = words.split(/\s*(?:[:()\[\]]|\s[-–—]\s)\s*/).filter(Boolean), plain = parts.find(p => !ALBUM.test(p) && !SINGLE.test(p) && LETTER.test(p));
  return plain && parts.length > 1 ? own(plain) : parts.map(own).find(Boolean) ?? '';
}

export type Plan = { name: string; dates: CampDate[]; /** Lines about a date with no day in them, word for word. */ left: string[]; /** How many were more than campaign mode keeps. */ over: number };
/** At most this many, the same as `cleanCamp` saves. */
const MOST = 10;
export function readPlan(text: string, now: number): Plan {
  const { rows, left, loose } = rowsOf(text.slice(0, 12_000)), line = (r: Row, i: number) => `${r.found.d} ${MONTHS[r.found.m]}${r.found.y ? ` ${r.found.y}` : ''} - row${i}`;
  // Read as one schedule, in the order it was written, so a list that runs past New Year lands in the right one.
  const days = new Map(parseTimeline(rows.map(line).join('\n'), new Date(now)).map(e => [e.title, e.dateISO]));
  const all = rows.flatMap((r, i) => { const date = days.get(`row${i}`); return date ? [{ date, words: r.words }] : []; }).sort((p, q) => p.date.localeCompare(q.date));
  // “Single + video” is the single. “Single 1 lyric video” is the video.
  const around = (w: string) => AROUND.test(w.replace(/“[^”]*”|"[^"]*"/g, '').replace(/(?:\+|&|\band\b|\bwith\b)\s*(?:the\s+)?(?:official\s+|music\s+)?video\b/gi, ''));
  const records = all.filter(r => ALBUM.test(r.words) && !SINGLE.test(r.words) && !around(r.words)), album = records.find(r => !/\be\.?p\b/i.test(r.words)) ?? records[0];
  const singles = all.filter(r => r !== album && SINGLE.test(r.words) && !around(r.words)), lead = singles.find(r => /\b(first|lead)\b|\bsingle\s*(?:1|one)\b/i.test(r.words)) ?? singles[0];
  const dates = all.map((r): CampDate => {
    const kind = r === album ? 'album' as const : r === lead ? 'first' as const : singles.includes(r) ? 'single' as const : 'other' as const, name = (kind === 'other' ? r.words : nameIn(r.words)).slice(0, 60).trim();
    return { kind, date: r.date, ...(name ? { name } : {}) };
  }).filter((d, i, l) => l.findIndex(q => q.date === d.date && q.kind === d.kind && q.name === d.name) === i);
  // The record and its singles are what it's counted around. What's left of the room goes to the rest, soonest first.
  const main = dates.filter(d => d.kind !== 'other'), rest = dates.filter(d => d.kind === 'other'), kept = [...main, ...rest].slice(0, MOST).sort((p, q) => p.date.localeCompare(q.date));
  const title = loose.map(l => l.match(/^(?:album|ep|campaign|project|title)\s*(?:name|title)?\s*[:\-–—]\s*(.{2,60})$/i)?.[1]).find(Boolean);
  return { name: dates.find(d => d.kind === 'album')?.name ?? title?.trim() ?? '', dates: kept, left: left.slice(0, 4), over: dates.length - kept.length };
}
