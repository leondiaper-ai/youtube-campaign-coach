/**
 * The walk through the channel. The order a person would take: arrive, look around, ask how the last record went,
 * see what's strong, see what's missing, look at the Shorts, listen to the fans. Each stop shows one thing,
 * says what it means, and gives the next move.
 */
import { cap, DAY, dateKey, day, days, FORMAT_NAME, list, median, month, short, t, thingOf, words, type Analysis } from './analyse';
import { lesson, SEEN, seedOf } from './intel';
import { guideLink, PRACTICE, type PracticeKey } from './practice';
import type { Extras } from './story';
import type { Answers, ChannelRead, Clip, Era, Move, Next, Slide, StageCheck } from './types';
import type { World } from './world';
import { commentScore } from '../surf';

type Ctx = { read: ChannelRead; A: Analysis; era: Era; E: Extras; W: World; ans: Answers; stages: StageCheck[]; moves: Move[] };
const pc = (n: number) => `${Math.round(n * 100)}%`;
const year = (iso: string) => dateKey(iso).slice(0, 4);
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);

const WHEN: Record<Move['effort'], Next['when']> = { 'This week': 0, 'Nothing new to film': 1, 'Uses what you have': 2, 'Needs a small shoot': 4, 'For the next release': 'release' };
export function next(m: Omit<Next, 'guide' | 'link' | 'when' | 'why' | 'score'> & { why?: string; score?: number; when?: Next['when'] }): Next {
  return { why: '', score: 3, when: WHEN[m.effort], ...m, guide: PRACTICE[m.practice as PracticeKey].line, link: guideLink(m.practice) };
}
const fromMove = (m: Move): Next => next(m);
const upNext = (ans: Answers) => (ans.next === 'none' ? 'the next record' : ans.nextName || (ans.next === 'tour' ? 'the tour' : `the next ${ans.next}`));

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
  const { A, read, era } = x, seed = seedOf(read.channel.id), f = feelOf(x), ch = read.channel;
  const last = A.last!, since = ch.since ? year(ch.since) : year(A.clips[0].at);
  const stats = [
    ...(ch.subs ? [{ n: short(ch.subs), label: 'subscribers' }] : []),
    { n: A.long.length.toLocaleString('en-GB'), label: 'full-length videos' }, { n: A.shorts.length.toLocaleString('en-GB'), label: 'Shorts' },
    { n: A.quietAll === 0 ? 'Today' : A.quietAll === 1 ? 'Yesterday' : `${A.quietAll} days`, label: A.quietAll! > 1 ? 'since the last upload' : 'the last upload' },
  ];
  // The front page as it looks right now: newest first.
  // An album landing in one day would fill it with the same sleeve, so two from any day.
  const perDay = new Map<string, number>(), wall = [...A.clips].reverse().filter(c => { const k = dateKey(c.at), n = (perDay.get(k) ?? 0) + 1; perDay.set(k, n); return n <= 2; }).slice(0, 14);
  const front = by(A.long.filter(c => c.id !== A.top[0]?.id && A.now - t(c.at) < 540 * DAY && ['omv', 'live'].includes(c.fmt)))[0] ?? by(era.clips.filter(c => !c.short))[0] ?? A.top[0];
  const name = x.ans.next !== 'none' && x.ans.nextName ? x.ans.nextName : A.coming?.name ?? (era.named ? era.name : front.label);
  const hasList = read.playlists?.some(p => era.named && p.title.toLowerCase().includes(era.name.toLowerCase()));
  return {
    id: 'today', scene: 'today', art: last.id,
    say: { kicker: 'The channel today', head: f.head, body: f.means, punch: (A.quietAll ?? 0) > 30 || (A.quietLong ?? 0) > 60 ? lesson('dark', seed) : undefined },
    data: { v: seed % 3, views: short(ch.views), since, stats, wall: wall.map(c => ({ id: c.id, short: c.short, when: day(c.at) })), note: 'Recent uploads, newest first.' },
    next: next({
      key: 'front', title: 'Make the front page say what’s on now', effort: 'This week', practice: 'spotlight', clips: [front.id], score: 3.4,
      do: `${ch.trailer ? `Check the video new visitors see first. If it isn’t ${front.label}, change it` : `Set ${front.label} as the video new visitors see first`}. Put ${name} on the banner${era.named && !hasList ? `, and make a playlist for ${era.name} the first row` : ''}.`,
      start: `Start with the front page.\nIt’s an afternoon.`,
    }),
  };
}

