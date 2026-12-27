/**
 * Channel Surf: turns public YouTube API data into the short, cheerful read on Channel Surf (/channel-surf).
 *
 * Everything here is pure, so it can be tested without the network.
 * Fetching, caching and limits live in src/app/api/surf/route.ts.
 */

import { classifyUploadFormat, type UploadFormat } from './formatClassifier';

export type SurfKind = 'video' | 'short' | 'live';

export type SurfVideo = {
  id: string;
  title: string;
  song: string;
  at: string;
  views: number;
  likes: number | null;
  comments: number | null;
  dur: number;
  kind: SurfKind;
  /** False when the owner only allows it to play on YouTube itself. */
  embed: boolean;
  hasLinks: boolean;
};

export type SurfComment = { text: string; likes: number; videoId: string; song: string };
export type RawComment = { text: string; likes: number; videoId: string; byOwner: boolean };
export type Trophy = { key: string; name: string; line: string; video: SurfVideo };
/** What fans would call a kind of video. `series` is an artist's own regular show, named in `label`. */
export type FanFormat = UploadFormat | 'vlog' | 'dance' | 'cover' | 'reaction' | 'series';
export type FormatLove = { key: FanFormat; label?: string; count: number; per1000: number; best: SurfVideo };
export type Sticker = { key: string; name: string; got: boolean; line: string; guide: string };

export type SurfChannel = {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  since: string;
  subs: number | null;
  views: number;
  uploads: number;
  hasTrailer: boolean;
  hasAbout: boolean;
  hasBanner: boolean;
  playlists: number;
  /** No longer making music, or no longer with us. Changes what we ask fans, never announced on screen. */
  past?: boolean;
};

// Built from strings because the project compiles to a target that rejects the literal `u` flag.
const HANDLE = new RegExp('^[\\p{L}\\p{N}\\p{M}._·-]{2,60}$', 'u');
const NOT_WORD = new RegExp('[^\\p{L}\\p{N}]', 'gu');
const LETTER = new RegExp('\\p{L}', 'gu');

/** What fans can ask for on the request line. Wording lives in channel-surf/surf.js. */
export const WISHES = ['live', 'like', 'back', 'new', 'tour', 'bts', 'shorts', 'wait'] as const;
export type Wish = (typeof WISHES)[number];
export const isWish = (x: unknown): x is Wish => typeof x === 'string' && (WISHES as readonly string[]).includes(x);

/** Everything a fan can tap that is worth remembering. The key is the question, the list is the answers allowed. */
export const TAPS = {
  wish: WISHES,
  idea: ['words', 'live', 'lyric', 'demo', 'remix', 'reply', 'birthday', 'fans', 'party', 'making', 'hello',
    'next', 'acoustic', 'visual', 'chat', 'audio', 'vlog', 'dance', 'cover', 'react', 'series'],
  format: ['omv', 'live', 'lyric', 'visualiser', 'acoustic', 'bts', 'documentary', 'interview', 'audio', 'tour', 'vlog', 'dance', 'cover', 'reaction', 'series'],
  go: ['subscribe'],
} as const;
export function isTap(ask: unknown, pick: unknown): boolean {
  return typeof ask === 'string' && typeof pick === 'string' && Object.prototype.hasOwnProperty.call(TAPS, ask)
    && (TAPS[ask as keyof typeof TAPS] as readonly string[]).includes(pick);
}

const DAY = 86_400_000;
export const WEEKS = 16;

