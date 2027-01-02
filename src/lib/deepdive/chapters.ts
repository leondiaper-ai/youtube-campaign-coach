/**
 * The walk through the channel. The order a person would take: arrive, look around, ask how the last record went,
 * see what's strong, see what's missing, look at the Shorts, listen to the fans. Each stop shows one thing,
 * says what it means, and gives the next move.
 */
import { leadOf, releaseOf } from './agree';
import { cap, DAY, dateKey, day, days, FORMAT_NAME, list, liveFits, median, month, plural, short, t, thingOf, words, type Analysis } from './analyse';
import { guideLink, PRACTICE, type PracticeKey } from './practice';
import { readable } from './tongue';
import type { Extras } from './story';
import type { Answers, ChannelRead, Clip, Era, Move, Next, Slide, StageCheck } from './types';
import type { World } from './world';
import { commentScore } from '../surf';

type Ctx = { read: ChannelRead; A: Analysis; era: Era; E: Extras; W: World; ans: Answers; stages: StageCheck[]; moves: Move[] };
const year = (iso: string) => dateKey(iso).slice(0, 4);
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);

const WHEN: Record<Move['effort'], Next['when']> = { 'This week': 0, 'Nothing new to film': 1, 'Uses what you have': 2, 'Needs a small shoot': 4, 'For the next release': 'release' };
export function next(m: Omit<Next, 'guide' | 'link' | 'when' | 'why' | 'score' | 'start'> & { why?: string; score?: number; when?: Next['when']; start?: string }): Next {
  return { why: '', score: 3, start: '', when: WHEN[m.effort], ...m, guide: PRACTICE[m.practice as PracticeKey].line, link: guideLink(m.practice) };
}

/* ── What a Short is, from its caption ───────────────────────────── */