/* ── 2. The last album cycle ─────────────────────────────────────── */

export function cycleNext({ read, A, E, era, stages, ans, moves }: Ctx, elsewhere = false): { next: Next; beside?: string; think: string } {
  const s = (k: string) => stages.find(q => q.key === k)!, seed = seedOf(read.channel.id), up = upNext(ans), thing = thingOf(era), it = up;
  const second = moves.find(m => m.key === 'second');
  const base = { effort: 'For the next release' as const, clips: [era.cover.id] };
  if (s('always').verdict === 'missing') return {
    think: lesson('quiet-after', seed), beside: `${cap(words(SEEN.quiet))} of the ${SEEN.channels} channels we’ve studied went quiet after the record too. ${cap(words(SEEN.steady))} didn’t slow down at all.`,
    next: next({ ...base, key: 'after', title: `Book the month after ${it} first`, practice: 'longform', score: 6.2, do: `Before ${it} comes out, put four dates in the diary for after it: weeks two, four, seven and ten. One full-length video on each, already filmed.${E.single.length >= 2 ? ` Last time that could have been ${list(E.single.slice(0, 2).map(c => c.label))}.` : ''}`, start: 'Start with the month after.\nThat’s the bit that slipped.' }),
  };
  if (s('extend').verdict !== 'done' && second && !elsewhere) return { think: lesson('late-second', seed), beside: `It’s common. Of ${words(SEEN.withVideos)} channels we’ve studied with several videos on a record, ${words(SEEN.followed)} followed most of them inside two weeks.`, next: fromMove(second) };
  if (s('release').verdict !== 'done') return { think: lesson('one-day', seed), next: next({ ...base, key: 'week', title: 'Hold something back for day five', practice: 'spread', score: 5, do: `For ${it}, keep one full-length video for later in release week: a live take or a lyric video of the lead song. Same work, five days longer.`, start: 'Start with day five.\nHold one video back.' }) };
  if (s('build').verdict !== 'done') return { think: `The ${thing} did the rest. It just started cold.`, next: next({ ...base, key: 'build', title: `Start ${it} three weeks earlier`, practice: 'tease', score: 4.8, do: 'A Short every few days from three weeks out: the hook, the room, the people on it. Trailer up two weeks before.', start: 'Start earlier.\nThree weeks is enough.' }) };
  if (s('hero').verdict !== 'done') return { think: 'Plenty went up. Nothing told people which one to watch first.', next: next({ ...base, key: 'hero', title: 'Pick the one', practice: 'premiere', score: 5, do: `Choose one song from ${it} and make it the event: one proper video, a Premiere, ${A.artist} in the chat.`, start: 'Start by picking the one.\nEverything else points to it.' }) };
  return { think: `All five were there. That’s the plan for ${it} already written.`, next: next({ ...base, key: 'again', title: 'Run it again', practice: 'more', score: 4, do: `Write this ${thing} down week by week and use it as the first draft for ${it}.`, start: 'Start with the last plan.\nIt worked.' }) };
}

/* ── 3. The big videos ───────────────────────────────────────────── */