/** Accepts @name, name, or any youtube.com channel link. */
export function parseChannelInput(raw: string): { handle?: string; id?: string } | null {
  let s = (raw || '').trim();
  try { s = decodeURIComponent(s); } catch { /* keep as typed */ }
  if (!s || s.length > 200) return null;
  const link = s.match(/youtube\.com\/(.+)$/i);
  if (link) s = link[1];
  const id = s.match(/(?:^|channel\/)(UC[\w-]{22})(?:$|[/?#])/);
  if (id) return { id: id[1] };
  s = s.replace(/^(c|user)\//i, '').split(/[/?#]/)[0].replace(/^@/, '').replace(/\s+/g, '');
  return HANDLE.test(s) ? { handle: s } : null;
}

export function parseIsoDuration(iso?: string): number {
  const m = iso?.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0;
}

const squash = (s: string) => s.toLowerCase().replace(/vevo$/i, '').replace(NOT_WORD, '');

/** "Official Arctic Monkeys", "CHVRCHESVEVO" → the name people actually use. */
export const artistName = (s: string) => s.replace(/^official\s+|\s+official$|\s*vevo$|\s+-\s+topic$/gi, '').trim() || s;

/** Anything that is not an @, a link or a channel id is read as an artist's name. */
export function parseArtistName(raw: string): string | null {
  const s = (raw || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 60 || /^@|youtu\.?be|[<>]/i.test(s) || /^UC[\w-]{22}$/.test(s)) return null;
  return squash(s) ? s : null;
}

/**
 * True when an artist has died, or stopped and has not started again. Years come from Wikidata.
 * A band that got back together has a later start than its last end, so it counts as going.
 */
export function isPast(y: { died: number[]; ended: number[]; started: number[] }, thisYear: number): boolean {
  if (y.died.length) return true;
  const end = Math.max(0, ...y.ended);
  return end > 0 && end <= thisYear && Math.max(0, ...y.started) <= end;
}

/** The same name however it is typed: no accents, spaces, punctuation, "and" or leading "the". */
export const nameKey = (s: string) => squash(artistName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\sand\s/gi, ' ')).replace(/^the(?=.)/, '');

export type Found = { id: string; name: string; handle: string; subs: number; uploads: number; music: boolean; /** The artist's name on Wikidata, when it lists this channel. */ aka?: string };

/** One slip in a short name, two in a long one: a letter missed, added, swapped for another or in the wrong order. "Man Women Chainsaw", "Artic Monkeys". */
export function nearlySame(a: string, b: string): boolean {
  const allowed = Math.min(a.length, b.length) < 5 ? 0 : Math.min(a.length, b.length) < 9 ? 1 : 2;
  if (Math.abs(a.length - b.length) > allowed) return false;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last; last = row;
  }
  return last[b.length] <= allowed;
}

/** Goes straight to a channel only when one is clearly the artist. Otherwise offers a few to choose from. `guess` means none has the name as typed, so it was probably a slip. */
export function chooseChannel(typed: string, found: Found[]): { go: Found | null; maybe: Found[]; guess?: boolean } {
  const want = nameKey(typed);
  const all = Array.from(new Map(found.filter(f => f.uploads > 0 && !/- topic$/i.test(f.name)).map(f => [f.id, f] as const)).values())
    .sort((a, b) => Number(b.music) - Number(a.music) || b.subs - a.subs);
  const named = all.filter(f => nameKey(f.name) === want || (!!f.aka && nameKey(f.aka) === want));
  // A Vevo channel is the same artist's second home, so it is not a rival.
  const own = named.filter(f => !/vevo$/i.test(f.name));
  const same = own.length ? own : named;
  // Anyone can call a channel "K TRAP OFFICIAL". With hardly any subscribers and no Wikidata page, ask rather than assume.
  const known = (f: Found) => f.subs >= 1000 || !!f.aka;
  if (same[0]?.music && known(same[0]) && (!same[1]?.music || same[0].subs >= same[1].subs * 5)) return { go: same[0], maybe: [] };
  if (!same.length) {
    const handle = all.find(f => f.handle.toLowerCase() === '@' + typed.toLowerCase());
    if (handle?.music && known(handle)) return { go: handle, maybe: [] };
  }
  const near = all.filter(f => !named.includes(f) && f.music && want.length > 2 && nameKey(f.name).includes(want));
  if (!same.some(known) && !near.some(known)) {
    const close = all.filter(f => f.music && known(f) && [f.name, f.aka ?? ''].some(n => nearlySame(nameKey(n), want)));
    if (close.length) return { go: null, maybe: close.slice(0, 3), guess: true };
  }
  const maybe = [...same.filter(known), ...near.filter(known), ...same.filter(f => !known(f))];
  return { go: null, maybe: maybe.filter(f => f.subs >= 100 || !maybe.some(known)).slice(0, 4) };
}

/** "Artist - Song (Official Video) [4K]" → "Song". Falls back to the full title. */
/** "Paramore: Decode" → "Decode". Only when what comes before the colon is the artist. */
export function dropName(s: string, artist: string): string {
  const m = s.match(/^([^:]{2,60}):\s*(\S.*)$/);
  return m && nameKey(m[1]) === nameKey(artist) ? m[2] : s;
}

export function songName(title: string, artist: string): string {
  const tag = /official|video|audio|lyric|visuali[sz]er|4k|\bhd\b|remaster|\bmv\b/i;
  let s = title
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/[([{]([^)\]}]*)[)\]}]/g, (all, inner) => (tag.test(inner) ? ' ' : all))
    .replace(/^\s*\[[^\]]+\]\s*(?=\S)/, '')
    // Hashtags at the end are labels. In the middle of a sentence they are words, so only the # goes. "#19" is a song.
    .replace(/(\s*#(?!\d+(?!\S))\S+)+\s*$/, ' ')
    .replace(/#(?!\d+(?!\S))/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  s = dropName(s, artist);
  // "Artist 'Song' Special Video" is how much of K-pop titles its videos.
  const japanese = s.match(/[「『]([^」』]{2,60})[」』]/);
  if (japanese) return japanese[1].trim();
  const quoted = s.match(/^((?:[^'‘"“]|\S['‘"“])*?)(?:^|[\s(])['‘"“](.{2,60}?)['’"”](?=[\s,.!?)\]|]|$)/);
  if (quoted && !/\s[-–—|]\s/.test(quoted[1])) return quoted[2].trim();
  const parts = s.split(/\s+[-–—|:]\s+/);
  const a = squash(artistName(artist));
  if (parts.length > 1 && a) {
    const rest = parts.filter((p, i) => {
      const x = squash(p);
      if (!x) return false;
      if (i === 0 && (x.startsWith(a) || a.startsWith(x))) return false;
      return !(x === a || /^(official|lyric|music)?\s*(video|audio|visuali[sz]er|lyrics?)$/i.test(p));
    });
    if (rest.length) s = rest[0];
    // A dash inside brackets splits them. Put the closing one back.
    if (/\([^)]*$/.test(s)) s += ')';
  }
  s = s.replace(/^["'“‘](.+)["'”’]$/, '$1').trim();
  // A title made only of hashtags still says something without the hashes.
  return s || title.replace(/[#\u200b-\u200f\ufeff]/g, '').trim() || title.trim();
}

// Only warm or funny comments go on screen. When unsure, leave it out.
const NOT_HERE = new RegExp(
  '\\b(' + [
    'fuck\\w*', 'shit\\w*', 'bitch\\w*', 'cunt\\w*', 'dick\\w*', 'cock', 'pussy', 'ass', 'asshole', 'whore', 'slut', 'nigg\\w*', 'fag\\w*',
    'retard\\w*', 'rape\\w*', 'sex\\w*', 'porn\\w*', 'nude\\w*', 'horny', 'hate\\w*', 'worst', 'trash', 'garbage', 'awful', 'terrible', 'horrible',
    'boring', 'overrated', 'sucks?', 'flop\\w*', 'mid', 'cringe', 'ugly', 'fat', 'disappoint\\w*', 'sellout', 'fell off', 'kill\\w*', 'die[ds]?',
    'dying', 'dead', 'death', 'rip', 'r\\.i\\.p', 'suicid\\w*', 'funeral', 'cancer', 'passed away', 'miss you', 'depress\\w*', 'overdose\\w*',
    'grief', 'pain\\w*', 'suffer\\w*', 'cry\\w*', 'cried', 'divorc\\w*', 'abus\\w*', 'drugs?', 'trump', 'biden', 'israel\\w*', 'palestin\\w*', 'gaza', 'ukrain\\w*',
    'russia\\w*', 'war', 'nazi\\w*', 'hitler', 'terror\\w*', 'religio\\w*', 'allah', 'satan\\w*', 'jew\\w*', 'muslim\\w*', 'racis\\w*',
    'subscribe', 'my channel', 'check out my', 'follow me', 'whatsapp', 'telegram', 'crypto', 'bitcoin', 'first', 'who.?s (here|listening|watching)',
    'like if', 'feck\\w*', 'damn\\w*', 'badass', '(get|got|was|were|so|being) high', 'weed', 'drunk', 'dislikes?', 'hot girl', 'female', 'unpopular opinion',
    '(better|harder|bigger) than', 'kids? these days', 'real music', 'embarrass\\w*', 'ashamed', 'sad', 'alcohol', 'acid', 'wtf', 'stfu', 'hell', 'hot body', 'sexy',
    'anyone (here|else|in|listening)',
    // Grief is real, and this is not the place for it.
    'rest(ing)? (in|easy)', 'rest well', 'heaven (gained|has|got)', '(up )?in heaven', 'fly high', 'gone (but|too)', 'loving memory', 'no longer with us', 'passed', 'passing',
    'lost (him|her|them|my|our|a (big |great |true )?(star|legend|icon))', 'my late \\w+', 'with the angels', 'mourn\\w*', 'heartbroken',
    // Nobody's weight, body or face is up for discussion, even as a joke or with "love" in front of it.
    'weigh\\w*', 'overweight', 'underweight', 'heavier than (she|he|her|him|them|they)', 'skinny', 'skinnier', 'thin', 'thinner', 'chubby', 'obes\\w*', 'fatt\\w*',
    'skeleton', 'skin and bones?', 'anorexi\\w*', 'bulimi\\w*', 'starv\\w*', 'malnourish\\w*', 'diet\\w*', 'eat (something|a (burger|sandwich|meal))', 'feed (her|him|them)',
    '(her|his|their|your) (body|figure|belly|waist|thighs?|legs|nose|chin|forehead)', 'teeth', 'boobs?', 'tits?', 'breasts?', 'butt', 'booty', 'botox', 'surgery', 'nose job',
    // Nor is what an artist went through.
    'addict', 'addiction', 'junkie', 'crackhead', 'heroin', 'cocaine', 'rehab', 'mental(ly)? (health|ill\\w*)', 'what (she|he|they) (would|could)( ha|.)?ve (done|been|become)',
    'motherf\\w*', 'fu?c?\\*+\\w*', 'kkk', 'whoop(ed|ing)', 'ain.?t it',
  ].join('|') + ')\\b', 'i');

export function commentScore(text: string, likes: number): number {
  const t = text.trim();
  if (t.length < 14 || t.length > 170) return -1;
  if (NOT_HERE.test(t) || /https?:|www\.|\d+:\d\d|@\w/.test(t)) return -1;
  if ((t.match(/\n/g) ?? []).length > 4) return -1;
  // Mostly emoji is a nice feeling, not a readable joke.
  if ((t.match(LETTER) ?? []).length < t.length * 0.5) return -1;
  let s = Math.log10(Math.max(1, likes)) * 1.2;
  if (/😂|🤣|😭|💀|\blol\b|\blmao\b|haha/i.test(t)) s += 3;
  if (/\b(me|nobody|no one|my (mum|mom|dad|nan|gran\w*|cat|dog|boss|wife|husband|neighbou?rs?|kids?|teacher|therapist))\b/i.test(t)) s += 2.2;
  if (/\b(imagine|pov|legend says|plot twist|petition|somebody|someone (stop|tell|give)|illegal|sued|arrested|accidentally|pretend\w*)\b/i.test(t)) s += 2;
  if (/^\*|\b(him|her|them|me|nobody):/i.test(t)) s += 0.8;
  if (/\b(born in 1[0-8]\d\d|granny|grandma|grandad|[5-9]\d[- ]years?[- ]old|like a kid again|shark)\b/i.test(t)) s += 3;
  // Quoted lyrics and "a game brought me here" are common, and not that funny.
  if (/["“”]/.test(t)) s -= 1.5;
  if (/(brought|sent) me here|algorithm/i.test(t)) s -= 1.5;
  if (/\b(love|obsessed|banger|goosebumps|masterpiece|genius|iconic|legend\w*|perfect|best)\b/i.test(t)) s += 0.8;
  if (t.length < 90) s += 0.8;
  return s;
}

/** Never two in a row from the same video if there is another to show: fans of one video tend to make the same joke. */
export function mixComments<T extends { videoId: string }>(list: T[]): T[] {
  const left = [...list], out: T[] = [];
  while (left.length) {
    const last = out[out.length - 1]?.videoId, counts = new Map<string, number>();
    left.forEach(c => counts.set(c.videoId, (counts.get(c.videoId) ?? 0) + 1));
    // The best one from another video, unless one video has so many left that it has to go now.
    const crowded = left.findIndex(c => c.videoId !== last && (counts.get(c.videoId) ?? 0) * 2 > left.length);
    const other = crowded >= 0 ? crowded : left.findIndex(c => c.videoId !== last);
    out.push(...left.splice(Math.max(0, other), 1));
  }
  return out;
}

export function pickComments(raw: RawComment[], songs: Map<string, string>, max = 12): SurfComment[] {
  const seen = new Set<string>();
  const perVideo = new Map<string, number>();
  return raw
    .filter(c => !c.byOwner)
    .map(c => ({ c, s: commentScore(c.text, c.likes) }))
    .filter(x => x.s >= 1.5)
    .sort((a, b) => b.s - a.s)
    .filter(({ c }) => {
      const key = squash(c.text).slice(0, 40);
      const n = perVideo.get(c.videoId) ?? 0;
      if (seen.has(key) || n >= 3) return false;
      seen.add(key);
      perVideo.set(c.videoId, n + 1);
      return true;
    })
    .slice(0, max)
    .map(({ c }) => ({ text: c.text.trim(), likes: c.likes, videoId: c.videoId, song: songs.get(c.videoId) ?? '' }));
}

/** Upload counts per week, oldest first. The last entry is the current week. */
export function weeklyPattern(videos: SurfVideo[], now: number): { video: number[]; short: number[]; live: number[] } {
  const rows = { video: Array(WEEKS).fill(0), short: Array(WEEKS).fill(0), live: Array(WEEKS).fill(0) };
  for (const v of videos) {
    const ago = Math.floor((now - Date.parse(v.at)) / (7 * DAY));
    if (ago >= 0 && ago < WEEKS) rows[v.kind][WEEKS - 1 - ago]++;
  }
  return rows;
}

function trophies(all: SurfVideo[], hits: SurfVideo[], now: number): Trophy[] {
  const out: Trophy[] = [];
  const used = new Set<string>();
  const give = (key: string, name: string, line: (v: SurfVideo) => string, ranked: SurfVideo[]) => {
    const v = ranked.find(x => !used.has(x.id));
    if (!v) return;
    used.add(v.id);
    out.push({ key, name, line: line(v), video: v });
  };
  const floor = Math.max(500, (hits[0]?.views ?? 0) * 0.002);
  const real = all.filter(v => v.views >= floor);
  const rate = (n: number | null, v: SurfVideo) => (n ?? 0) / v.views;
  const age = (v: SurfVideo) => (now - Date.parse(v.at)) / DAY;

  give('big', 'most watched', () => 'the most views on their channel', hits);
  give('loved', 'most loved', () => 'the one people are most likely to like',
    real.filter(v => v.likes).sort((a, b) => rate(b.likes, b) - rate(a.likes, a)));
  give('chat', 'most talked about', () => 'the one people are most likely to comment on',
    real.filter(v => v.comments).sort((a, b) => rate(b.comments, b) - rate(a.comments, a)));
  give('short', 'top short', () => 'their most watched short video',
    all.filter(v => v.kind === 'short').sort((a, b) => b.views - a.views));
  give('new', 'best new video', () => 'most views from the last 12 months',
    all.filter(v => age(v) <= 365).sort((a, b) => b.views - a.views));
  give('old', 'best oldie', v => `from ${v.at.slice(0, 4)}, and still one of their biggest`,
    hits.filter(v => age(v) > 4 * 365).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
  return out;
}

/** A performance, not a song with "live" in its name, such as "You Only Live Once" or "Live Forever". */
export function isLive(title: string): boolean {
  if (/\bsession\b|\btiny desk\b|\bconcert\b/i.test(title)) return true;
  // In brackets it has to open or close them: "(Live BRITs Performance)" and "(Tour Live)", but not "(You Only Live Once demo)".
  return /[([]\s*live\b(?!\s+(forever|your|my|and|like|while|for)\b)/i.test(title)
    || (/\blive\s*[)\]]/i.test(title) && !/\b(long|i|you|we|they|to|who|and)\s+live\s*[)\]]/i.test(title))
    || /\blive\s+(at|from|@|sessions?|performances?|versions?|sets?|videos?|acoustic|concert|lounge|stream|viewing|show|recording)(?!\w)/i.test(title)
    || /\blive\s+(in|on)\s+(?!(the (moment|dream|edge)|my|me|your|you|a|an|this|it|love|peace|fear|forever)\b)\S/i.test(title)
    || /\b(rooftop|acoustic|tour|performed|performing|performance|playing|plays)\s+live\b/i.test(title)
    || (/\S\s+live\s*$/i.test(title) && !/\b(long|i|you|we|they|to|who|and)\s+live\s*$/i.test(title));
}

/**
 * Reads the format from the title alone: descriptions list tour dates and "live" links that would mislabel a video.
 * Anything the title does not name is left out rather than guessed.
 */
export function formatOf(v: SurfVideo, artist = ''): FanFormat | null {
  if (v.kind === 'short') return null;
  // The name comes out first. "BTS" also means behind the scenes, and there is a band called Live.
  const name = artist.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const title = name ? v.title.replace(new RegExp(`(^|[^\\w])${name}(?!\\w)`, 'gi'), '$1') : v.title;
  if (/\b(teaser|trailer|preview|coming soon)\b/i.test(title)) return null; // an advert for a video, not the video
  const live = isLive(title);
  if (!live && /\bofficial\s+((hd|hq|4k|uhd|remaster(ed)?|restored)\s+)*(music\s+)?video\b/i.test(title)) return 'omv';
  if (/\bvlogs?\b/i.test(title)) return 'vlog';
  if (/\b(dance practice|choreography|dance (performance|video|break|cover))\b/i.test(title)) return 'dance';
  if (/\b(stage ?cam|fan ?cam)\b/i.test(title)) return 'live';
  if (/\bsketch\b/i.test(title)) return 'bts'; // K-pop's word for a film of the day behind the scenes
  if (/\breact(s|ing|ions?)?\b/i.test(title)) return 'reaction';
  if (/\bofficial m\/?v\b/i.test(title)) return 'omv';
  // A length over 90 seconds is passed on purpose: Shorts are already known from YouTube's own list.
  const f = classifyUploadFormat({ id: v.id, title: live ? title : title.replace(/\blive\b/gi, ''), publishedAt: v.at, viewCount: v.views, durationSec: Math.max(91, v.dur) } as Parameters<typeof classifyUploadFormat>[0]);
  if (f !== 'longform' && f !== 'short') return f;
  if (/[([][^)\]]*\bcover\b[^)\]]*[)\]]|\bcovers\b/i.test(title)) return 'cover';
  return live ? 'live' : null; // a long stream can be a chat, so the title has to say it is a performance
}

/** "[BANGTAN BOMB] ..." The tag an artist puts at the front of a regular show. */
const seriesTag = (title: string) => (title.match(/^\s*\[([^\]]{3,24})\]/)?.[1] ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Which formats get the most likes per view. The middle video of each format counts, so one hit cannot carry it.
 * Shorts stay out: YouTube counts their views differently, so the rates do not compare.
 */
function formatLove(all: SurfVideo[], artist: string) {
  const groups = new Map<string, SurfVideo[]>();
  for (const v of all) {
    if (!v.likes || v.views < 500 || v.kind === 'short') continue;
    const f = formatOf(v, artist), tag = f ? '' : seriesTag(v.title);
    const key = f ?? (tag && !/\b(teaser|trailer|preview|official|notice)\b|^(eng|sub|mv|m\/v|4k)/.test(tag) ? `series:${tag}` : '');
    if (key) groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  const per = (v: SurfVideo) => (v.likes ?? 0) / v.views * 1000;
  const rows: FormatLove[] = Array.from(groups.entries()).filter(([, vs]) => vs.length >= 3).map(([group, vs]) => {
    const r = vs.map(per).sort((a, b) => a - b), m = r.length >> 1;
    const own = group.startsWith('series:');
    return {
      key: (own ? 'series' : group) as FanFormat, ...(own ? { label: group.slice(7) } : {}),
      count: vs.length, per1000: r.length % 2 ? r[m] : (r[m - 1] + r[m]) / 2, best: [...vs].sort((a, b) => b.views - a.views)[0],
    };
  }).sort((a, b) => b.per1000 - a.per1000);
  // Music videos sit out so the others get a look in. With only one other type there is no contest, so they step back in.
  const others = rows.filter(r => r.key !== 'omv');
  return { rows: others.length > 1 ? others.slice(0, 4) : others.length ? rows : [], video: rows.find(r => r.key === 'omv')?.per1000 ?? null };
}

/**
 * Best practice from YouTube's own artist guide at artists.youtube/resources, read December 2026.
 * Each sticker is something the guide recommends and the public API can actually show.
 */
const GUIDE = 'https://artists.youtube/resources/';

function stickers(ch: SurfChannel, recent: SurfVideo[], now: number): Sticker[] {
  const within = (days: number) => recent.filter(v => now - Date.parse(v.at) <= days * DAY);
  const last90 = within(90);
  const last10 = recent.filter(v => v.kind !== 'short').slice(0, 10);
  const linked = last10.filter(v => v.hasLinks).length;
  const shortWeeks = new Set(within(28).filter(v => v.kind === 'short').map(v => Math.floor((now - Date.parse(v.at)) / (7 * DAY)))).size;
  const s = (key: string, name: string, page: string, got: boolean, yes: string, no: string): Sticker =>
    ({ key, name, got, line: got ? yes : no, guide: `${GUIDE}${page}/` });
  return [
    s('fresh', 'fresh', 'post-release-strategy', within(30).some(v => v.kind !== 'short'),
      'a proper video in the last 30 days. youtube says every few weeks. look at you.',
      'youtube suggests a longer video every few weeks. live take, lyric video, demo, vlog. it all counts.'),
    s('shorts', 'shorty', 'shorts-for-artists', shortWeeks >= 3,
      'shorts most weeks this month. that’s the rhythm youtube suggests.',
      'try one short a week to start. use your official song from the audio picker, and link the full video as the related video.'),
    s('mix', 'mixtape', 'release-day-strategy', new Set(last90.map(v => v.kind)).size > 1,
      'more than one format in the last 90 days. exactly how youtube plans a release.',
      'give each song a few outfits. a video, a couple of shorts, a live one. spread them out, don’t drop them all at once.'),
    s('trailer', 'doorbell', 'channel-optimization', ch.hasTrailer,
      'there’s a video greeting new visitors at the top of your channel. very polite.',
      'pick a spotlight video for new visitors, and a different one for subscribers. your biggest tune is a perfectly good hello.'),
    s('playlists', 'dj', 'channel-optimization', ch.playlists >= 3,
      `${ch.playlists >= 50 ? '50 or more' : ch.playlists} playlists. you’re doing the queueing for people.`,
      'make playlists by era, by album, by mood. then put the best ones at the top of your channel.'),
    s('links', 'signpost', 'channel-optimization', last10.length > 0 && linked >= last10.length / 2,
      'most of your recent videos have links in the description. now give your old hits the same treatment.',
      'put tickets, music and merch links in the first line of your descriptions. refresh the old hits too.'),
    s('about', 'hello', 'channel-optimization', ch.hasAbout,
      'your bio’s filled in. keep the first line current, it’s the bit everyone sees.',
      'write a bio that sounds like you, not an encyclopedia. first line: whatever’s happening right now.'),
    s('banner', 'billboard', 'channel-optimization', ch.hasBanner,
      'banner’s up. swap it for every record, tour and t-shirt. it’s a free billboard.',
      'pop your new record or tour on the banner. it’s a free billboard.'),
  ];
}

/** What the title is worked out from. All of it is in a saved copy, so new jokes reach every artist without asking YouTube again. */
type Told = { channel: Pick<SurfChannel, 'id' | 'subs' | 'past'>; hits: SurfVideo[]; share: number | null; quiet: number | null; weeks: ReturnType<typeof weeklyPattern>; shorts: { top: SurfVideo[] }; at: string };

/**
 * The title on the card people share. Cheeky, never cruel, and always true of the channel.
 * The age jokes are about the fans. Someone who has died or stopped is a legend, and that is all.
 * An artist keeps the same one while their channel stays the same, because it is picked by their id.
 */
export function archetype(d: Told): { name: string; line: string } {
  if (d.channel.past) return { name: 'a legend', line: 'still being played, all these years later' };
  const one = (...all: [string, string][]) => { const [name, line] = all[Array.from(d.channel.id).reduce((a, x) => a + x.charCodeAt(0), 0) % all.length]; return { name, line }; };
  const now = Date.parse(d.at), years = (v: SurfVideo) => Math.floor((now - Date.parse(v.at)) / (365.25 * DAY));
  const top = d.hits[0], five = d.hits.slice(0, 5), ages = five.map(years).sort((a, b) => a - b), middle = ages[Math.floor(ages.length / 2)] ?? 0;
  const posts = d.weeks.video.map((n, i) => n + d.weeks.short[i] + d.weeks.live[i]), total = posts.reduce((a, b) => a + b, 0);
  const active = (d.quiet ?? 999) <= 21 && posts.filter(Boolean).length >= 8;
  if (d.quiet !== null && d.quiet > 365) return one(['left us on read', `${d.quiet.toLocaleString('en-GB')} days since a video. we’re fine. totally fine.`]);
  if (d.quiet !== null && d.quiet > 90) return one(['gen zzz', `no new video for ${d.quiet} days. shh, they’re napping.`], ['gen zzz', `asleep for ${d.quiet} days. wake them gently.`]);
  if (top && (d.shorts?.top[0]?.views ?? 0) > top.views) return one(['doomscroll royalty', 'you came for one short. that was an hour ago.']);
  if (total >= 48) return one(['chronically online', `${total} posts in ${WEEKS} weeks. somebody hide their phone.`]);
  if (d.share !== null && d.share >= .35) return one(['a walking earworm', 'one song did this. you’re humming it now.']);
  if (middle >= 14 && active) return one(['unc with aura', 'old enough to know better. posting like a teenager.']);
  if (middle >= 14) return one(
    ['unc approved', `their biggest video is ${years(top)}. stretch before you dance.`],
    ['boomer approved', 'your nan knows every word. ask her.'],
  );
  if (middle >= 10) return one(
    ['millennial royalty', 'side partings and skinny jeans welcome.'],
    ['peak millennial', `their biggest video is ${years(top)}. yes, really. sorry.`],
  );
  if (active) return one(['major aura', 'always posting, never missing. +1,000 aura.'], ['major aura', 'still posting. still got it. +1,000 aura.']);
  if (five.length === 5 && five[4].views > top.views * .4) return one(['no skips', 'good luck picking a favourite.']);
  if (ages.filter(a => a < 3).length >= 3) return one(['let them cook', 'the new ones are the big ones. nobody interrupt.']);
  if (d.channel.subs !== null && d.channel.subs < 150_000) return one(['before it was cool', 'you were here early. never let anyone forget it.']);
  return one(['main character', 'the rest of us are just extras.']);
}

export function buildSurf(ch: SurfChannel, recent: SurfVideo[], popular: SurfVideo[], comments: SurfComment[], now: number, oldest: SurfVideo | null = null) {
  const byId = new Map<string, SurfVideo>();
  for (const v of [...popular, ...recent]) byId.set(v.id, v);
  const all = Array.from(byId.values()).filter(v => Date.parse(v.at) <= now);
  const ordered = recent.filter(v => Date.parse(v.at) <= now).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const ranked = [...all].sort((a, b) => b.views - a.views);
  const long = ranked.filter(v => v.kind !== 'short');
  const hits = (long.length >= 3 ? long : ranked).slice(0, 10);
  const last = ordered[0] ?? null;
  const quiet = last ? Math.max(0, Math.floor((now - Date.parse(last.at)) / DAY)) : null;
  // A top video can out-count its channel total when YouTube's two counters are out of step.
  const raw = hits[0] && ch.views > 0 ? hits[0].views / ch.views : null;
  const share = raw !== null && raw <= 1 ? raw : null;
  const weeks = weeklyPattern(ordered, now);
  const told = {
    channel: ch,
    hits,
    share,
    trophies: trophies(all, hits, now),
    love: formatLove(all, ch.name),
    shorts: {
      top: ranked.filter(v => v.kind === 'short').slice(0, 5),
      month: ordered.filter(v => v.kind === 'short' && now - Date.parse(v.at) <= 28 * DAY).length,
    },
    weeks,
    last,
    /** The oldest video still on the channel, once it is old enough to be a trip back in time. */
    first: oldest && oldest.id !== last?.id && now - Date.parse(oldest.at) >= 365 * DAY ? oldest : null,
    quiet,
    comments,
    stickers: stickers(ch, ordered, now),
    at: new Date(now).toISOString(),
  };
  return { ...told, type: archetype(told) };
}

export type SurfResult = ReturnType<typeof buildSurf>;
