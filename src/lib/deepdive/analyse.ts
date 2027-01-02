/**
 * Reads one channel the way we read it by hand: what is it, which campaigns did it run,
 * how did each one play out, what found an audience, and what is out of date.
 *
 * Pure: no network and no clock of its own, so every finding can be tested.
 * Nothing here writes advice. It only says what is there, and how sure we are.
 */
import { formatOf, isLive, nameKey, songName, type SurfVideo } from '../surf';
import type { Answers, ChannelRead, Clip, Era, Format, Remark, Song, StageCheck, Upload, Verdict } from './types';

export const DAY = 86_400_000;
export const t = (iso: string) => Date.parse(iso);
export const daysBetween = (a: string | number, b: string | number) =>
  Math.round(((typeof b === 'number' ? b : t(b)) - (typeof a === 'number' ? a : t(a))) / DAY);
export const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const plural = (n: number, one: string, many = `${one}s`) => `${words(n)} ${n === 1 ? one : many}`;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const words = (n: number) => NUMBERS[n] ?? n.toLocaleString('en-GB');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function short(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}
/** Records come out at midnight in London, which is still the day before in UTC for half the year. */
const LONDON = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dateKey = (iso: string | number) => LONDON.format(new Date(iso));
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = (iso: string | number, year = false) => {
  const [y, m, d] = dateKey(iso).split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}${year ? ` ${y}` : ''}`;
};
export const month = (iso: string | number) => { const [y, m] = dateKey(iso).split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

/* ── What each upload is ─────────────────────────────────────────── */

export const FORMAT_NAME: Record<Format, [string, string]> = {
  omv: ['music video', 'music videos'], lyric: ['lyric video', 'lyric videos'], visualiser: ['visualiser', 'visualisers'],
  audio: ['audio upload', 'audio uploads'], live: ['live video', 'live videos'], acoustic: ['acoustic video', 'acoustic videos'],
  bts: ['behind-the-scenes film', 'behind-the-scenes films'], interview: ['interview', 'interviews'], documentary: ['film', 'films'],
  cover: ['cover', 'covers'], remix: ['remix', 'remixes'], trailer: ['trailer', 'trailers'], short: ['Short', 'Shorts'], other: ['video', 'videos'],
};
const MUSIC: Format[] = ['omv', 'lyric', 'visualiser', 'audio', 'live', 'acoustic', 'cover', 'remix'];
const RELEASE: Format[] = ['omv', 'lyric', 'visualiser', 'audio'];
const TV = /tonight show|jimmy (kimmel|fallon)|graham norton|jools|late (night|late|show)|colbert|letterman|seth meyers|\bsnl\b|tiny desk|live lounge|\bkexp\b|colou?rs? (show|studio)|songline|\bsession/i;

const asSurf = (u: Upload): SurfVideo => ({
  id: u.id, title: u.title, song: '', at: u.at, views: u.views, likes: u.likes, comments: u.comments, dur: u.dur,
  kind: u.short ? 'short' : 'video', embed: true, hasLinks: false,
});

/** Twenty minutes or more, and named after where it was played. */
const SET = /\b(?:full|dj|live|closing|opening|sunrise|sunset) set\b|\bb2b\b|\bboiler room\b|\bdj mix\b|\bessential mix\b|\bhör\b|\bcercle\b|\blot radio\b|(?:^|\s)@\s*\S|\b(?:main|yuma|sahara|mojave) stage\b/i;
export const isSet = (u: { title: string; dur: number }) => u.dur >= 1200 && SET.test(u.title);
/** "KETTAMA @ SILO Dublin | Full Set | May 2025" is SILO Dublin. */
const setName = (title: string, artist: string) => { const parts = title.split(/\s*\|\s*/).filter(p => p && !/^(?:full|dj|live) set$|^\w+ (?:19|20)\d\d$/i.test(p)), s = (parts[0] ?? title).replace(new RegExp(`^${artist.replace(/[^\w ]/g, '.')}\\s*(?:@|[-–—|:]|live (?:at|from))\\s*`, 'i'), '').replace(/^@\s*/, '').replace(/\s+[-–—]\s+/g, ', ').trim(); return s.length >= 3 ? s : title; };

function rawFormat(u: Upload, artist: string): Format {
  if (u.short) return 'short';
  if (/\b(teaser|trailer|preview|coming soon)\b/i.test(u.title)) return 'trailer';
  if (/\bremix\b/i.test(u.title) && !/official (music )?video/i.test(u.title)) return 'remix';
  if (/\b(the )?making (of|the)\b|\bmaking \w+.*episode|behind the (scenes|song|track|lyrics|music|album|video)\b|track by track|: a discussion\b|vevo lift|footnotes/i.test(u.title)) return 'bts';
  if (/\bkaraoke\b|\bfan[- ]created\b/i.test(u.title)) return 'other';
  // Without the vocal it's another version, whatever the title looks like.
  if (/\(\s*instrumental\b/i.test(u.title) && !/official (music )?video/i.test(u.title)) return 'audio';
  if (TV.test(u.title) || /\(\s*live (from|at|in|for)\b/i.test(u.title)) return 'live';
  // A full set is a show, whatever it's called. "DJ'ing Coachella" is the day around it.
  if (/\bdj['’]?ing\b|\bday in the life\b/i.test(u.title)) return 'bts';
  if (isSet(u)) return 'live';
  const f = formatOf(asSurf(u), artist);
  const known: Partial<Record<string, Format>> = {
    omv: 'omv', lyric: 'lyric', visualiser: 'visualiser', live: 'live', tour: 'live', acoustic: 'acoustic', bts: 'bts', vlog: 'bts',
    documentary: 'documentary', interview: 'interview', reaction: 'interview', audio: 'audio', cover: 'cover', dance: 'other',
  };
  return (f && known[f]) || 'other';
}

/** "Only feat. Lydia Kitto" and "Only (Live at Glastonbury)" are both the song Only. */
export function bareSong(title: string, artist: string): string {
  // "Kins of Leon - Forever Endeavor" is a typo in the band's name, not a song called Kins of Leon.
  const lead = title.split(/ [-–—] /)[0], me = nameKey(artist), key = nameKey(lead);
  const fixed = lead !== title && me.length > 5 && key !== me && Math.abs(key.length - me.length) <= 2 && alike(key, me) >= 0.85 ? artist + title.slice(lead.length) : title;
  // "Gacked On Anger - Amyl and The Sniffers Official": the name can come last.
  const tail = fixed.split(/ [-–—|] /), last = tail.length === 2 && nameKey(tail[1]).startsWith(me) && me.length > 3 && nameKey(tail[0]) !== me ? tail[0] : fixed;
  return songName(last, artist)
    .replace(/\s*[([](?:[^)\]]*\b(live|version|remix|session|acoustic|demo|edit|from|remaster\w*|official|video|feat|ft|with|prod|show|songline|sessions?|music|choreo\w*|dance practice|performance|mix|ver\.?|sped up|slowed|instrumental|explicit|clean|extended)\b[^)\]]*)[)\]]/gi, '')
    .replace(/\s*[([]\s*[)\]]/g, '')
    .replace(/\s*[([]?[♫♪]+[)\]]?/g, '').replace(/[\u200b-\u200f\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+(feat|ft|featuring)\b\.?.*$/i, '')
    .replace(/\s+[-–|]\s+(live|acoustic|remix|theme|official|from)\b.*$/i, '')
    .replace(/\s+(official|lyrics?|visuali[sz]er|audio)(\s+(video|audio))?\s*$/i, '')
    // "James Blake, Endel - Wind Down" without him is Endel's, not a comma's.
    .replace(/^[\s,;&+]+/, '').trim();
}

// Built from strings because the project compiles to a target that rejects the literal `u` flag.
const NOT_WORD = new RegExp('[^\\p{L}\\p{N}]+', 'gu');
const LETTER = new RegExp('\\p{L}', 'gu');
/** One fire emoji makes the point. */
const ENCORE = new RegExp('([\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}])(?:\\s*\\1)+', 'gu');
const EMOJI = new RegExp('[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{FE0F}\\u{200D}]', 'gu');
/** Words written in an alphabet other than this one. */
const OTHER_LETTERS = new RegExp('(?:(?!\\p{Script=Latin})\\p{L})[\\p{L}\\p{M}]*', 'gu');
const wordsIn = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(NOT_WORD, ' ').trim();

/** "WolfAliceVEVO" is Wolf Alice. The video titles know how the artist writes their own name. */
export function properName(name: string, uploads: { title: string }[]): string {
  // "Elyanna اليانا" is one name in two alphabets. The titles say which one they go by.
  const plain = name.replace(OTHER_LETTERS, ' ').replace(/\s+/g, ' ').trim();
  if (plain && plain !== name && nameKey(plain)) {
    const led = uploads.filter(u => ` ${wordsIn(u.title)} `.startsWith(` ${wordsIn(plain)} `)).length;
    if (led >= 3) name = plain;
  }
  const seen = new Map<string, number>();
  for (const u of uploads) {
    const lead = u.title.split(/\s+[-–—|]\s+|:\s/)[0]?.trim();
    if (lead && nameKey(lead) === nameKey(name)) seen.set(lead, (seen.get(lead) ?? 0) + 1);
  }
  const [best, n] = Array.from(seen.entries()).sort((x, y) => y[1] - x[1])[0] ?? [name, 0];
  // "Kings Of Leon" on the videos is only a capital letter. The channel's own spelling is the one to print.
  if (/\s/.test(name) && best.toLowerCase() === name.toLowerCase() && name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  // "Fontaines DC" writes it "Fontaines D.C." on nearly everything. Shouting doesn't count as spelling.
  return !/\s/.test(name) || (n >= 10 && n > (seen.get(name) ?? 0) * 2 && best !== best.toUpperCase()) ? best : name;
}

export function sortClips(read: ChannelRead): { clips: Clip[]; songs: Map<string, Song> } {
  const artist = read.channel.name;
  // The Lottery Winners also post as "Lottery Winners" and "Lottery Winners ft. Boy George". Neither of those is a song.
  const bareName = artist.replace(/^the\s+/i, ''), lead = new RegExp(`^(?:the\\s+)?${bareName.replace(/[^\w ]/g, '.')}(?:\\s+(?:ft|feat|featuring|with|&|x)\\b\\.?[^-–—]*)?(?=\\s+[-–—:|]\\s)`, 'i');
  read = { ...read, uploads: read.uploads.map(u => (lead.test(u.title) ? { ...u, title: u.title.replace(lead, artist) } : u)) };
  const long = read.uploads.filter(u => !u.short);
  const byDay = new Map<string, Upload[]>();
  for (const u of long) byDay.set(dateKey(u.at), [...(byDay.get(dateKey(u.at)) ?? []), u]);

  const fmt = new Map(read.uploads.map(u => [u.id, rawFormat(u, artist)]));
  // A bare "Artist - Song" is the main video, unless a batch of them went up together, which is how album audio arrives.
  const typical = median(long.filter(u => fmt.get(u.id) === 'audio').map(u => u.views));
  for (const u of long) {
    const lead = nameKey(u.title.split(/\s[-–—|]\s|:\s/)[0] ?? '');
    if (fmt.get(u.id) !== 'other' || u.dur < 80 || u.dur > 720 || !/\s[-–—|:]\s/.test(u.title) || !(lead.includes(nameKey(artist)) || alike(lead, nameKey(artist)) > 0.8)) continue;
    // "Messages of Hope: Lagos" is about a video, and says so.
    if (/\b(?:from the making of|behind the scenes|making of the)\b/i.test(u.desc.slice(0, 160))) { fmt.set(u.id, 'bts'); continue; }
    // "The Art of Loving Live (uk/eu) !" and "Dive On Tour" are films from the road, not music videos.
    if (/\b(?:on tour|tour (?:diary|film|recap|vlog)|vlog|diary)\b|\blive\s*(?:[([!|]|$)/i.test(u.title)) { fmt.set(u.id, 'bts'); continue; }
    const batch = (byDay.get(dateKey(u.at)) ?? []).filter(x => x.dur >= 80 && x.dur <= 720).length;
    fmt.set(u.id, batch >= 3 && u.views < typical * 6 + 200_000 ? 'audio' : 'omv');
  }

  // A month on, something with a fiftieth of the usual views wasn't the music video, whatever the title looks like.
  const videos = long.filter(u => fmt.get(u.id) === 'omv'), usual = median(videos.map(u => u.views));
  if (videos.length >= 8) for (const u of videos) if (u.views < usual / 50 && t(read.at) - t(u.at) > 30 * DAY && !/official|\bvideo\b/i.test(u.title)) fmt.set(u.id, 'other');

  const songs = new Map<string, Song>();
  const clips = new Map<string, Clip>();
  for (const u of long) {
    const f = fmt.get(u.id)!;
    const name = MUSIC.includes(f) || f === 'bts' ? bareSong(u.title, artist) : '';
    const key = nameKey(name);
    const isSong = !!key && name.length <= 48 && (MUSIC.includes(f) ? u.dur <= 900 : false);
    const clip: Clip = { ...u, fmt: f, song: isSong ? key : null, label: f === 'live' && isSet(u) ? setName(u.title, artist) : name || u.title };
    clips.set(u.id, clip);
    if (!isSong) continue;
    const s = songs.get(key) ?? { key, name, versions: [], shorts: [] };
    s.versions.push(clip);
    // The most-watched release version is the one people know by name.
    if (RELEASE.includes(f) && s.versions.every(v => v === clip || !RELEASE.includes(v.fmt) || v.views <= clip.views)) s.name = name;
    songs.set(key, s);
  }

  // "Rehearsal Tapes (Someday)" is Someday, filmed for a series. The name in front isn't a song.
  const fronts = new Map<string, { song: Song; real: Song | null }[]>();
  for (const s of Array.from(songs.values())) {
    const m = s.name.match(/^(.{4,30}?)\s*[([]([^)\]]{2,60})[)\]]$/);
    if (m) fronts.set(nameKey(m[1]), [...(fronts.get(nameKey(m[1])) ?? []), { song: s, real: songs.get(nameKey(m[2])) ?? null }]);
  }
  for (const xs of Array.from(fronts.values())) {
    if (new Set(xs.filter(x => x.real && x.real !== x.song).map(x => x.real)).size < 2) continue;
    for (const { song, real } of xs) {
      for (const v of song.versions) { if (v.fmt !== 'live') v.fmt = 'live'; v.song = real?.key ?? null; if (real) { v.label = real.name; real.versions.push(v); } }
      songs.delete(song.key);
    }
  }

  // A film about a song belongs with it when the song is already known.
  const names = Array.from(songs.values()).map(s => ({ s, w: wordsIn(s.name) })).filter(x => x.w).sort((a, b) => b.w.length - a.w.length);
  const find = (title: string) => {
    const hay = wordsIn(title);
    const hit = names.find(({ w }) => {
      // Short, everyday words ("Only", "Free") only count at the front of a title.
      const loose = w.includes(' ') || w.length >= 7;
      return loose ? ` ${hay} `.includes(` ${w} `) : hay === w || hay.startsWith(`${w} `) || new RegExp(`^track \\d+ ${w}\\b`).test(hay);
    });
    return hit?.s ?? null;
  };
  for (const u of read.uploads) {
    if (u.short) {
      const s = find(u.title);
      const label = s?.name ?? tidyShort(u.title);
      const clip: Clip = { ...u, fmt: 'short', song: s?.key ?? null, label };
      clips.set(u.id, clip);
      s?.shorts.push(clip);
    } else if (!clips.get(u.id)!.song) {
      const s = find(u.title.replace(artist, ''));
      if (s) { clips.get(u.id)!.song = s.key; if (clips.get(u.id)!.fmt === 'bts') s.versions.push(clips.get(u.id)!); }
    }
  }
  return { clips: Array.from(clips.values()).sort((a, b) => t(a.at) - t(b.at)), songs };
}

/** A Short's title is often a sentence. Keep the part that names it. */
export function tidyShort(title: string): string {
  const clean = title.replace(/(\s*#\S+)+/g, '').replace(EMOJI, '').replace(/\s+/g, ' ').trim();
  const cut = (stops: RegExp) => clean.split(stops)[0].trim();
  // "Welcoming to the stage, Jack White" needs its second half. A longer one is cut at the comma.
  const whole = cut(/(?<=[^\s.]{2})[.!?|](?=\s|$)|\s[-–—]\s/), first = whole.length <= 44 ? whole : cut(/(?<=[^\s.]{2})[.,!?|](?=\s|$)|\s[-–—]\s/);
  // "Now, we can start." is a sentence, not a title and a tail.
  const out = (first.length >= 5 ? first : clean).replace(/[.!,\s]+$/, '').replace(/\s*[([]\s*[)\]]/g, '');
  return out.length > 44 ? `${out.slice(0, 42).replace(/\s+\S*$/, '')}…` : out || 'Short';
}

/* ── When to start ─────────────────────────────────────────────── */

/** The next working Monday, skipping the Christmas break. */
export function planStart(now: number): number {
  const d = new Date(now);
  let s = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (((8 - d.getUTCDay()) % 7) || 7), 12);
  const m = new Date(s);
  if ((m.getUTCMonth() === 11 && m.getUTCDate() >= 21) || (m.getUTCMonth() === 0 && m.getUTCDate() <= 3)) {
    const y = m.getUTCMonth() === 11 ? m.getUTCFullYear() + 1 : m.getUTCFullYear();
    const first = new Date(Date.UTC(y, 0, 4, 12));
    s = first.getTime() + (((8 - first.getUTCDay()) % 7)) * DAY;
  }
  return s;
}

/* ── Campaigns ───────────────────────────────────────────────────── */

// Closing marks have to match, or "All the King’s Men" stops at the apostrophe.
const QUOTED = '(?:“([^”\\n]{2,44})”|"([^"\\n]{2,44})"|[‘\']((?:[^‘’\'\\n]|[’\'](?=\\w)){2,44})[’\'])';
const KINDS = '(album|e\\.?p\\.?|mixtape|record|lp)\\b';
const first = (...xs: (string | undefined)[]) => xs.find(Boolean) ?? '';
const cleanName = (raw: string) => raw.replace(/\s+/g, ' ').replace(/,\s*(?:the|my|our|his|her|their)\s+(?:[\w-]+\s+){0,2}(?:album|ep|record)\s*$/i, '').replace(/^[\s:,*–—-]+|[\s:,.!*–—-]+$/g, '').trim();
const notAName = (name: string) => nameKey(name).length < 2 || name.length > 44 || /https?:|www\.|subscribe|follow|official|video|audio|spotify|youtube|vinyl|merch|tickets?|\bhere$|\btour\b|\bsingle\b|^(the )?(new|debut|brand)\b|^(an?|my|our|the) (album|ep|record|mixtape)\b/i.test(name);

/** The record's name, from how its own descriptions talk about it. */
export type RecordName = { name: string; key: string; share: number; kind: 'album' | 'EP' | null };
export function nameRecord(clips: Clip[], songs: Map<string, Song>, not?: string): RecordName[] {
  const votes = new Map<string, { n: number; name: string; ep: number; album: number }>();
  const add = (raw: string, weight: number, kind?: string) => {
    const name = cleanName(raw), key = nameKey(name);
    if (notAName(name) || (not && alike(key, not) >= 0.7)) return;
    // "Listen to 'Song'" names a song far more often than a record.
    if (weight < 3 && songs.has(key)) return;
    const v = votes.get(key) ?? { n: 0, name, ep: 0, album: 0 };
    v.n += weight;
    if (kind && /^e\.?p/i.test(kind)) v.ep++; else if (kind) v.album++;
    votes.set(key, v);
  };
  for (const c of clips) {
    const d = c.desc.slice(0, 1200), seen = new Set<string>();
    const each = (re: RegExp, read: (m: RegExpMatchArray) => [string, string?], weight: number) => {
      for (const m of Array.from(d.matchAll(re))) {
        const [name, kind] = read(m), k = nameKey(cleanName(name));
        if (k && !seen.has(k)) { seen.add(k); add(name, weight, kind); }
      }
    };
    each(new RegExp(`\\b${KINDS}[,:]?\\s*${QUOTED}`, 'gi'), m => [first(m[2], m[3], m[4]), m[1]], 4);
    each(new RegExp(`${QUOTED},?\\s+(?:is\\s+)?(?:the\\s+|their\\s+|her\\s+|his\\s+)?(?:(?!from\\b|off\\b|on\\b|of\\b)\\w+\\s+){0,3}${KINDS}`, 'gi'), m => [first(m[1], m[2], m[3]), m[4]], 3);
    each(/^([^\n.:]{2,44})\.\s+An? (album|EP|mixtape) by\b/gim, m => [m[1], m[2]], 4);
    // "hopefully !" on one line, "an album by me" on the next.
    each(/^([^\n]{2,44})\n\s*An? (album|EP|mixtape) by\b/gim, m => [m[1], m[2]], 4);
    // "from the new album, TANGK, out now", "new album Dopamine Chamber, out now"
    each(/\b(?:new|debut|latest|second|third|fourth|fifth)\s+(?:studio\s+)?([Aa]lbum|EP|[Mm]ixtape|LP|[Rr]ecord)[,:]?\s+([A-Z][^\n"“”‘,.:!–—]{1,40}?)\s*(?=[,.:!–—]|\s(?:is\s+)?out\b|$)/gm, m => [m[2], m[1]], 4);
    // "O My Beloved Out Now", "CHVRCHES IV: Screen Violence Out Now", "Blue Weekend - Out Now"
    each(/^(?:[^\n:]{2,24}:\s*)?([^\n:'"“”‘]{2,40}?)\s*[-–—]?\s+(?:is\s+)?out\s+(?:now|everywhere|(?:on\s+)?(?:\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/gim, m => [m[1]], 3);
    // "'Archangel' out now" under every song on it. Under its own video that's only the single, so it takes the other songs to say it.
    each(new RegExp(`^${QUOTED}\\s*[-–—]?\\s*(?:is\\s+)?out\\s+(?:now|everywhere|today)\\b`, 'gim'), m => { const s = first(m[1], m[2], m[3]); return [c.song === nameKey(s) ? '' : s]; }, 3);
    each(new RegExp(`(?:listen to|stream|order|pre-?order|buy|get|from)\\s+${QUOTED}`, 'gi'), m => [first(m[1], m[2], m[3])], 2);
    each(/\blisten to\s+([A-Z][^\n:'"“”‘]{1,40}?)(?:\s+here)?\s*(?::|[-–—]\s*http)/g, m => [m[1]], 2);
  }
  return Array.from(votes.entries()).filter(([, v]) => v.n >= Math.min(6, Math.max(3, clips.length))).sort((a, b) => b[1].n - a[1].n)
    .map(([key, v]) => ({ name: v.name, key, share: v.n / Math.max(1, clips.length), kind: v.ep > v.album ? 'EP' : v.album ? 'album' : null }));
}

/** How alike two names are, from 0 to 1. Used to catch the same record spelt two ways. */
export function alike(a: string, b: string): number {
  if (!a || !b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
/** "Jan 22 2027", "22nd January", "January 22": without a year it means the next one after the video went up. */
export function readDate(text: string, after: number): number | null {
  const m = text.match(new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?(?:\\s+(20\\d\\d))?\\b`, 'i')), n = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON})\\.?,?(?:\\s+(20\\d\\d))?\\b`, 'i'));
  const [mon, d, y] = m ? [m[1], +m[2], m[3]] : n ? [n[2], +n[1], n[3]] : [];
  if (!mon || !d || d > 31) return null;
  const mi = MONTHS.findIndex(x => x.toLowerCase().startsWith(mon.slice(0, 3).toLowerCase()));
  if (y) return Date.UTC(+y, mi, d, 12);
  const yr = new Date(after).getUTCFullYear(), first = Date.UTC(yr, mi, d, 12);
  return first >= after - 2 * DAY ? first : Date.UTC(yr + 1, mi, d, 12);
}

export type Coming = { name: string; key: string; kind: string; date: string | null; other: { name: string; clips: Clip[] } | null };
/** A record the channel is already announcing, and any second spelling of it. */
export function findComing(clips: Clip[], now: number): Coming | null {
  const said: { name: string; key: string; kind: string; date: number | null; clip: Clip }[] = [];
  const re = new RegExp(`\\b(?:new|upcoming|forthcoming|debut|next)\\s+${KINDS}[,:]?\\s*(?:${QUOTED}|([A-Z][^\\n"“”‘–—]{2,40}?)(?=\\s*(?:[-–—,.:*]|\\bout\\b|\\bcoming\\b|\\barriv|$)))([^\\n]{0,60})`, 'gim');
  for (const c of clips) {
    for (const m of Array.from(c.desc.slice(0, 1200).matchAll(re))) {
      const name = cleanName(first(m[2], m[3], m[4], m[5])), rest = m[6] ?? '', date = readDate(rest, t(c.at));
      const recent = now - t(c.at) < 150 * DAY;
      if (notAName(name) || !(date ? date > now : recent && /pre-?order|pre-?save|coming|out soon/i.test(m[0]))) continue;
      said.push({ name, key: nameKey(name), kind: /^e/i.test(m[1]) ? 'EP' : m[1].toLowerCase(), date, clip: c });
    }
  }
  if (!said.length) return null;
  // The newest upload has it the way the team would write it today.
  const lead = [...said].sort((a, b) => t(b.clip.at) - t(a.clip.at))[0];
  const same = said.filter(s => s.key === lead.key || alike(s.key, lead.key) >= 0.7), odd = same.filter(s => s.key !== lead.key);
  const date = same.map(s => s.date).find(Boolean) ?? null;
  return { name: tidyCaps(lead.name), key: lead.key, kind: lead.kind, date: date ? new Date(date).toISOString().slice(0, 10) : null, other: odd.length ? { name: odd[0].name, clips: Array.from(new Set(odd.map(o => o.clip))) } : null };
}
/** A name shouted in a caption reads better in title case. Short ones and initials stay as written. */
const tidyCaps = (s: string) => (s.length > 6 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/\s(The|Of|And|A|In|On|To)\b/g, x => x.toLowerCase()) : s);

/**
 * Old descriptions get rewritten to promote whatever came next, so a new album's name turns up all over the catalogue.
 * A name belongs to the last record that was mostly described with it. Earlier ones fall back to their next best name.
 */
function settleNames(eras: (Era & { names: RecordName[] })[]): Era[] {
  const taken = new Set<string>();
  const records = new Set(eras.filter(e => e.drop).flatMap(e => e.names.map(n => n.key)));
  const strongest = new Map<string, number>();
  for (const e of eras) for (const n of e.names) strongest.set(n.key, Math.max(strongest.get(n.key) ?? 0, n.share));
  const out: Era[] = [];
  for (const { names, ...e } of [...eras].reverse()) {
    // B-sides and extras described with the last album's name are that album, still going.
    if (!e.drop && names.some(n => records.has(n.key))) continue;
    const pick = names.find(n => !taken.has(n.key) && n.share >= (strongest.get(n.key) ?? 0) * 0.6);
    if (pick) taken.add(pick.key);
    out.push(pick ? { ...e, named: true, name: pick.name, kind: e.drop && pick.kind ? pick.kind : e.kind } : e);
  }
  return out.reverse();
}

/**
 * A campaign is built around the day a record landed: three or more songs going up together.
 * It starts at the first single leading into it, and runs to 90 days after.
 */
export function findEras(clips: Clip[], songs: Map<string, Song>, now: number, coming: Coming | null = null): Era[] {
  // A lyric video for a song that's been out for years isn't the start of an album.
  const firstOut = new Map<string, number>();
  for (const s of Array.from(songs.values())) firstOut.set(s.key, Math.min(...s.versions.map(v => t(v.at))));
  const fresh = (c: Clip) => t(c.at) - (firstOut.get(c.song!) ?? t(c.at)) < 200 * DAY;
  // A score for somebody else's film isn't their last album.
  const film = (c: Clip) => /\bsoundtrack\b|motion picture/i.test(`${c.title}\n${c.desc.slice(0, 500)}`);
  const releases = clips.filter(c => RELEASE.includes(c.fmt) && c.song && !film(c));
  const drops: { at: string; songs: number }[] = [];
  for (let i = 0; i < releases.length; i++) {
    const from = t(releases[i].at);
    const group = releases.filter(c => t(c.at) >= from && t(c.at) - from <= 3 * DAY);
    const names = new Set(group.map(c => c.song));
    if (names.size < 3) continue;
    // The fullest day in the group is the release day.
    const perDay = new Map<string, number>();
    for (const c of group) perDay.set(dateKey(c.at), (perDay.get(dateKey(c.at)) ?? 0) + 1);
    const on = Array.from(perDay.entries()).sort((a, b) => b[1] - a[1])[0][0];
    const at = group.find(c => dateKey(c.at) === on)!.at;
    const last = drops[drops.length - 1];
    if (last && t(at) - t(last.at) < 45 * DAY) { if (names.size > last.songs) { last.at = at; last.songs = names.size; } } else drops.push({ at, songs: names.size });
  }

  const eras: (Era & { names: RecordName[] })[] = [];
  const build = (from: string, drop: string | null, until: number, size: number, said?: { kind: 'album' | 'EP'; name: string }) => {
    const inside = clips.filter(c => t(c.at) >= t(from) && t(c.at) <= until);
    if (!inside.length) return;
    const own = inside.filter(c => !c.short && c.song);
    const names = said ? [{ name: said.name, key: nameKey(said.name), share: 1, kind: said.kind }] : nameRecord(inside.filter(c => !c.short || c.desc.length > 60), songs, coming?.key);
    const seen = [...(own.length ? own : inside)].sort((a, b) => b.views - a.views);
    const kind = said?.kind ?? (drop ? (size >= 8 ? 'album' : 'record') : 'singles');
    eras.push({
      id: dateKey(drop ?? from), named: false, names,
      name: drop ? (now - t(drop) < 200 * DAY ? `the new ${kind}` : `the ${month(drop)} ${kind}`) : coming && now - until < 60 * DAY ? `${coming.name} singles` : `the ${month(from)} singles`,
      kind, start: from, drop, end: new Date(until).toISOString(), clips: inside,
      lead: own.find(c => RELEASE.includes(c.fmt) && fresh(c)) ?? own.find(c => RELEASE.includes(c.fmt)) ?? inside[0], cover: seen[0],
    });
  };
  drops.forEach((d, i) => {
    const floor = i ? t(drops[i - 1].at) + 60 * DAY : 0;
    let start = t(d.at);
    for (const c of [...releases].reverse()) {
      const at = t(c.at);
      if (at >= start || at < floor || !fresh(c)) continue;
      if (start - at > 100 * DAY || t(d.at) - at > 280 * DAY) break;
      start = at;
    }
    const nextStart = drops[i + 1] ? t(drops[i + 1].at) - 30 * DAY : Infinity;
    build(new Date(start).toISOString(), d.at, Math.min(now, t(d.at) + 90 * DAY, nextStart), d.songs);
  });

  // Artists working single to single have no release day, so group their lead videos instead.
  const lastDrop = drops.length ? t(drops[drops.length - 1].at) : 0;
  const singles = releases.filter(c => t(c.at) > (lastDrop ? lastDrop + 90 * DAY : 0));
  let run: Clip[] = [];
  const close = () => {
    if (new Set(run.map(c => c.song)).size >= 2) {
      build(run[0].at, null, Math.min(now, t(run[run.length - 1].at) + 60 * DAY), run.length);
    }
    run = [];
  };
  for (const c of singles) {
    if (run.length && t(c.at) - t(run[run.length - 1].at) > 120 * DAY) close();
    run.push(c);
  }
  close();

  // Not every record goes up song by song. "messy - my debut album is out now" marks the day just as well.
  for (const c of clips) {
    const m = c.title.match(/^(?:(.{2,40}?)\s*[-–—:,]\s*)?(?:my|our|the)\s+(?:\w+\s+){0,2}(album|ep)\b[^.\n]{0,12}?\b(?:out now|out today|out everywhere|is out|is here)\b/i);
    if (!m || eras.some(e => t(c.at) > t(e.start) - 60 * DAY && t(c.at) < t(e.end) + 60 * DAY)) continue;
    const near = clips.filter(x => Math.abs(t(x.at) - t(c.at)) < 21 * DAY).map(x => `${x.title}\n${x.desc.slice(0, 600)}`.match(new RegExp(`\\b${KINDS}[,:]?\\s*${QUOTED}`, 'i'))).find(x => x && nameKey(c.title).includes(nameKey(first(x[2], x[3], x[4]))));
    const name = near ? cleanName(first(near[2], near[3], near[4])) : '';
    if (!name) continue;
    let start = t(c.at);
    for (const x of [...releases].reverse()) {
      const at = t(x.at);
      if (at >= start || !fresh(x) || eras.some(e => at >= t(e.start) && at < t(e.end))) continue;
      if (start - at > 100 * DAY || t(c.at) - at > 280 * DAY) break;
      start = at;
    }
    const later = eras.map(e => t(e.start)).filter(x => x > t(c.at));
    build(new Date(start).toISOString(), c.at, Math.min(now, t(c.at) + 90 * DAY, ...later), 0, { kind: /^e/i.test(m[2]) ? 'EP' : 'album', name });
  }
  return joinDeluxe(withRelease(settleNames(eras.sort((a, b) => t(a.start) - t(b.start))), clips, now), clips);
}

/** "Play (Deluxe)" ten weeks after Play is the same campaign still going, not a new one. */
function joinDeluxe(eras: Era[], clips: Clip[]): Era[] {
  const out: Era[] = [];
  for (const e of eras) {
    const base = e.name.match(/^(.+?)\s*[([]?\b(?:deluxe|expanded|extended|complete)\b/i)?.[1].replace(/[\s([:–—-]+$/, ''), last = out[out.length - 1];
    if (base && last?.drop && e.drop && (t(e.drop) - t(last.drop) < 200 * DAY || t(e.drop) - t(last.drop) < 400 * DAY && (!last.named || nameKey(last.name) === nameKey(base)))) {
      out[out.length - 1] = { ...last, name: base, named: true, kind: 'album', end: e.end, clips: clips.filter(c => t(c.at) >= t(last.start) && t(c.at) <= t(e.end)), cover: e.cover.views > last.cover.views ? e.cover : last.cover };
    } else out.push(e);
  }
  // Old descriptions get edited to push the new record, which can put its name on a campaign from years ago.
  return out.map((e, i) => (e.named && e.drop && out.slice(i + 1).some(q => q.named && q.drop && nameKey(q.name) === nameKey(e.name) && t(q.drop) - t(e.drop!) > 500 * DAY) ? { ...e, named: false, name: `the ${month(e.drop)} ${e.kind === 'singles' ? 'singles' : e.kind}` } : e));
}

/**
 * Not every album arrives as a pile of audio uploads. When the videos name a record but nothing marks the day,
 * the captions usually do: "Cartoon Darkness out Oct 25". Captions beat descriptions, which get edited later.
 */
export function releaseDay(name: string, clips: Clip[], from: number, to: number): number | null {
  const key = name.replace(/[^\w\s]/g, '.').replace(/\s+/g, '\\s+'), near = clips.filter(c => t(c.at) >= from && t(c.at) <= to);
  for (const c of near) {
    const text = `${c.title}\n${c.desc.slice(0, 500)}`, m = text.match(new RegExp(`${key}[^\\n]{0,24}?\\b(?:out|released?|arrives?|coming|everywhere|on)\\b([^\\n]{0,30})`, 'i'));
    const d = m ? readDate(m[1], t(c.at)) : null;
    if (d && d >= from && d <= to) return d;
  }
  const said = near.find(c => new RegExp(`${key}[^\\n]{0,16}\\b(?:out now|is out|out today|out everywhere)\\b`, 'i').test(c.title));
  return said ? t(said.at) : null;
}
function withRelease(eras: Era[], clips: Clip[], now: number): Era[] {
  return eras.map((e, i) => {
    if (e.drop || !e.named) return e;
    const next = eras[i + 1] ? t(eras[i + 1].start) - DAY : Infinity, d = releaseDay(e.name, clips, t(e.start) + DAY, Math.min(now, next, t(e.start) + 330 * DAY));
    if (!d) return e;
    const until = Math.min(now, d + 90 * DAY, next), inside = clips.filter(c => t(c.at) >= t(e.start) && t(c.at) <= Math.max(until, t(e.end) < next ? t(e.end) : until));
    return { ...e, drop: new Date(d).toISOString(), kind: 'album' as const, end: new Date(until).toISOString(), clips: inside };
  });
}

/**
 * A record named after one of its own songs hides in plain sight: nobody writes "the album" beside it. The countdown does
 * ("One week until Trying Times"), and so do the tour, the caption that says title track and the top of the channel's bio.
 * One of those could be about the song. Two can't.
 */
function titleTrack(eras: Era[], clips: Clip[], songs: Map<string, Song>, about: string): Era[] {
  const i = eras.length - 1, e = eras[i]; if (!e?.drop || e.named || e.kind === 'singles') return eras;
  const drop = t(e.drop), near = clips.filter(c => t(c.at) >= t(e.start) && t(c.at) <= drop + 330 * DAY), lines = near.map(c => ({ at: t(c.at), s: c.title }));
  const scored = Array.from(new Set(e.clips.map(c => c.song).filter((k): k is string => !!k))).map(k => songs.get(k)?.name ?? '').filter(n => n.length >= 3 && n.length <= 40).map(name => {
    const n = name.replace(/[^\w\s]/g, '.').replace(/\s+/g, '\\s+'), says = (re: string, xs = lines) => xs.some(l => new RegExp(re, 'i').test(l.s)), before = lines.filter(l => l.at < drop && l.at > drop - 15 * DAY);
    const w = Number(says(`\\b(?:until|till|to)\\s+${n}\\b`, before)) + Number(says(`\\b${n}\\b.{0,12}\\b(?:this|on|next|out|arrives?)\\s+(?:friday|tomorrow|midnight)`, before)) + Number(says(`\\b${n}\\b.{0,12}\\btitle track`)) + Number(says(`\\b${n}\\s+(?:live\\s+)?(?:tour|shows?)\\b`)) + 2 * Number(new RegExp(`^\\W*${n}\\W*(?:is\\s+)?out\\s+(?:now|\\w+day)`, 'im').test(about) && lines.some(l => l.at >= drop - 15 * DAY && new RegExp(`\\b${n}\\b`, 'i').test(l.s)));
    return { name, w };
  }).sort((p, q) => q.w - p.w);
  const [a, b] = scored; if (!a || a.w < 2 || b?.w === a.w) return eras;
  return [...eras.slice(0, i), { ...e, named: true, name: a.name }];
}

/* ── The shape of a stretch of time ──────────────────────────────── */

export type Shape = {
  from: string; to: string; days: number; uploads: number; long: number; shorts: number;
  weeks: number; activeWeeks: number; gap: number; gapFrom: string | null; uploadDays: number;
  premieres: number; songs: number; topShare: number; strip: ('l' | 's' | '')[];
};

export function shape(clips: Clip[], from: number, to: number): Shape {
  const xs = clips.filter(c => t(c.at) >= from && t(c.at) <= to).sort((a, b) => t(a.at) - t(b.at));
  const days = Math.max(1, Math.ceil((to - from) / DAY));
  const strip: Shape['strip'] = Array(days).fill('');
  for (const c of xs) {
    const i = Math.min(days - 1, Math.floor((t(c.at) - from) / DAY));
    if (!c.short || !strip[i]) strip[i] = c.short ? 's' : 'l';
  }
  let gap = 0, gapFrom: string | null = null;
  const marks = [from, ...xs.map(c => t(c.at)), to];
  for (let i = 1; i < marks.length; i++) {
    const g = Math.floor((marks[i] - marks[i - 1]) / DAY);
    if (g > gap) { gap = g; gapFrom = new Date(marks[i - 1]).toISOString(); }
  }
  const weeks = Math.max(1, Math.ceil(days / 7));
  const views = xs.map(c => c.views).sort((a, b) => b - a), total = views.reduce((a, b) => a + b, 0);
  return {
    from: new Date(from).toISOString(), to: new Date(to).toISOString(), days, uploads: xs.length,
    long: xs.filter(c => !c.short).length, shorts: xs.filter(c => c.short).length,
    weeks, activeWeeks: new Set(xs.map(c => Math.floor((t(c.at) - from) / (7 * DAY)))).size, gap, gapFrom,
    uploadDays: new Set(xs.map(c => dateKey(c.at))).size, premieres: xs.filter(c => c.premiere && !c.short).length,
    songs: new Set(xs.filter(c => !c.short && c.song).map(c => c.song)).size,
    topShare: total ? views[0] / total : 0, strip,
  };
}

/* ── The playbook: five stages of a campaign ─────────────────────── */

const list = (xs: string[]) => (xs.length < 2 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export { list };

/** We only say "album" or "EP" when the artist's own descriptions do, or the tracklist leaves no doubt. */
export const thingOf = (e: Era) => (e.kind === 'singles' ? 'release' : e.kind);
export function playbook(era: Era, clips: Clip[], songs: Map<string, Song>, now: number): StageCheck[] {
  const lead = t(era.lead.at), drop = era.drop ? t(era.drop) : null;
  const anchor = drop ?? lead;
  const between = (a: number, b: number) => clips.filter(c => t(c.at) >= a && t(c.at) <= b);
  const rank = (ok: boolean, some: boolean): Verdict => (ok ? 'done' : some ? 'partly' : 'missing');
  const thing = thingOf(era);

  // Build: did anyone know it was coming?
  const together = drop != null && Math.abs(drop - lead) < 21 * DAY;
  const early = together ? [] : between(lead - 21 * DAY, lead - 1).filter(c => c.short || c.fmt === 'trailer');
  const late = drop ? between(drop - 21 * DAY, drop - 1).filter(c => c.short || c.fmt === 'trailer') : [];
  const teasers = Array.from(new Set([...early, ...late]));
  const build: StageCheck = {
    key: 'build', name: 'Build', job: 'Let people know it’s coming', practice: 'tease',
    verdict: rank(teasers.length >= 4, teasers.length > 0),
    line: teasers.length >= 4 ? 'The countdown was there.' : teasers.length ? 'A little warning, not a build.' : 'It arrived without a build-up here.',
    proof: teasers.length
      ? `${cap(plural(teasers.length, 'teaser'))} in the three weeks before ${drop && early.length && late.length ? `the first single and the ${thing}` : late.length ? `the ${thing}` : 'the first single'}.`
      : `No Shorts or trailers in the three weeks before ${drop && lead < drop - 21 * DAY ? `the first single or the ${thing}` : 'release'}.`,
  };

  // Hero: is there a main event?
  const heroes = era.clips.filter(c => c.fmt === 'omv');
  const premiered = heroes.filter(c => c.premiere).length;
  const others = era.clips.filter(c => ['visualiser', 'lyric', 'audio'].includes(c.fmt));
  const wanted = era.kind === 'album' ? 2 : 1;
  const hero: StageCheck = {
    key: 'hero', name: 'Hero', job: 'Give the song a main event', practice: 'premiere',
    verdict: rank(heroes.length >= wanted, heroes.length + others.length > 0),
    line: heroes.length >= wanted ? `${cap(words(heroes.length))} ${heroes.length === 1 ? 'song' : 'songs'} got the full treatment.` : heroes.length ? 'One main event for the whole record.' : 'No main event.',
    proof: heroes.length
      ? `${list(heroes.length > 4 ? [...heroes.slice(0, 3).map(c => c.label), `${words(heroes.length - 3)} more`] : heroes.map(c => c.label))} had ${heroes.length === 1 ? 'an official video' : 'official videos'}${premiered ? `, ${premiered === heroes.length ? ['', 'and it premiered', 'and both premiered'][premiered] ?? 'and all of them premiered' : `${words(premiered)} as ${premiered === 1 ? 'a Premiere' : 'Premieres'}`}` : ''}.`
      : `${cap(plural(others.length, FORMAT_NAME[mode(others.map(c => c.fmt))][0], FORMAT_NAME[mode(others.map(c => c.fmt))][1]))}, but no official video.`,
  };

  // Extend: did each big song get a second life?
  const mains = heroes.length ? heroes : era.clips.filter(c => RELEASE.includes(c.fmt) && c.song).sort((a, b) => b.views - a.views).slice(0, 1);
  const followed = mains.map(m => {
    const next = clips.filter(c => !c.short && c.id !== m.id && c.song === m.song && t(c.at) > t(m.at) + DAY / 2).sort((a, b) => t(a.at) - t(b.at))[0];
    return { m, next, wait: next ? daysBetween(m.at, next.at) : null };
  });
  const quick = followed.filter(f => f.wait != null && f.wait <= 14), any = followed.filter(f => f.wait != null);
  const slow = any.filter(f => (f.wait ?? 0) > 14).sort((a, b) => a.wait! - b.wait!)[0];
  const extend: StageCheck = {
    key: 'extend', name: 'Extend', job: 'Give people a second thing to watch', practice: 'formats',
    verdict: rank(quick.length >= Math.ceil(mains.length * 0.75) && quick.length > 0, any.length > 0),
    line: quick.length === mains.length && mains.length > 0 ? 'Every big song got a follow-up.' : quick.length ? `${cap(words(quick.length))} of ${words(mains.length)} got a second version within two weeks.` : any.length ? 'The follow-ups came late.' : heroes.length ? 'Nothing followed the main video.' : 'No song got a second video.',
    proof: quick.length
      ? `${quick[0].m.label} got ${a(FORMAT_NAME[quick[0].next!.fmt][0])} ${days(quick[0].wait!)} later.${slow ? ` ${slow.m.label} waited ${days(slow.wait!)} for a second version.` : followed.find(f => !f.next) ? ` ${followed.find(f => !f.next)!.m.label} got nothing.` : ''}`
      : slow ? `${slow.m.label} waited ${days(slow.wait!)} for a second version of its own.` : `${list(mains.slice(0, 2).map(m => m.label))} never got another full-length version.`,
  };

  // Release week: was it a week, or a day?
  const week = between(anchor - 3 * DAY, anchor + 7.99 * DAY);
  const onDay = week.filter(c => dateKey(c.at) === dateKey(anchor));
  const after = week.filter(c => t(c.at) > anchor + DAY && !c.short);
  const dates = new Set(week.map(c => dateKey(c.at))).size;
  // A full record going up on one day is a complete release day, not a mistake. What matters is what followed it.
  const songsOnDay = new Set(onDay.filter(c => !c.short && c.song).map(c => c.song)).size;
  const release: StageCheck = {
    key: 'release', name: 'Release week', job: 'Make it a week, not a day', practice: 'spread',
    verdict: rank(dates >= 3 && after.length > 0, dates >= 2 || songsOnDay >= 3),
    line: dates >= 3 && after.length ? 'It felt like a week.' : songsOnDay >= 3 ? 'Every song was there on day one.' : dates >= 2 ? 'Mostly one big day.' : 'One day, then nothing new.',
    proof: after.length
      ? `${songsOnDay >= 3 ? `${cap(words(songsOnDay))} songs` : cap(plural(onDay.length, 'upload'))} on the day, then ${after[0].label}${after[0].fmt === 'live' ? ' live' : ''} ${days(daysBetween(anchor, after[0].at))} later.`
      : `${songsOnDay >= 3 ? `${cap(words(songsOnDay))} songs` : cap(plural(onDay.length, 'upload'))} went up on ${day(anchor)}. No full-length video in the seven days after.`,
  };

  // Always on: what happened when the campaign stopped?
  const until = Math.min(now, anchor + 120 * DAY);
  const tail = shape(clips, anchor + DAY, Math.max(until, anchor + 2 * DAY));
  const tooSoon = now - anchor < 30 * DAY;
  const rest = clips.filter(c => t(c.at) > anchor + DAY);
  const nextLong = rest.find(c => !c.short);
  // Measured to the next upload, even when that falls outside the window.
  let silent = 0;
  for (let i = 0, from = anchor; from < until; i++) {
    const next = clips.find(c => t(c.at) > from + DAY / 2);
    const to = next ? t(next.at) : now;
    silent = Math.max(silent, Math.floor((to - from) / DAY));
    if (!next || i > 400) break;
    from = to;
  }
  // We know the record by name but not the day it came out, so don't mark a release week we can't see.
  if (era.named && drop == null) Object.assign(release, { verdict: 'partly', line: 'We can’t see the release day.', proof: `Nothing on the channel gives a date for ${era.name}. Check this one yourselves.` });

  const always: StageCheck = {
    key: 'always', name: 'Always on', job: 'Keep going once the record is out', practice: 'longform',
    verdict: tooSoon ? 'partly' : rank(silent <= 21 && tail.long >= 2, silent <= 60 && tail.long > 0),
    line: tooSoon ? 'Too early to call.' : silent <= 21 && tail.long >= 2 ? 'The channel kept moving.' : silent <= 60 && tail.long ? 'It slowed down, but didn’t stop.' : 'Then it went quiet.',
    proof: tooSoon ? `The ${thing} is ${days(daysBetween(anchor, now))} old.`
      : `${nextLong ? `The next full-length video came ${days(daysBetween(anchor, nextLong.at))} after the ${thing}` : `No full-length video since the ${thing}, ${days(daysBetween(anchor, now))} ago`}. Longest stretch with nothing at all, Shorts included: ${days(silent)}.`,
  };
  return [build, hero, extend, release, always];
}
export const days = (n: number) => (n === 0 ? 'the same day' : `${n} day${n === 1 ? '' : 's'}`);
export const a = (s: string) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
function mode<T>(xs: T[]): T {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return Array.from(n.entries()).sort((p, q) => q[1] - p[1])[0][0];
}

/* ── Signposts: what the biggest videos still say ────────────────── */

/** `where` is the line it sits on, counted from the top. */
export type Sign = { where: number; clip: Clip; problem: 'wrong artist' | 'two names' | 'old news' | 'typo' | 'no mention'; quote: string; found: string };

export function signposts(clips: Clip[], eras: Era[], artist: string, now: number, coming: Coming | null = null) {
  const checked = clips.filter(c => !c.short).sort((x, y) => y.views - x.views).slice(0, 10);
  // Whatever is newest is what the old videos should point to. If we can't name it, we don't guess.
  const newest = [...eras].reverse().find(e => e.drop) ?? eras[eras.length - 1];
  const latest: { name: string; start: string } | null = coming ? { name: coming.name, start: new Date(now).toISOString() } : newest?.named ? newest : null;
  const signs: Sign[] = [];
  const quiet = latest ? checked.filter(c => c.at < latest.start && !nameKey(c.desc).includes(nameKey(latest.name)) && !(coming?.other && nameKey(c.desc).includes(nameKey(coming.other.name)))) : [];
  for (const c of checked) {
    const lines = c.desc.split('\n').map(l => l.trim()).filter(Boolean);
    const stranger = lines.findIndex(l => { const m = l.match(STRANGER); return !!m && !same(m[1], artist); });
    if (stranger >= 0) { signs.push({ clip: c, problem: 'wrong artist', quote: line(lines[stranger]), found: lines[stranger].match(STRANGER)![1].trim(), where: stranger + 1 }); continue; }
    const old = lines.findIndex(l => /\b(pre-?order|pre-?save)\b/i.test(l));
    const out = old >= 0 && eras.find(e => e.named && e.drop && now - t(e.drop) > 14 * DAY && nameKey(lines[old]).includes(nameKey(e.name)));
    if (out) { signs.push({ clip: c, problem: 'old news', quote: line(lines[old]), found: out.name, where: old + 1 }); continue; }
    if (latest && quiet.includes(c)) signs.push({ clip: c, problem: 'no mention', quote: line(lines[0] ?? ''), found: latest.name, where: 1 });
  }
  if (coming?.other) {
    const c = [...coming.other.clips].sort((x, y) => y.views - x.views)[0], lines = c.desc.split('\n').map(l => l.trim()).filter(Boolean);
    const at = lines.findIndex(l => nameKey(l).includes(nameKey(coming.other!.name)));
    signs.unshift({ clip: c, problem: 'two names', quote: line(lines[at] ?? ''), found: coming.other.name, where: at + 1 });
  }
  const typos = clips.filter(c => !c.short && / [-–—] /.test(c.title)).filter(c => { const lead = nameKey(c.title.split(/ [-–—] /)[0]), me = nameKey(artist); return me.length > 5 && lead !== me && Math.abs(lead.length - me.length) <= 2 && alike(lead, me) >= 0.85; });
  for (const c of typos.slice(-3)) signs.push({ clip: c, problem: 'typo', quote: c.title, found: c.title.split(/ [-–—] /)[0], where: 0 });
  return { checked, signs, latest, quiet: quiet.length };
}
const STRANGER = /^(?:watch|see|get|find) more (?:videos |music )?(?:by|from)\s+([^:|–\n]{2,34}?)\s*(?::|https?:|$)/i;
const line = (s: string) => { const x = s.replace(/https?:\/\/\S+/g, '').replace(/[\s:|–-]+$/, '').trim(); return x.length > 90 ? `${x.slice(0, 88)}…` : x; };
const same = (x: string, y: string) => { const p = nameKey(x), q = nameKey(y); return !p || p.includes(q) || q.includes(p) || /^(us|me|the band|here|this|the|our)\b/i.test(x.trim()); };

/* ── What finds an audience ──────────────────────────────────────── */

export type FormatRead = { fmt: Format; n: number; mid: number; best: Clip };
/** Typical views by kind of video over the last five years. Three or more, or we do not call it a pattern. */
export function formatReads(clips: Clip[], now: number): FormatRead[] {
  const groups = new Map<Format, Clip[]>();
  for (const c of clips) {
    if (c.short || c.fmt === 'other' || c.fmt === 'trailer' || now - t(c.at) > 5 * 365 * DAY || now - t(c.at) < 14 * DAY) continue;
    groups.set(c.fmt, [...(groups.get(c.fmt) ?? []), c]);
  }
  return Array.from(groups.entries()).filter(([, v]) => v.length >= 3)
    .map(([fmt, v]) => ({ fmt, n: v.length, mid: median(v.map(c => c.views)), best: [...v].sort((x, y) => y.views - x.views)[0] }))
    .sort((x, y) => y.mid - x.mid);
}

const LIVE_SHORT = /\blive\b|festival|glastonbury|concert|\btour\b|\bset\b|on stage|performing/i;
const NEWS_SHORT = /out now|pre-?save|pre-?order|tracklist|announc|recruit|tomorrow|friday|midnight|tickets?|on sale|coming|unlock|ep\b.*(may|june|july|\d)/i;
/** A Short that announces something did well because of the news, not the idea. */
export const isNews = (c: Clip) => /\b(excited|tour|tickets?|on sale|play(ing)? back|back in|see you|announc\w*|out now|coming|dates|pre-?order|new (album|single|ep))\b/i.test(c.title);
export const shortKind = (c: Clip): 'live' | 'cover' | 'news' | 'moment' =>
  (/\bcover(s|ed)?\b/i.test(c.title) ? 'cover' : LIVE_SHORT.test(c.title) || isLive(c.title) ? 'live' : NEWS_SHORT.test(c.title) ? 'news' : 'moment');

export type Standout = { clip: Clip; times: number; typical: number; hasFull: boolean };
/** One upload from the last 18 months that ran far ahead of its own kind. */
export function standout(clips: Clip[], songs: Map<string, Song>, now: number): Standout | null {
  const recent = clips.filter(c => now - t(c.at) <= 548 * DAY && now - t(c.at) >= 5 * DAY);
  const out: Standout[] = [];
  for (const fmt of Array.from(new Set(recent.map(c => c.fmt)))) {
    const kin = recent.filter(c => c.fmt === fmt);
    if (kin.length < 6) continue;
    const best = [...kin].sort((x, y) => y.views - x.views)[0];
    const typical = median(kin.filter(c => c !== best).map(c => c.views));
    const times = typical ? best.views / typical : 0;
    // A clip of a song whose video is already far bigger didn't break anything new. The song was the hit.
    const full = best.short && best.song ? Math.max(0, ...(songs.get(best.song)?.versions ?? []).map(v => v.views)) : 0;
    if (full > best.views * 3) continue;
    if (times >= 6 && best.views >= 10_000) out.push({ clip: best, times, typical, hasFull: !!best.song && !!songs.get(best.song)?.versions.some(v => !v.short) });
  }
  return out.sort((x, y) => y.times - x.times)[0] ?? null;
}

/** Songs with a round birthday coming up, counted from the day the video went up. */
export function birthdays(clips: Clip[], now: number): { clip: Clip; years: number; on: string }[] {
  const top = clips.filter(c => !c.short && c.song).sort((x, y) => y.views - x.views).slice(0, 14);
  return top.flatMap(clip => {
    const d = new Date(clip.at);
    for (const years of [5, 10, 15, 20]) {
      const on = Date.UTC(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate());
      if (on > now + 14 * DAY && on < now + 270 * DAY) return [{ clip, years, on: new Date(on).toISOString() }];
    }
    return [];
  }).sort((x, y) => t(x.on) - t(y.on));
}

/* ── Fans ────────────────────────────────────────────────────────── */

export const UNFIT = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|rape\w*|porn\w*|suicid\w*|kill (my|him|her)self|depress\w*|overdos\w*|abus\w*|narcissi\w*|cancer|passed away|died|death|trump|biden|israel\w*|palestin\w*|gaza|nazi\w*|subscribe|unpopular opinion|(better|harder|bigger) than|overrated|my channel|check out my|who'?s (here|listening|watching)|like if)\b/i;
const ASK = /\bplease\b.*\b(put|make|release|upload|post|play|do|bring|come|tour|give|share)\b|\b(put|make|release|upload|post|bring|share)\b.*\bplease\b|\b(i|we)('d| would)? (want|need|love to see|love to hear) (a|an|the|more|this|another)\b.*\b(video|version|album|live|acoustic|full|spotify|vinyl|tour|remix|release|single|film|clip)\b|\b(needs?|deserves?) (a|an) (\w+ )?(video|release|full version|live version)\b|\bshould (release|make|upload|put|do) (this|a|an|more)\b|\bwhen('s| is| are)\b.*\b(full version|album|tour|released?|spotify)\b/i;
const CRAFT = /\b(visuals?|director|directed|cinematograph\w*|choreograph\w*|bass ?line|drum\w*|guitar\w*|voice|vocals?|lyrics?|production|producer|beat|verse|chorus|live|performance|outfit|costume|shot|camera)\b/i;

export type FanLine = Remark & { kind: 'ask' | 'craft' | 'love'; label: string };
/** `each` is how many can come from one video: one across a channel, more when the page is about a single song. */
export function fanLines(read: ChannelRead, clips: Clip[], each = 1): FanLine[] {
  const by = new Map(clips.map(c => [c.id, c]));
  const out = read.remarks.filter(r => !r.byArtist && r.text.length >= 18 && r.text.length <= 165 && !/^\s*["“‘']/.test(r.text) && !UNFIT.test(r.text) && !/https?:|\d+:\d\d|@\w|\[verse/i.test(r.text)
    && (r.text.match(LETTER) ?? []).length > r.text.length * 0.6 && (r.text.match(/\n/g) ?? []).length < 3)
    .map(r => {
      const kind = ASK.test(r.text) ? 'ask' as const : CRAFT.test(r.text) ? 'craft' as const : 'love' as const;
      const score = Math.log10(r.likes + 1) + (kind === 'ask' ? 1.4 : kind === 'craft' ? 1 : 0) + (r.text.length < 110 ? 0.4 : 0);
      return { ...r, text: r.text.trim().replace(/\s*\n+\s*/g, ' / ').replace(/\s+/g, ' ').replace(ENCORE, '$1'), kind, label: by.get(r.videoId)?.label ?? '', score };
    })
    // An old request may have been answered since, so only quote one that's still fresh.
    .filter(r => r.likes >= 3 && (r.kind !== 'ask' || Date.parse(read.at) - Date.parse(r.at) < 365 * DAY)).sort((x, y) => y.score - x.score);
  const used = new Map<string, number>(), picked: FanLine[] = [];
  for (const { score: _, ...r } of out) {
    const n = used.get(r.videoId) ?? 0, kinds = picked.filter(p => p.kind === r.kind).length;
    if (n >= each || kinds >= (each > 1 ? 3 : 2)) continue;
    used.set(r.videoId, n + 1);
    picked.push(r);
    if (picked.length === 4) break;
  }
  return picked;
}

/* ── Does live belong here? ─────────────────────────────────────── */

/** Somebody asking, not just mentioning. */
export const WANT = /\b(want|wants|need|needs|please|pls|plz|release|drop|waiting for|where(?:'|’)?s|where is|when|can (?:we|you|i)|give us|we deserve|how (?:do|to)|upload|post)\b/i;
const ASKED: Partial<Record<Format, RegExp>> = {
  lyric: /\b(lyrics?|words on (?:the )?screen|what (?:is|does|did) (?:he|she|they) say\w*)\b/i, visualiser: /\bvisuali[sz]ers?\b/i, live: /\blive (?:versions?|videos?|performances?|sessions?|shows?)\b|\b(?:concert|gig|tour)s?\b/i,
  acoustic: /\b(acoustic|unplugged|stripped)\b/i, bts: /\bbehind the scenes\b|\bmaking of\b|\bhow (?:this|it|they) (?:was |were )?(?:made|filmed|shot)\b|\bstudio (?:session|footage|video)s?\b|\bvlogs?\b/i, remix: /\bremix\b/i,
};
/** What they go on about, when it's something a kind of video could show more of. */
const TALKED: Partial<Record<Format, RegExp>> = { lyric: /\b(lyrics?|lyricis\w+|lyrical|bars|wordplay|punchlines?|verses?|the words)\b/i, bts: /\b(visuals?|director|directed|cinematograph\w*|choreograph\w*|(?:this|the|music) video)\b/i };
export type Steer = { why: 'ask' | 'talk'; n: number; of: number };
/**
 * What the comments point to, kind by kind. Three people asking for the same thing counts, or one in
 * two hundred where we've read a lot. Talk needs more: eight of them,
 * and one comment in twenty. It steers a choice and is always said as what it is, never as proof that something would do well.
 */
export function fanSteer(read: ChannelRead): Partial<Record<Format, Steer>> {
  const fans = read.remarks.filter(r => !r.byArtist), of = fans.length, out: Partial<Record<Format, Steer>> = {}, want = fans.filter(r => WANT.test(r.text));
  for (const f of Object.keys(ASKED) as Format[]) {
    const n = want.filter(r => ASKED[f]!.test(r.text)).length, m = TALKED[f] ? fans.filter(r => TALKED[f]!.test(r.text)).length : 0;
    if (n >= 3 && n >= of * 0.005) out[f] = { why: 'ask', n, of }; else if (m >= 8 && m >= of * 0.05) out[f] = { why: 'talk', n: m, of };
  }
  return out;
}
/** The same thing said for a slide. */
export const steerLine = (f: Format, s?: Steer) => (!s ? '' : s.why === 'ask' ? `Fans ask for it: ${s.n} of the ${s.of.toLocaleString('en-GB')} comments we read.` : `${f === 'lyric' ? 'The words come' : 'The videos come'} up in ${s.n} of the ${s.of.toLocaleString('en-GB')} comments we read.`);

const LIVE_TALK = /\b(?:saw|seen|see|seeing|watched|catch) (?:him|her|them|you|u|this)(?: \w+)? live\b|\blive (?:versions?|videos?|performances?|sessions?|shows?)\b|\b(?:concert|gig)s?\b/i;
export type LiveProof = { why: 'videos' | 'shorts' | 'fans'; n: number; mid: number; of: number };
/**
 * Plenty of artists don't play live, and a channel with no live videos may be one of them. So having none is never the
 * reason to ask for one. It takes live videos or live Shorts that hold up here, or fans who keep bringing up the shows.
 */
export function liveProof(read: ChannelRead, clips: Clip[], formats: FormatRead[], now: number, dj: boolean): LiveProof | null {
  const LIVE: Format[] = ['live', 'acoustic'], rest = formats.filter(f => f.fmt !== 'omv'), tried = formats.filter(f => LIVE.includes(f.fmt)), top = Math.max(0, ...rest.map(f => f.mid));
  const few = clips.filter(c => !c.short && LIVE.includes(c.fmt) && now - t(c.at) < 5 * 365 * DAY), mid = median(few.map(c => c.views));
  // Tried properly and watched: in. A pile of festival clips drags the middle down, so two that flew count as well.
  const good = tried.filter(f => f.mid >= top * 0.2).sort((p, q) => q.mid - p.mid)[0];
  if (good || dj) return { why: 'videos', n: good?.n ?? few.length, mid: good?.mid ?? mid, of: top };
  const flew = few.filter(c => c.views >= top * 0.5).sort((p, q) => q.views - p.views);
  if (tried.length && flew.length >= 2) return { why: 'videos', n: flew.length, mid, of: top };
  const others = rest.filter(f => !LIVE.includes(f.fmt)), bar = others.length ? Math.max(...others.map(f => f.mid)) * 0.5 : (formats.find(f => f.fmt === 'omv')?.mid ?? 0) * 0.2;
  if (!tried.length && few.length && mid >= bar) return { why: 'videos', n: few.length, mid, of: bar };
  // Three live Shorts that do about as well as any other Short here.
  const sh = clips.filter(c => c.short && now - t(c.at) < 730 * DAY), on = sh.filter(c => shortKind(c) === 'live' && !isNews(c)), typical = median(sh.map(c => c.views)), lm = median(on.map(c => c.views));
  if (on.length >= 3 && lm >= typical * 0.8) return { why: 'shorts', n: on.length, mid: lm, of: typical };
  // Tried properly, quiet, and nothing else speaks up for it: the channel has answered, whatever people ask for.
  if (tried.length) return null;
  const fans = read.remarks.filter(r => !r.byArtist), n = fans.filter(r => LIVE_TALK.test(r.text)).length;
  return n >= 5 && n >= fans.length * 0.04 ? { why: 'fans', n, mid: 0, of: fans.length } : null;
}
/** Every page that could suggest live asks this first. The team telling us counts: they know things a channel doesn't show. */
export const liveTold = (ans?: Partial<Answers>) => !!ans && (ans.next === 'tour' || ans.asset === 'live' || ans.moment === 'show' || !!ans.have?.includes('live') || !!ans.planned?.includes('live'));
export const liveFits = (A: Analysis, ans?: Partial<Answers>) => !!A.stage || liveTold(ans);

/* ── Everything together ─────────────────────────────────────────── */

export function analyse(read: ChannelRead) {
  const now = t(read.at);
  read = { ...read, channel: { ...read.channel, name: properName(read.channel.name, read.uploads) } };
  const { clips, songs } = sortClips(read);
  const past = clips.filter(c => t(c.at) <= now);
  const coming = findComing(past, now);
  const eras = titleTrack(findEras(past, songs, now, coming), past, songs, read.channel.about ?? '');
  const long = past.filter(c => !c.short), shorts = past.filter(c => c.short);
  const last = past[past.length - 1] ?? null, lastLong = long[long.length - 1] ?? null;
  const top = [...long].sort((x, y) => y.views - x.views);
  const dj = /electronic|house|techno|trance|dance/i.test((read.channel.genres ?? []).join(' ')) && long.filter(c => c.fmt === 'live' && isSet(c)).length >= 2 && !long.some(c => c.fmt === 'acoustic'), formats = formatReads(past, now);
  return {
    /** Someone whose shows are sets. What a live version does for a band, a clip from a set does here. */
    dj, /** What says live belongs on this channel. Null when nothing does. */ stage: liveProof(read, past, formats, now, dj), /** What the comments point to. */ steer: fanSteer(read),
    now, artist: read.channel.name, clips: past, songs, eras, long, shorts, last, lastLong, top,
    quietAll: last ? daysBetween(last.at, now) : null, quietLong: lastLong ? daysBetween(lastLong.at, now) : null,
    formats, standout: standout(past, songs, now), birthdays: birthdays(past, now),
    coming, signs: signposts(past, eras, read.channel.name, now, coming), fans: fanLines(read, past), pulse: read.pulse,
  };
}
export type Analysis = ReturnType<typeof analyse>;