export function bigVideos(x: Ctx, taken: boolean): Slide | null {
  const { A, read, E, moves } = x, seed = seedOf(read.channel.id), top = A.top.slice(0, 5); if (top.length < 3) return null;
  const total = read.channel.views, part = total > top[0].views ? top[0].views / total : 0, five = total > top[0].views ? A.top.slice(0, 5).reduce((n, c) => n + c.views, 0) / total : 0;
  const over = A.long.filter(c => c.views >= 1e6).length, alive = E.alive && E.alive.n >= 10 ? E.alive : null;
  const one = top[0].views >= top[1].views * 1.8, two = top.find(c => c.label !== top[0].label) ?? top[1];
  const signs = moves.find(m => m.key === 'signs'), birthday = moves.find(m => m.key === 'birthday');
  const live = alive?.clip ?? top[0], latest = A.signs.latest?.name;
  return {
    id: 'big', scene: 'showcase', art: top[0].id,
    say: {
      kicker: 'The big videos',
      head: one ? `${top[0].label} is the giant.\n${part >= 0.12 ? `${pc(part)} of every view here.` : `${short(top[0].views)} and counting.`}` : over >= 5 ? `This isn’t one hit.\nIt’s ${words(over)}.` : `${top[0].label} leads.\n${two.views >= top[0].views * 0.7 ? `${two.label} isn’t far behind.` : `Then it’s ${two.label}.`}`,
      body: alive ? `${alive.clip.label} is from ${year(alive.clip.at)}. It got ${alive.n >= 100 ? 'more than 100' : alive.n} new comments last month.` : five >= 0.3 && five < 1 ? `These five hold ${pc(five)} of all the views on the channel.` : undefined,
      punch: one ? lesson('one-hit', seed) : lesson('many-hits', seed),
    },
    data: { giant: one, clips: top.map(c => ({ id: c.id, label: c.label, what: `${cap(FORMAT_NAME[c.fmt][0])}, ${year(c.at)}`, views: short(c.views), share: c.views / top[0].views })) },
    next: !taken && signs ? { ...fromMove(signs) } : birthday ? fromMove(birthday) : next({
      key: 'pin', title: `Say hello under ${live.label}`, effort: 'This week', practice: 'comments', clips: [live.id], score: 4,
      do: `Reply to a few of the newest comments from the artist’s account. Then pin one line pointing to ${latest && live.at < (A.eras.at(-1)?.start ?? '') ? latest : (top.find(c => c.id !== live.id)!.label)}.`, start: `Start under ${live.label}.\nPeople are already there.`,
    }),
    beside: !taken && signs && A.signs.signs.length >= 7 ? `Normal, and still free to fix. ${cap(words(SEEN.signs))} of the ${SEEN.channels} channels we’ve studied had the same gap.` : undefined,
  };
}

/* ── 4. When there's no music video ──────────────────────────────── */