export type ShortKind = 'cover' | 'guest' | 'live' | 'news' | 'making' | 'song' | 'off';
const OUTLET = /@?(bbc\w*|spotify|colou?rs\w*|brits?|youtube\w*|npr\w*|triplej|kexp\w*|saturdaynightlive|vevo\w*|apple\w*|amazon\w*|mtv\w*|later\w*|jools\w*|glastonbury\w*|mobo\w*|grammys?|\w*fest\w*|\w*radio\w*|\w*records?)\b/gi;
const STAGE = /\blive\b(?! (?:your|my|life|for))|festival|\bfest\b|glastonbury|primavera|pukkelpop|coachella|lollapalooza|roskilde|fuji ?rock|reading (?:&|and) leeds|on ?stage|\btour diary\b|\bcrowd\b|\bset\b|\d{1,2}[./]\d{1,2}[./]\d{2,4}/i;
const TELLS = /out now|out today|out everywhere|pre-?save|pre-?order|on sale|tickets?|announc|tour dates|tracklist|coming soon|out (?:this|on|next) |\bout (?:\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|available (?:now|at)|link in bio|new (?:album|single|ep|record)\b|weeks? until/i;
export function kindOfShort(c: Clip, artist: string): ShortKind {
  const name = artist.replace(/[^\w ]/g, '.'), s = c.title.replace(new RegExp(name, 'gi'), ' ').replace(new RegExp(`@?${artist.replace(/\W/g, '')}\\w*`, 'gi'), ' ');
  if (/\bcover(?:s|ed|ing)?\b/i.test(s)) return 'cover';
  if (/\blive (?:at|from|in|room|lounge|session|on)\b/i.test(s)) return 'live';
  if (TELLS.test(s)) return 'news';
  if (/@\w{3,}/.test(s.replace(OUTLET, ' ')) || /\b(?:with|featuring|feat\.?|alongside)\s+(?:the legendary\s+)?[A-Z]\w+/.test(s.replace(/#\S+/g, '').replace(OUTLET, ' '))) return 'guest';
  if (STAGE.test(s) || (c.song && /\bat (?:the )?[a-z]{3,}/i.test(s))) return 'live';
  if (/behind the scenes|\bbts\b|studio|rehears|making of|recording|soundcheck|backstage|on set\b|demo\b/i.test(s)) return 'making';
  return c.song ? 'song' : 'off';
}
const KIND: Record<ShortKind, { name: string; many: string; make: string; head: string; practice: PracticeKey }> = {
  cover: { name: 'Covers', many: 'covers', make: 'Pick two songs people would never guess. One take each.', head: 'Do another cover', practice: 'covers' },
  guest: { name: 'With someone else', many: 'Shorts with someone else in them', make: 'Look at who’s around in the next month: support acts, guests, friends. Film one thing with each, and tag them.', head: 'Bring someone in', practice: 'collab' },
  live: { name: 'On stage', many: 'live clips', make: 'One song, one moment, the crowd in shot. Put the song name on it and link the full version.', head: 'Keep filming the shows', practice: 'tour' },
  news: { name: 'Announcements', many: 'announcements', make: 'Say the news over something worth watching: a clip of the song, a room, a face.', head: 'Make the news watchable', practice: 'more' },
  making: { name: 'Behind the scenes', many: 'behind-the-scenes clips', make: 'One thing being made in each: a part, a take, a mistake.', head: 'Stay in the studio', practice: 'formats' },
  song: { name: 'Clips of the songs', many: 'song clips', make: 'Take the best ten seconds of the next song and link the full video.', head: 'Cut the next song', practice: 'related' },
  off: { name: 'Off stage', many: 'off-stage Shorts', make: 'Same people, same tone, no release to sell. Two this month.', head: 'More of just them', practice: 'more' },
};

/* ── 1. The channel today ────────────────────────────────────────── */

/** How the place feels, from what's on the shelves this past year, and whether anyone's in. */
export function feelOf({ A, W, read }: Pick<Ctx, 'A' | 'W' | 'read'>) {
  const yr = A.clips.filter(c => A.now - t(c.at) < 365 * DAY), xs = yr.length >= 8 ? yr : A.clips.slice(-20), n = xs.length;
  const long = xs.filter(c => !c.short), sh = xs.filter(c => c.short), kinds = sh.map(c => kindOfShort(c, read.channel.name));
  const share = (k: number) => k / Math.max(1, n), kc = (k: ShortKind) => kinds.filter(q => q === k).length;
  const stage = share(long.filter(c => c.fmt === 'live').length + kc('live')), shop = long.filter(c => ['omv', 'lyric', 'visualiser', 'audio'].includes(c.fmt)).length;
  const q = A.quietAll ?? 0, half = A.clips.filter(c => A.now - t(c.at) < 90 * DAY).length, prior = A.clips.filter(c => { const d = A.now - t(c.at); return d >= 90 * DAY && d < 180 * DAY; }).length;
  // What it's mostly made of. If two things share it, say both.
  const mixOf = ([['gig', stage], ['board', share(kc('news'))], ['roll', share(kc('off') + kc('making') + kc('guest') + kc('song'))], ['shop', share(shop)]] as ['gig' | 'board' | 'roll' | 'shop', number][]).sort((p, q) => q[1] - p[1]);
  const type = W.things.filter(x => x.kind !== 'word').length >= 2 ? 'place' : mixOf[0][0], two = type !== 'place' && mixOf[1][1] >= mixOf[0][1] * 0.6 && mixOf[1][1] >= 0.2 ? mixOf[1][0] : null;
  const CALL = { gig: 'gig', board: 'noticeboard', roll: 'camera roll', shop: 'record shop' };
  const T = {
    gig: ['It feels like being at the gig.', `No one’s been on for ${days(q)}.`, 'You know what this act is from the first screen.', 'The show is on'],
    board: ['It feels like a noticeboard.', `Nothing new pinned up for ${days(q)}.`, 'Lots of dates and news. Less to stay for.', 'The news is current'],
    roll: ['It feels like their camera roll.', `The last picture was ${days(q)} ago.`, 'It’s personal. You meet the people before the songs.', 'It’s all still going up'],
    shop: ['It feels like a record shop.', `No new stock for ${days(q)}.`, 'The songs are all here. The people who made them are harder to find.', 'New stock is coming in'],
    place: ['It feels like somewhere.', `Nobody’s been in for ${days(q)}.`, 'It has its own names and regulars. Not many channels do.', 'Somebody’s home'],
  }[type];
  const opens = two ? `Part ${CALL[type as 'gig']}, part ${CALL[two]}.` : T[0];
  const state = q > 30 ? T[1] : (A.quietLong ?? 0) > 60 && sh.length ? `Shorts are keeping it open.` : prior >= 8 && half <= prior / 2 ? 'It’s starting to slow down.' : `${T[3]}.`;
  return { type, head: `${opens}\n${state}`, means: two ? `${two === 'shop' || type === 'shop' ? 'The songs and the people are both here. Someone new has to find the way between them.' : 'Two good rooms. Not much joining them up.'}` : T[2], n, long: long.length, shorts: sh.length, whole: yr.length >= 8 };
}

export function today(x: Ctx): Slide {
  const { A, read, era } = x, f = feelOf(x), ch = read.channel;
  const last = A.last!, since = ch.since ? year(ch.since) : year(A.clips[0].at);
  const stats = [
    ...(ch.subs ? [{ n: short(ch.subs), label: 'subscribers' }] : []),
    { n: A.long.length.toLocaleString('en-GB'), label: 'full-length videos' }, { n: A.shorts.length.toLocaleString('en-GB'), label: 'Shorts' },
    { n: A.quietAll === 0 ? 'Today' : A.quietAll === 1 ? 'Yesterday' : `${A.quietAll} days`, label: A.quietAll! > 1 ? 'since the last upload' : 'the last upload' },
  ];
  // The front page as it looks right now: newest first.
  // An album landing in one day would fill it with the same sleeve, so two from any day.
  const perDay = new Map<string, number>(), wall = [...A.clips].reverse().filter(c => { const k = dateKey(c.at), n = (perDay.get(k) ?? 0) + 1; perDay.set(k, n); return n <= 2; }).slice(0, 24);
  // The same video and the same release as the mock-up of the page. With nothing recent out, the banner points forward instead.
  const R = releaseOf(A, era, x.ans), front = R ? leadOf(A, era) : by(era.clips.filter(c => !c.short && c.fmt !== 'trailer'))[0] ?? leadOf(A, era), name = R?.name ?? front.label, old = !R;
  return {
    id: 'today', scene: 'today', art: last.id,
    say: { kicker: 'The channel today', head: f.head },
    data: { views: short(ch.views), since, stats, wall: wall.map(c => ({ id: c.id, short: c.short, when: day(c.at) })), note: 'Recent uploads, newest first.' },
    next: next({
      key: 'front', title: old ? 'Show new visitors the best one first' : 'Make the front page say what’s on now', effort: 'This week', practice: 'spotlight', clips: [front.id], score: 3.4,
      do: `${ch.featured === front.id ? `${front.label} is already the top video` : ch.trailer ? `${front.label} should be the first video new visitors see. Check it is` : `Set ${front.label} as the video new visitors see first`}. ${old ? 'Put the next show or release on the banner.' : name === front.label ? 'Same song on the banner.' : `${name} on the banner.`}`,
      start: `Start with the front page.\nIt’s an afternoon.`,
    }),
  };
}

/* ── 2. The rhythm ───────────────────────────────────────────────── */

/** "ten weeks", "nine days". */
const spell = (d: number) => (d < 1.5 ? 'day' : d < 13 ? `${words(Math.round(d))} days` : d < 70 ? `${words(Math.round(d / 7))} weeks` : `${words(Math.round(d / 30.4))} months`);
/** The last twelve months as they happened: every upload, in the month it went up. The gaps are part of the picture. */
export function rhythmSlide(x: Ctx, said: boolean): Slide | null {
  const { A } = x, now = new Date(A.now), cols = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)));
  const from = A.now - 365 * DAY, xs = A.clips.filter(c => t(c.at) >= from), long = xs.filter(c => !c.short), sh = xs.filter(c => c.short), span = 365;
  if (xs.length < 3) return null;
  const months = cols.map((m, i) => {
    const to = i < 11 ? +cols[i + 1] : Infinity, mine = A.clips.filter(c => t(c.at) >= +m && t(c.at) < to), l = by(mine.filter(c => !c.short)), s = by(mine.filter(c => c.short));
    return { name: m.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }), n: mine.length, long: l.slice(0, 3).map(c => c.id), shorts: s.slice(0, 9).map(c => c.id) };
  });
  // An album landing in one day is one moment, so waits are counted between days and not between videos.
  const on = Array.from(new Set(long.map(c => dateKey(c.at)))).map(d => t(d)).sort((p, q) => p - q), stops = [Math.max(from, t(A.clips[0].at)), ...on, A.now], wait = Math.round(Math.max(...stops.slice(1).map((d, i) => (d - stops[i]) / DAY)));
  const ld = on.length ? span / on.length : 0, sd = sh.length ? span / sh.length : 0, empty = months.filter(m => !m.n).length, okL = !!ld && ld <= 32 && wait <= 60, okS = !!sd && sd <= 9;
  const head = okL && okS ? `${cap(plural(xs.length, 'upload'))} in a year.\nThat’s a proper rhythm.`
    : !long.length ? `${cap(plural(sh.length, 'Short'))} in a year.\nNo full-length videos.`
    : !sh.length ? `${cap(plural(long.length, 'full video'))} in a year.\nNo Shorts.`
    : sh.length >= long.length * 4 ? `${cap(plural(sh.length, 'Short'))} in a year.\n${cap(plural(long.length, 'full video'))}.`
    : empty >= 3 ? `${cap(words(empty))} of the last twelve\nmonths had nothing new.` : `${cap(plural(xs.length, 'upload'))} in a year.\nThe longest wait was ${spell(wait)}.`;
  return {
    id: 'rhythm', scene: 'rhythm', art: (long.length ? by(long) : by(sh))[0].id, say: { kicker: 'How often something goes up', head },
    data: { months, facts: [
      { big: ld ? `Every ${spell(ld)}` : 'None', label: 'a day with a full-length video', ask: 'YouTube says every few weeks', ok: !!ld && ld <= 32 },
      { big: sd ? `Every ${spell(sd)}` : 'None', label: 'a Short', ask: 'YouTube says one a week', ok: okS },
      { big: wait < 13 ? plural(wait, 'day') : `${Math.round(wait / 7)} weeks`, label: 'the longest wait for a full-length video', ask: 'Keep it under six weeks', ok: wait <= 42 },
    ] },
    next: said || (okL && okS) ? undefined : okL ? next({ key: 'pace', title: 'One Short a week, every week', do: 'Pick a day and keep to it. Cut the first four from videos already on the channel.', effort: 'Nothing new to film', practice: 'shorts', clips: [], score: 4 })
      : ld && ld <= 24 ? next({ key: 'pace', title: `No more ${words(Math.round(wait / 7))}-week gaps`, do: 'The pace is there, then it stops. Keep two finished videos back for the quiet weeks.', effort: 'Uses what you have', practice: 'longform', clips: [], score: 4.2 })
      : next({ key: 'pace', title: 'One full-length video every three weeks', do: `It doesn’t have to be a shoot. ${liveFits(A, x.ans) ? 'A lyric video, a live take or a visualiser' : 'A lyric video, a visualiser or how it was made'} all count.`, effort: 'Uses what you have', practice: 'longform', clips: [], score: 4.2 }),
  };
}

/* ── 6. Shorts ───────────────────────────────────────────────────── */

/** What people have watched most of, by kind. Only kinds with enough to be fair, best first. */
export function kindsOf(A: Analysis, artist: string): { k: ShortKind; many: string; name: string; mid: number; n: number }[] {
  const xs = recentShorts(A), groups = new Map<ShortKind, Clip[]>(); for (const c of xs) { const k = kindOfShort(c, artist); groups.set(k, [...(groups.get(k) ?? []), c]); }
  return xs.length < 12 ? [] : Array.from(groups.entries()).filter(([, v]) => v.length >= 3).map(([k, v]) => ({ k, many: KIND[k].many, name: KIND[k].name, n: v.length, mid: median(v.map(c => c.views)) })).sort((p, q) => q.mid - p.mid);
}
const recentShorts = (A: Analysis) => { const since = (d: number) => A.shorts.filter(c => A.now - t(c.at) < d * DAY && A.now - t(c.at) > 4 * DAY); return since(548).length >= 6 ? since(548) : since(730).length >= 5 ? since(730) : A.shorts; };

/** The four best, every recent one behind them as a skyline, and which kind to make more of. */
export function shortsSlide(x: Ctx, taken: boolean): Slide | null {
  const { A, moves, E, read } = x, xs = recentShorts(A); if (xs.length < 4) return null;
  const top = by(xs).slice(0, 4), typical = median(xs.map(c => c.views)), times = top[0].views / Math.max(1, typical);
  // "Olivia Dean - our cover of love me not" is labelled by who it's about, not who posted it.
  const name = (c: Clip) => {
    const own = c.label.toLowerCase() === A.artist.toLowerCase() ? c.title.replace(new RegExp(`^${A.artist.replace(/[^\w ]/g, '.')}\\s*[-–—:]*\\s*`, 'i'), '').replace(/[#@]\S+/g, '').replace(/[^\w\s'’&.,!?()-]/g, '').replace(/\s+/g, ' ').trim() : c.label, l = own.length > 3 ? own : c.label;
    return l.length > 44 ? `${l.slice(0, 42).trim()}…` : l;
  };
  const st = moves.find(m => m.key === 'standout'), back = moves.find(m => m.key === 'startshorts'), kinds = kindsOf(A, read.channel.name), b = kinds.find(k => k.k !== 'news'), low = kinds[kinds.length - 1], clear = b && low !== b && b.mid >= low.mid * 1.5;
  const full = top[0].song ? A.songs.get(top[0].song)?.versions.find(v => !v.short) : undefined, due = E.eraSongs.filter(s => s.versions.some(v => !v.short)).sort((p, q) => p.shorts.length - q.shorts.length).slice(0, 2).map(s => s.name);
  return {
    id: 'shorts', scene: 'shorts', art: top[0].id,
    say: {
      kicker: 'The Shorts', head: clear ? (b.mid >= low.mid * 2.2 && low.k !== 'live' ? `More ${b.many}.\nFewer ${low.many}.` : `${cap(b.many)}\ndo best here.`) : times >= 6 ? `One flew.\n${times >= 10 ? Math.round(times) : times.toFixed(1).replace(/\.0$/, '')} times a typical Short.` : `Steady.\nNo runaway yet.`,
      body: clear ? `${cap(b.many)}: ${short(b.mid)} typical. ${cap(low.many)}: ${short(low.mid)}.` : `The best has ${short(top[0].views)} views. A typical one gets ${short(typical)}.`,
    },
    data: { clips: top.map(c => ({ id: c.id, label: name(c), what: KIND[kindOfShort(c, read.channel.name)].name, views: short(c.views), when: month(c.at) })), bars: [...xs].sort((p, q) => t(p.at) - t(q.at)).slice(-60).map(c => ({ v: Math.max(0.02, Math.sqrt(c.views / top[0].views)), hit: top.some(q => q.id === c.id) })) },
    next: taken ? undefined : back ? next(back) : clear ? next({ key: 'kind', title: KIND[b.k].head, effort: b.k === 'song' || b.k === 'live' && (x.ans.have.includes('live') || x.ans.have.includes('archive')) ? 'Uses what you have' : 'Needs a small shoot', practice: KIND[b.k].practice, clips: [top[0].id], score: 4.4, when: 1, do: b.k === 'song' && due.length ? `The best ten seconds of ${list(due)}. Link each one to the full video.` : KIND[b.k].make, start: '' })
      : st && st.clips[0] === top[0].id && st.do.length < 130 ? next(st) : next({ key: 'link', title: full ? `Link ${name(top[0])} to the full song` : 'Give the best ones somewhere to go', effort: 'This week', practice: 'related', clips: [top[0].id], score: 4.6, do: full ? 'Set Related video on the four best. Then make a second clip like the top one.' : 'Set Related video on the four best. Then make a second one like the top one.', start: '' }),
  };
}

/* ── 7. What the fans are saying ─────────────────────────────────── */

/** What comes up most in the comments, counted by keyword. */
export function fanThemes(read: ChannelRead): { key: string; name: string; n: number; of: number }[] {
  const fans = read.remarks.filter(r => !r.byArtist); if (!readable(fans.map(r => r.text))) return [];
  return THEMES.map(h => ({ key: h.key, name: h.name, n: fans.filter(r => h.test.test(r.text)).length, of: fans.length })).filter(h => h.n >= 5).sort((p, q) => q.n - p.n);
}
const THEMES: { key: string; name: string; test: RegExp; title: string; do: (s: string) => string; practice: PracticeKey; effort: Move['effort'] }[] = [
  { key: 'voice', name: 'the voice', test: /\b(voice|vocals?|singing|singer|sings?|her tone|his tone)\b/i, title: 'Take a song down to the voice', do: s => `${s}, one take, filmed close.`, practice: 'formats', effort: 'Needs a small shoot' },
  { key: 'words', name: 'the words', test: /\b(lyrics?|words|lines?|verse|poet\w*|writing|wrote)\b/i, title: 'Put the words on screen', do: s => `The line people quote most from ${s}, as a Short.`, practice: 'formats', effort: 'Nothing new to film' },
  { key: 'video', name: 'the videos', test: /\b(video|visuals?|director|directed|cinematograph\w*|choreograph\w*|danc(?:e|ing|ers?)|outfits?|aesthetic|shot)\b/i, title: 'Show how one was made', do: s => `Two minutes on how ${s} was made. Link it both ways.`, practice: 'formats', effort: 'Uses what you have' },
  { key: 'live', name: 'the live shows', test: /\b(live|concert|gig|tour|saw (?:them|her|him|you)|seen (?:them|her|him|you)|show)\b/i, title: 'Give them the room', do: s => `${s} from the last run of shows, with the crowd left in.`, practice: 'tour', effort: 'Uses what you have' },
  { key: 'band', name: 'the playing', test: /\b(bass ?line|bass|drum\w*|guitar\w*|riff|solo|horns?|beat|production|producer|groove)\b/i, title: 'Point a camera at the part', do: s => `The part people name in ${s}, played on its own, close up. That’s a Short.`, practice: 'more', effort: 'Needs a small shoot' },
  { key: 'time', name: 'their own memories', test: /\b(years ago|remember|memories|nostalg\w*|childhood|teenager?|high school|back in|takes me back|when i was|grew up|still listen\w*|in 20[0-2]\d)\b/i, title: 'Ask for the stories', do: s => `Pin a question under ${s}: where were you when you first heard it? Read out the best answers in a Short.`, practice: 'comments', effort: 'This week' },
  { key: 'found', name: 'how they found the song', test: /\b(brought me here|came here|found (?:this|her|him|them)|discover\w*|heard this (?:on|in)|first time|new fan|shazam\w*|just found)\b/i, title: 'Welcome the new ones', do: s => `Pin a comment under ${s}: “New here? Start with this,” and link a short playlist of five songs.`, practice: 'comments', effort: 'This week' },
];
export function fansSlide(x: Ctx, live = false): Slide | null {
  const { A, read } = x, fans = read.remarks.filter(r => !r.byArtist); if (A.fans.length < 2) return null;
  const label = new Map(A.clips.map(c => [c.id, c]));
  const themes = (readable(fans.map(r => r.text)) ? THEMES : []).map(h => ({ ...h, hits: fans.filter(r => h.test.test(r.text)) })).map(h => ({ ...h, n: h.hits.length })).filter(h => h.n >= 5).sort((p, q) => q.n - p.n);
  // One that makes you smile, one that asks, one that notices.
  const used = new Set<string>(), quotes: { text: string; likes: number; at: string; videoId: string; kind: string }[] = [];
  const put = (q?: { text: string; likes: number; at: string; videoId: string }, kind = 'love') => { if (q && !used.has(q.videoId)) { used.add(q.videoId); quotes.push({ ...q, kind }); } };
  const ask = A.fans.find(f => f.kind === 'ask');
  const funny = fans.map(r => ({ r, s: commentScore(r.text, r.likes) })).filter(q => q.s >= 5 && !/["“”]|\bwho(?:'s| is|se)? (?:else )?(?:here|watching|listening)|\bhere (?:after|from|because)|\bviral\b/i.test(q.r.text) && q.r.likes >= 20).sort((p, q) => q.s - p.s).map(q => ({ ...q.r, text: q.r.text.trim().replace(/\s*\n+\s*/g, ' / ') }));
  put(ask, 'ask'); put(funny[0], 'funny'); put(funny.find(f => !used.has(f.videoId)), 'funny');
  for (const f of A.fans) if (quotes.length < 3 && !/["“”]/.test(f.text)) put(f, f.kind);
  if (quotes.length < 2) return null;
  // “Show” and “live” turn up in plenty of comments that aren't about a gig, so acting on it needs more than the word.
  const lead = quotes[0], th = themes.find(h => h.key !== 'live' || liveFits(A, x.ans)), song = (h: typeof themes[number]) => { const n = new Map<string, number>(); h.hits.filter(r => label.get(r.videoId)?.song).forEach(r => n.set(r.videoId, (n.get(r.videoId) ?? 0) + 1)); const id = Array.from(n.entries()).sort((p, q) => q[1] - p[1])[0]?.[0]; return id ? label.get(id)! : null; };
  const about = th ? song(th) : null;
  return {
    id: 'fans', scene: 'fans', art: lead.videoId,
    say: {
      kicker: 'What the fans are saying', head: lead.kind === 'ask' ? (lead.likes >= 20 ? `Somebody asked.\n${short(lead.likes)} people agreed.` : 'They’re asking.\nThat’s a good sign.') : th && themes[1] && th === themes[0] ? `They talk about ${th.name}.\nThen ${themes[1].name}.` : lead.likes >= 200 ? `One line about ${label.get(lead.videoId)?.label ?? 'a song'}.\n${short(lead.likes)} likes.` : 'They turn up,\nand they stay.',
    },
    data: { quotes: quotes.slice(0, 3).map(f => ({ text: f.text, likes: short(f.likes), label: label.get(f.videoId)?.label ?? '', year: f.at.slice(0, 4), clip: f.videoId })), themes: themes.slice(0, 4).map(h => ({ name: cap(h.name), n: h.n, share: h.n / themes[0].n })), read: fans.length },
    // If the deck already says to put live versions up, saying it again here is padding.
    next: th?.key === 'live' && live && lead.kind !== 'ask' ? undefined : lead.kind === 'ask' ? next({ key: 'answer', title: 'Answer them', effort: 'This week', practice: 'comments', clips: [lead.videoId], score: 4.7, do: `Reply from the artist’s account under ${label.get(lead.videoId)?.label}. Say yes, or say what’s coming instead.`, start: 'Start with a reply.\nThey’ve already asked.' })
      : th && about ? next({ key: `fan-${th.key}`, title: th.title, effort: th.effort, practice: th.practice, clips: [about.id], score: 4.1, do: th.do(about.label), start: `${th.title}.\nIt’s what they talk about.` })
        : next({ key: 'pin', title: 'Get in the comments', effort: 'This week', practice: 'comments', clips: [lead.videoId], score: 3.8, do: 'Ten minutes, once a week, from the artist’s account. Then pin one that says where to go next.', start: 'Start in the comments.\nTen minutes.' }),
  };
}