const MAKE: Partial<Record<string, string>> = { lyric: 'a lyric video', visualiser: 'a visualiser', audio: 'the audio with proper artwork', live: 'one song live', acoustic: 'a stripped-back take', bts: 'a short film of it being made', remix: 'a remix', interview: 'the story behind it' };
export function assets(x: Ctx, used: string[] = []): Slide | null {
  const { A, moves, E, era } = x, seed = seedOf(x.read.channel.id), rest = A.formats.filter(f => f.fmt !== 'omv'), mv = A.formats.find(f => f.fmt === 'omv');
  if (!rest.length || (rest.length === 1 && !mv)) return null;
  const top = rest[0], low = rest[rest.length - 1], tied = rest[1] && rest[1].mid > top.mid * 0.85;
  const cuts = A.long.filter(c => c.fmt === 'live' && c.dur > 60 && c.dur < 480), sets = A.long.filter(c => c.fmt === 'live' && c.dur >= 900);
  const pair = top.fmt === 'live' && cuts.length >= 2 && sets.length && median(cuts.map(c => c.views)) > median(sets.map(c => c.views)) * 1.25;
  // Full live songs are the wrong answer on the page that shows live doing least.
  const lv = rest.find(f => f.fmt === 'live'), weakLive = !!lv && lv.mid < top.mid * 0.4;
  const m = ['unsung', 'fullsongs', 'live', 'series', 'fill'].map(k => moves.find(q => q.key === k)).filter((q): q is Move => !!q && !used.includes(q.key) && !(weakLive && ['fullsongs', 'live'].includes(q.key))).sort((p, q) => q.score - p.score)[0];
  // The biggest song from the record that hasn't had one of these yet.
  const song = E.eraSongs.filter(s => s.versions.length && !s.versions.some(v => v.fmt === top.fmt)).sort((p, q) => by(q.versions)[0].views - by(p.versions)[0].views)[0]?.name;
  return {
    id: 'assets', scene: 'formats', art: top.best.id,
    say: {
      kicker: 'No music video? Make these', head: tied ? `${cap(FORMAT_NAME[top.fmt][1])} or ${FORMAT_NAME[rest[1].fmt][1]}.\nEither one works here.` : `${cap(FORMAT_NAME[top.fmt][1])}\ndo the job.`,
      body: low !== top && low.mid * 1.5 < top.mid ? `A typical ${FORMAT_NAME[top.fmt][0]} here has ${short(top.mid)} views. A typical ${FORMAT_NAME[low.fmt][0]} has ${short(low.mid)}.` : `A typical ${FORMAT_NAME[top.fmt][0]} here has ${short(top.mid)} views.`,
      punch: pair ? lesson('live-song', seed) : top.fmt === 'live' || top.fmt === 'acoustic' ? lesson('middle', seed) : top.fmt === 'audio' ? lesson('audio', seed) : top.fmt === 'lyric' || top.fmt === 'visualiser' ? lesson('lyric', seed) : lesson('archive', seed),
    },
    data: { rows: [...(mv ? [mv] : []), ...rest].slice(0, 5).map(f => ({ name: cap(FORMAT_NAME[f.fmt][1]), mid: short(f.mid), share: f.mid / Math.max(top.mid, mv?.mid ?? 0), n: f.n, best: f.best.label, clip: f.best.id, lead: f.fmt === top.fmt })) },
    next: m ? fromMove(m) : !song ? next({ key: 'habit', title: `One for every song`, effort: 'For the next release', practice: 'formats', clips: [top.best.id], score: 3.9, do: `Every big song on ${era.named ? era.name : 'the last record'} had ${MAKE[top.fmt] ?? 'one'}. Make that the rule for ${upNext(x.ans)}, and have them ready before release day.`, start: `Start with ${FORMAT_NAME[top.fmt][1]}.\nThey work here.` }) : next({ key: 'make', title: `Make ${song} next`, effort: 'Needs a small shoot', practice: 'formats', clips: [top.best.id], score: 4.5, do: `Give ${song} ${MAKE[top.fmt] ?? 'a second version'}, the same way as ${top.best.label}. Then two Shorts from it, both linked.`, start: `Start with ${song}.\nYou know what works.` }),
    beside: pair ? `Same on ${words(SEEN.songWins)} of the ${words(SEEN.liveBoth)} channels we’ve studied that post both.` : undefined,
  };
}

/* ── 5. What's missing ───────────────────────────────────────────── */

/** The biggest songs with a hole, and the cheapest good thing to put in it. */
export function fillGap(x: Ctx, rows: { song: string; cells: (string | null)[] }[], avoid: string): Next | null {
  const { ans, A, W } = x, has = (k: Answers['have'][number]) => ans.have.includes(k), live = A.formats.find(f => f.fmt === 'live')?.mid ?? 0, lyr = A.formats.find(f => f.fmt === 'lyric')?.mid ?? 0;
  const gap = rows.filter(r => r.cells.some(c => !c)), r = gap.find(q => !avoid.includes(q.song)) ?? gap[0]; if (!r) return null;
  const miss = r.cells.map((c, i) => (c ? -1 : i)).filter(i => i >= 0), empty = [3, 2, 1].find(i => rows.every(q => !q.cells[i])), weak = !!live && live < Math.max(...A.formats.filter(f => f.fmt !== 'omv').map(f => f.mid)) * 0.4, order = weak ? [1, 3, 2, 0] : has('live') || has('archive') || live > lyr ? [2, 3, 1, 0] : has('bts') || has('phone') ? [3, 2, 1, 0] : [1, 3, 2, 0], pick = (empty === 2 && weak ? undefined : empty) ?? order.find(i => miss.includes(i))!;
  const what = [
    { t: 'an official video', do: `It’s the biggest gap and the biggest job. Before booking anything, try ${r.song} as a one-take film and see how it does.`, e: 'Needs a small shoot' as const, p: 'formats' },
    { t: 'a lyric video', do: 'Words on screen, in the record’s own artwork. No shoot. Cut two Shorts from the best lines and link both.', e: 'Nothing new to film' as const, p: 'formats' },
    { t: 'a live version', do: `${W.series ? `Make it the next ${W.series.name}` : has('live') || has('archive') ? 'Look through what’s already filmed first' : 'One room, one take, sound done properly'}. Put the song name in the title and link it to the original.`, e: has('live') || has('archive') ? 'Uses what you have' as const : 'Needs a small shoot' as const, p: 'formats' },
    { t: 'its first Short', do: 'Take the ten seconds people sing back. Link it to the full version with Related video.', e: 'Nothing new to film' as const, p: 'related' },
  ][pick];
  const id = A.top.concat(A.long).find(c => c.label === r.song)?.id;
  return next({ key: 'gap', title: `Give ${r.song} ${what.t}`, do: what.do, effort: what.e, practice: what.p, clips: id ? [id] : [], score: 5.2, start: `Start with ${r.song}.\nPeople already picked it.` });
}

/** Old songs people still play that never got a picture. */
export function bareSongs(x: Ctx): Slide | null {
  const { A } = x, seed = seedOf(x.read.channel.id), xs = Array.from(A.songs.values()).map(s => s.versions.filter(v => !v.short)).filter(v => v.length === 1 && v[0].fmt === 'audio' && A.now - t(v[0].at) > 400 * DAY).map(v => v[0]).sort((p, q) => q.views - p.views);
  const sum = xs.reduce((n, c) => n + c.views, 0);
  if (xs.length < 5 || sum < 500_000) return null;
  return {
    id: 'bare', scene: 'number', art: xs[0].id,
    say: { kicker: 'What’s missing', head: `${short(sum)} views\non songs with no picture.`, body: `${cap(words(xs.length))} older songs are on the channel as audio and nothing else.`, punch: lesson('bare', seed) },
    data: { big: short(sum), rows: xs.slice(0, 5).map(c => ({ id: c.id, label: c.label, value: short(c.views), share: c.views / xs[0].views })) },
    next: next({ key: 'bare', title: `Give ${xs[0].label} a lyric video`, effort: 'Nothing new to film', practice: 'formats', clips: [xs[0].id], score: 4.8, do: `Then ${list(xs.slice(1, 3).map(c => c.label))}. One look for all of them, so they read as a set. One a month is plenty.`, start: `Start with ${xs[0].label}.\n${short(xs[0].views)} views and no picture.` }),
    beside: `${cap(words(SEEN.bare))} of the ${SEEN.channels} channels we’ve studied have a pile like this.`,
  };
}

/* ── 6. Shorts ───────────────────────────────────────────────────── */

export function shortsSlides(x: Ctx): Slide[] {
  const { A, moves, E, read } = x, seed = seedOf(read.channel.id), out: Slide[] = [];
  const since = (d: number) => A.shorts.filter(c => A.now - t(c.at) < d * DAY && A.now - t(c.at) > 4 * DAY), xs = since(548).length >= 6 ? since(548) : since(730).length >= 5 ? since(730) : A.shorts;
  if (xs.length < 4) return out;
  const top = by(xs).slice(0, 4), typical = median(xs.map(c => c.views)), times = top[0].views / Math.max(1, typical);
  // "Olivia Dean - our cover of love me not" is labelled by who it's about, not who posted it.
  const name = (c: Clip) => {
    const own = c.label.toLowerCase() === A.artist.toLowerCase() ? c.title.replace(new RegExp(`^${A.artist.replace(/[^\w ]/g, '.')}\\s*[-–—:]*\\s*`, 'i'), '').replace(/[#@]\S+/g, '').replace(/[^\w\s'’&.,!?()-]/g, '').replace(/\s+/g, ' ').trim() : c.label, l = own.length > 3 ? own : c.label;
    return l.length > 44 ? `${l.slice(0, 42).trim()}…` : l;
  };
  const st = moves.find(m => m.key === 'standout'), back = moves.find(m => m.key === 'startshorts');
  const full = top[0].song ? A.songs.get(top[0].song)?.versions.find(v => !v.short) : undefined;
  out.push({
    id: 'shorts', scene: 'shorts', art: top[0].id,
    say: {
      kicker: 'The best Shorts', head: times >= 6 ? `${name(top[0])}:\n${times >= 10 ? Math.round(times) : times.toFixed(1).replace(/\.0$/, '')} times a typical Short.` : top[0].views >= top[1].views * 1.6 ? `${name(top[0])}\nis the one people found.` : `No single winner.\nA handful that travelled.`,
      body: `${short(top[0].views)} views. A typical Short here gets ${short(typical)}.`, punch: times >= 6 ? lesson('spike', seed) : undefined,
    },
    data: { clips: top.map(c => ({ id: c.id, label: name(c), what: KIND[kindOfShort(c, read.channel.name)].name, views: short(c.views), when: month(c.at) })) },
    next: st && st.clips[0] === top[0].id ? fromMove(st) : back ? fromMove(back) : next({
      key: 'link', title: full ? `Link ${name(top[0])} to the full song` : 'Give the best ones somewhere to go', effort: 'This week', practice: 'related', clips: [top[0].id], score: 4.6,
      do: full ? `Check that Related video on this Short points to ${full.label}. Do the same for the other three. Then make a second clip from the same day.` : `Open the four best and set Related video on each one. If there’s nothing right to link to, that’s the next thing to make.`,
      start: `Start with the best Short.\nLink it to something longer.`,
    }),
  });

  /* Which kind to make more of. */
  const groups = new Map<ShortKind, Clip[]>(); for (const c of xs) { const k = kindOfShort(c, read.channel.name); groups.set(k, [...(groups.get(k) ?? []), c]); }
  const rows = Array.from(groups.entries()).filter(([, v]) => v.length >= 3).map(([k, v]) => ({ k, n: v.length, mid: median(v.map(c => c.views)), best: by(v).find(c => c.label.toLowerCase() !== A.artist.toLowerCase()) ?? by(v)[0] })).sort((p, q) => q.mid - p.mid);
  if (rows.length >= 2 && xs.length >= 12) {
    const b = rows[0], low = rows[rows.length - 1], most = [...rows].sort((p, q) => q.n - p.n)[0], K = KIND[b.k], due = E.eraSongs.filter(s => s.versions.some(v => !v.short)).sort((p, q) => p.shorts.length - q.shorts.length || by(q.versions)[0].views - by(p.versions)[0].views).slice(0, 2).map(s => s.name), clear = b.mid >= rows[1].mid * 1.15;
    if (clear) out.push({
      id: 'kinds', scene: 'formats', art: b.best.id,
      say: {
        kicker: 'What kind of Short works here', head: b.k === 'news' ? `Even the news does well.\nPeople are waiting for it.` : `${K.name}.\n${most.k !== b.k && most.n >= b.n * 2 ? `Most of them are ${KIND[most.k].many}.` : `${b.mid / low.mid >= 1.8 ? `${(b.mid / low.mid).toFixed(1).replace(/\.0$/, '')} times ${KIND[low.k].many}.` : 'Ahead of everything else.'}`}`,
        body: `Sorted by what the caption says. The typical one of each kind, from recent Shorts.`, punch: low.k === 'news' ? lesson('news', seed) : ['off', 'making', 'guest'].includes(b.k) ? lesson('people', seed) : undefined,
      },
      data: { rows: rows.slice(0, 5).map(r => ({ name: KIND[r.k].name, mid: short(r.mid), share: r.mid / b.mid, n: r.n, best: name(r.best), clip: r.best.id, lead: r.k === b.k })) },
      next: next({ key: 'kind', title: K.head, effort: b.k === 'live' && (x.ans.have.includes('live') || x.ans.have.includes('archive')) || b.k === 'song' ? 'Uses what you have' : 'Needs a small shoot', practice: K.practice, clips: [b.best.id], score: 4.4, when: 1, do: b.k === 'song' && due.length ? `Take the best ten seconds of ${list(due)}, one Short each, and link the full video.` : K.make, start: `${K.head}.\nIt’s what travels here.` }),
    });
  }
  return out;
}

/* ── 7. What the fans are saying ─────────────────────────────────── */

const THEMES: { key: string; name: string; test: RegExp; title: string; do: (s: string) => string; practice: PracticeKey; effort: Move['effort'] }[] = [
  { key: 'voice', name: 'the voice', test: /\b(voice|vocals?|singing|singer|sings?|her tone|his tone)\b/i, title: 'Take a song down to the voice', do: s => `${s}, one take, almost nothing else in the room. Film it close.`, practice: 'formats', effort: 'Needs a small shoot' },
  { key: 'words', name: 'the words', test: /\b(lyrics?|words|lines?|verse|poet\w*|writing|wrote)\b/i, title: 'Put the words on screen', do: s => `Take the line people quote most from ${s} and make it a Short. If ${s} has no lyric video, that’s next.`, practice: 'formats', effort: 'Nothing new to film' },
  { key: 'video', name: 'the videos', test: /\b(video|visuals?|director|directed|cinematograph\w*|choreograph\w*|danc(?:e|ing|ers?)|outfits?|aesthetic|shot)\b/i, title: 'Show how one was made', do: s => `People notice the work in the videos. Two minutes on how ${s} was made, then link it both ways.`, practice: 'formats', effort: 'Uses what you have' },
  { key: 'live', name: 'the live shows', test: /\b(live|concert|gig|tour|saw (?:them|her|him|you)|seen (?:them|her|him|you)|show)\b/i, title: 'Give them the room', do: s => `One song from the last run of shows, with the crowd left in. ${s}, if it was filmed.`, practice: 'tour', effort: 'Uses what you have' },
  { key: 'band', name: 'the playing', test: /\b(bass ?line|bass|drum\w*|guitar\w*|riff|solo|horns?|beat|production|producer|groove)\b/i, title: 'Point a camera at the part', do: s => `The part people name in ${s}, played on its own, close up. That’s a Short.`, practice: 'more', effort: 'Needs a small shoot' },
  { key: 'time', name: 'their own memories', test: /\b(years ago|remember|memories|nostalg\w*|childhood|teenager?|high school|back in|takes me back|when i was|grew up|still listen\w*|in 20[0-2]\d)\b/i, title: 'Ask for the stories', do: s => `Pin a question under ${s}: where were you when you first heard it? Read out the best answers in a Short.`, practice: 'comments', effort: 'This week' },
  { key: 'found', name: 'how they found the song', test: /\b(brought me here|came here|found (?:this|her|him|them)|discover\w*|heard this (?:on|in)|first time|new fan|shazam\w*|just found)\b/i, title: 'Welcome the new ones', do: s => `Pin a comment under ${s}: “New here? Start with this,” and link a short playlist of five songs.`, practice: 'comments', effort: 'This week' },
];
export function fansSlide(x: Ctx): Slide | null {
  const { A, read } = x, seed = seedOf(read.channel.id), fans = read.remarks.filter(r => !r.byArtist); if (A.fans.length < 2) return null;
  const label = new Map(A.clips.map(c => [c.id, c]));
  const themes = THEMES.map(h => ({ ...h, hits: fans.filter(r => h.test.test(r.text)) })).map(h => ({ ...h, n: h.hits.length })).filter(h => h.n >= 5).sort((p, q) => q.n - p.n);
  // One that makes you smile, one that asks, one that notices.
  const used = new Set<string>(), quotes: { text: string; likes: number; at: string; videoId: string; kind: string }[] = [];
  const put = (q?: { text: string; likes: number; at: string; videoId: string }, kind = 'love') => { if (q && !used.has(q.videoId)) { used.add(q.videoId); quotes.push({ ...q, kind }); } };
  const ask = A.fans.find(f => f.kind === 'ask');
  const funny = fans.map(r => ({ r, s: commentScore(r.text, r.likes) })).filter(q => q.s >= 5 && !/["“”]|\bwho(?:'s| is|se)? (?:else )?(?:here|watching|listening)|\bhere (?:after|from|because)|\bviral\b/i.test(q.r.text) && q.r.likes >= 20).sort((p, q) => q.s - p.s).map(q => ({ ...q.r, text: q.r.text.trim().replace(/\s*\n+\s*/g, ' / ') }));
  put(ask, 'ask'); put(funny[0], 'funny'); put(funny.find(f => !used.has(f.videoId)), 'funny');
  for (const f of A.fans) if (quotes.length < 3 && !/["“”]/.test(f.text)) put(f, f.kind);
  if (quotes.length < 2) return null;
  const lead = quotes[0], th = themes[0], song = (h: typeof themes[number]) => { const n = new Map<string, number>(); h.hits.filter(r => label.get(r.videoId)?.song).forEach(r => n.set(r.videoId, (n.get(r.videoId) ?? 0) + 1)); const id = Array.from(n.entries()).sort((p, q) => q[1] - p[1])[0]?.[0]; return id ? label.get(id)! : null; };
  const about = th ? song(th) : null;
  return {
    id: 'fans', scene: 'fans', art: lead.videoId,
    say: {
      kicker: 'What the fans are saying', head: lead.kind === 'ask' ? (lead.likes >= 20 ? `Somebody asked.\n${short(lead.likes)} people agreed.` : 'They’re asking.\nThat’s a good sign.') : th && themes[1] ? `They talk about ${th.name}.\nThen ${themes[1].name}.` : lead.likes >= 200 ? `One line about ${label.get(lead.videoId)?.label ?? 'a song'}.\n${short(lead.likes)} likes.` : 'They turn up,\nand they stay.',
      punch: lead.kind === 'ask' ? lesson('ask', seed) : undefined,
    },
    data: { quotes: quotes.slice(0, 3).map(f => ({ text: f.text, likes: short(f.likes), label: label.get(f.videoId)?.label ?? '', year: f.at.slice(0, 4), clip: f.videoId })), themes: themes.slice(0, 4).map(h => ({ name: cap(h.name), n: h.n, share: h.n / themes[0].n })), read: fans.length },
    next: lead.kind === 'ask' ? next({ key: 'answer', title: 'Answer them', effort: 'This week', practice: 'comments', clips: [lead.videoId], score: 4.7, do: `Reply from the artist’s account under ${label.get(lead.videoId)?.label}. If you can make it, say when. If you can’t, say what’s coming instead.`, start: 'Start with a reply.\nThey’ve already asked.' })
      : th && about ? next({ key: `fan-${th.key}`, title: th.title, effort: th.effort, practice: th.practice, clips: [about.id], score: 4.1, do: th.do(about.label), start: `${th.title}.\nIt’s what they talk about.` })
        : next({ key: 'pin', title: 'Get in the comments', effort: 'This week', practice: 'comments', clips: [lead.videoId], score: 3.8, do: 'Ten minutes, once a week, from the artist’s account. Then pin one that says where to go next.', start: 'Start in the comments.\nTen minutes.' }),
  };
}

/** Which weeks things land in. The free fixes first, then the ones that take a camera. */
export function lineUp(nexts: Next[], from: number): (Next & { on: string })[] {
  const seen = new Set<string>(), xs = nexts.filter(n => { const k = n.title.toLowerCase(); if (seen.has(n.key) || seen.has(k)) return false; seen.add(n.key); seen.add(k); return true; });
  const now = xs.filter(n => n.when !== 'release').sort((p, q) => (p.when as number) - (q.when as number) || q.score - p.score), later = xs.filter(n => n.when === 'release').sort((p, q) => q.score - p.score);
  let film = 0;
  return [...now.map(n => { const w = (n.when as number) < 2 ? n.when as number : 2 + 3 * film++; return { ...n, on: w === 0 ? 'This week' : `From ${day(from + w * 7 * DAY)}` }; }), ...later.map(n => ({ ...n, on: 'Before the next release' }))];
}
/** One big song with nothing near it. */
export const company = (first: string, then: string[]): Next => next({ key: 'company', title: `Give ${first} some company`, effort: 'Uses what you have', practice: 'formats', clips: [], score: 5.4, do: `A live take, a lyric video or one good Short. Any of the three gives people a second thing to press.${then.length ? ` Then do the same for ${list(then)}.` : ''}`, start: `Start with ${first}.\nIt’s been on its own long enough.` });
