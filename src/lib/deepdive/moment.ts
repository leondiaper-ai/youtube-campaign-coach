/**
 * One video has taken off. What now?
 *
 * Built from the four times we've done this by hand: a film that kept climbing while its channel posted nothing, a song
 * people were using in their own Shorts, an album track that ran far ahead of the rest, and an Arabic single that fans made
 * theirs while the channel wasn't ready for them. All four said the same thing.
 * Join it up today. Give people something else while they're still arriving. Use what's already filmed. Only spend if it holds.
 */
import { cap, DAY, daysBetween, days, fanLines, isNews, liveFits, median, plural, short, t, words, type Analysis } from './analyse';
import { fanThemes, next } from './chapters';
import { eraLabel } from './direct';
import { guideLink, PRACTICE, type PracticeKey } from './practice';
import type { ChannelRead, Clip, Era, Format, Next, Slide, Song } from './types';

const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
export type Pick = { clip: Clip; typical: number; times: number; age: number; /** An old one people have come back to: comments in the last 30 days, of the hundred newest. */ back: number; /** Set when a Short or second video of the same song is the part that's moving. */ hot?: boolean };

const about = (read: ChannelRead, A: Analysis, clip: Clip): Pick => {
  // Like against like: a big single will always be ahead of a lyric video.
  const same = A.clips.filter(c => c.id !== clip.id && c.short === clip.short), late = same.filter(c => A.now - t(c.at) < 548 * DAY), alike = same.filter(c => c.fmt === clip.fmt && A.now - t(c.at) < 1825 * DAY);
  const kin = !clip.short && alike.length >= 3 ? alike : late.length >= 5 ? late : same, typical = median(kin.map(c => c.views));
  return { clip, typical, times: typical ? clip.views / typical : 0, age: Math.max(1, daysBetween(clip.at, A.now)), back: read.pulse[clip.id]?.last30 ?? 0 };
};
const isHot = (p: Pick) => p.age <= 21 && p.times >= 5 && p.clip.views >= 20_000 && !(isNews(p.clip) && !p.clip.song);
/** The ones that could be having a moment: the newest that are far ahead of their own kind, then the old ones people are back under. */
export function momentPicks(read: ChannelRead, A: Analysis): Pick[] {
  const all = A.clips.filter(c => A.now - t(c.at) < 120 * DAY && c.views > 0).map(c => about(read, A, c)).filter(p => p.times >= 1.5).sort((p, q) => q.times - p.times);
  // It's the song having the moment, so it's offered once: its biggest upload stands for the rest.
  const lead = (p: Pick) => { const same = p.clip.song ? all.filter(q => q.clip.song === p.clip.song) : [p]; return { ...same.reduce((x, q) => (q.clip.views > x.clip.views ? q : x), p), hot: same.some(isHot) }; };
  const fresh = all.map(lead).filter((p, i, xs) => xs.findIndex(q => q.clip.id === p.clip.id) === i).slice(0, 3);
  const old = A.clips.filter(c => A.now - t(c.at) > 730 * DAY && (read.pulse[c.id]?.last30 ?? 0) >= 40).map(c => about(read, A, c)).sort((p, q) => q.back - p.back || q.clip.views - p.clip.views).slice(0, 2);
  const out = [...fresh, ...old]; return out.length ? out : by(A.clips.filter(c => A.now - t(c.at) < 120 * DAY)).slice(0, 3).map(c => about(read, A, c));
}
/** Clear enough to lead with, without anybody telling us. */
export const hotOne = (picks: Pick[]): Pick | null => picks.find(p => p.hot || isHot(p)) ?? null;
const run = (k: number) => (k >= 10 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, ''));
export const pickHint = (p: Pick) => (p.age > 730 ? `${p.back >= 100 ? 'Over 100' : p.back} comments this month` : p.times >= 1.5 ? `${run(p.times)} times a typical ${p.clip.short ? 'Short' : 'video'}` : `${short(p.clip.views)} views`);
/** The song if there is one. A caption cut down if there isn't. */
export const nameOf = (c: Clip) => { const l = c.label.replace(/^(.{3,}?)\s+\1$/i, '$1'); return l.length <= 34 ? l : `${l.slice(0, 33).replace(/\s+\S*$/, '')}…`; };

type Way = { name: string; clip: Clip | null; n: number; make: string };
function waysIn(s: Song, me: Clip): Way[] {
  const long = s.versions.filter(v => !v.short && v.fmt !== 'trailer'), top = (fs: Format[]) => by(long.filter(v => fs.includes(v.fmt))), w = (name: string, xs: Clip[], make: string): Way => ({ name, clip: xs[0] ?? null, n: xs.length, make });
  return [
    w('The main video', top(['omv']), 'The full song, somewhere to land. Even a simple one.'), w('The words', top(['lyric', 'visualiser']), 'Quickest to make. People search for the line they heard.'),
    w('A live take', top(['live', 'acoustic']), 'Look at what’s already been filmed first.'), w('How it was made', top(['bts', 'interview']), 'Two minutes from the people who made it.'), w('Shorts from it', by(s.shorts.filter(c => c.id !== me.id)), 'The three best moments, each linked back.'),
  ];
}

type Check = { name: string; ok: boolean; is: string; fix: string };
// Built from strings because the site compiles to an older JavaScript that won't take these written out.
const script = (names: string) => new RegExp(`[${names.split(' ').map(n => `\\p{Script=${n}}`).join('')}]`, 'u');
const SCRIPT: [string, RegExp][] = [['Arabic', script('Arabic')], ['Hebrew', script('Hebrew')], ['Korean', script('Hangul')], ['Japanese', script('Hiragana Katakana')], ['Chinese', script('Han')], ['Cyrillic', script('Cyrillic')], ['Greek', script('Greek')], ['Hindi', script('Devanagari')], ['Thai', script('Thai')]];
const PUNCT = new RegExp('[^\\p{L}\\p{N}]+', 'gu');
const flat = (s: string) => s.toLowerCase().normalize('NFKD').replace(PUNCT, ' ').trim();
/** Is the channel ready for the people arriving? Settings and text only, and only what anyone can see from outside. */
export function readyFor(read: ChannelRead, s: Song | null, main: Clip): Check[] {
  const out: Check[] = [], list = s && read.playlists?.find(p => ` ${flat(p.title)} `.includes(` ${flat(s.name)} `));
  // The first fifty playlists are all we're given, so past that we can't say there isn't one.
  if (s && read.playlists && (list || read.playlists.length < 50)) out.push({ name: 'A playlist', ok: !!list, is: `“${list?.title ?? ''}” is on the channel.`, fix: `Nothing named after ${s.name}. Put every version in one.` });
  const links = /(?:youtu\.be\/|youtube\.com\/(?:watch|playlist|shorts))/i.test(main.desc);
  // Descriptions are saved to 1,200 characters. A longer one could have the link further down.
  if (links || main.desc.length < 1200) out.push({ name: 'A next video', ok: links, is: 'The description links to more on YouTube.', fix: 'No YouTube link in the description. Add one on the first line.' });
  if (main.cc !== undefined) out.push({ name: 'Subtitles', ok: main.cc, is: 'Added by hand on the main video.', fix: 'None added by hand. Start with the language it’s sung in, then English.' });
  const ids = new Set(s ? [...s.versions, ...s.shorts].map(v => v.id) : [main.id]), said = read.remarks.filter(r => !r.byArtist && ids.has(r.videoId));
  const top = SCRIPT.map(([lang, re]) => ({ lang, re, n: said.filter(r => re.test(r.text)).length })).sort((p, q) => q.n - p.n)[0];
  if (said.length >= 20 && top.n / said.length >= 0.12) { const both = top.re.test(main.title); out.push({ name: 'Both spellings', ok: both, is: `The title has the ${top.lang} in it.`, fix: `${top.n} of ${said.length} comments we read are in ${top.lang}. The title isn’t. Add it.` }); }
  out.push({ name: 'A welcome', ok: read.channel.trailer, is: 'A video is set for new visitors.', fix: `No video set for new visitors. Make it ${s ? s.name : 'this one'}.` });
  return out;
}

/** What people are asking for, in so many words. Only counts when a few of them ask for the same thing. */
const ASKS: { name: string; re: RegExp; title: string; do: string }[] = [
  { name: 'the demo', re: /\bdemo\b/i, title: 'Play them the demo', do: 'Open on the demo, cut to the final take of the same line.' },
  { name: 'an acoustic version', re: /\b(acoustic|unplugged|stripped)\b/i, title: 'Give them the acoustic version', do: 'One take, one room, filmed close.' },
  { name: 'a live version', re: /\blive (version|video|performance|session)\b/i, title: 'Give them the live version', do: 'Look at what’s already been filmed first.' },
  { name: 'the dance', re: /\b(danc\w+|choreo\w*|tutorial)\b/i, title: 'Teach them the moves', do: 'Fifteen seconds, slow, with the words on screen.' },
  { name: 'a longer version', re: /\b(extended|longer|full) (version|song|mix|video)\b|\bone hour\b|\b1 ?hour\b/i, title: 'Give them the full thing', do: 'Put the longer version up and link it from this one.' },
  { name: 'the words', re: /\b(lyrics?|translat\w+|subtitles?|what (?:is|does) (?:he|she|it|this) (?:say|mean)\w*)\b/i, title: 'Show them the words', do: 'The line people ask about, on screen, with what it means.' },
];
const WANT = /\b(want|wants|need|needs|please|pls|plz|release|drop|waiting for|where(?:'|’)?s|where is|when|can (?:we|you|i)|give us|we deserve|how (?:do|to)|upload|post)\b/i;
export function askedFor(read: ChannelRead, ids: Set<string>) {
  const said = read.remarks.filter(r => !r.byArtist && ids.has(r.videoId)), want = said.filter(r => WANT.test(r.text));
  const top = ASKS.map(a => ({ ...a, n: want.filter(r => a.re.test(r.text)).length })).sort((p, q) => q.n - p.n)[0];
  return top.n >= 3 ? { ...top, of: said.length } : null;
}

export type Moment = { slides: Slide[]; moves: Next[]; cover: [string, string]; pages: string[] };
export function momentDeck(read: ChannelRead, A: Analysis, era: Era, want?: string): Moment | null {
  const picks = momentPicks(read, A), chosen = want ? A.clips.find(c => c.id === want) : null, p = chosen ? about(read, A, chosen) : hotOne(picks) ?? picks[0]; if (!p) return null;
  const c = p.clip, kind = c.short ? 'Short' : 'video', long = !c.song && c.label.length > 26, name = long ? `This ${kind}` : nameOf(c), s = c.song ? A.songs.get(c.song) ?? null : null, old = p.age > 730, full = s ? by(s.versions.filter(v => !v.short && v.id !== c.id && v.fmt !== 'trailer'))[0] ?? null : null;
  // New fans go forward, not back: the next song off the same record if it's out, then the newest single.
  const ahead = !old && s ? by(A.long.filter(q => q.song && q.song !== c.song && !['cover', 'remix'].includes(q.fmt) && t(q.at) >= Math.min(...[...s.versions].filter(v => !v.short).map(v => t(v.at)).concat(t(c.at)))))[0] : undefined;
  const newest = ahead ?? by(A.long.filter(q => q.id !== c.id && q.fmt === 'omv' && q.song && q.song !== c.song && A.now - t(q.at) < 540 * DAY && A.songs.get(q.song)!.versions.length > 1))[0] ?? by(era.clips.filter(q => q.fmt === 'omv' && q.song !== c.song))[0] ?? A.top.find(q => q.id !== c.id)!, onto = nameOf(newest);

  /* 1. Join it up. */
  const join: Next = c.short
    ? full ? next({ key: 'join', title: `Link it to the full ${s!.name}`, do: 'Set Related video on the Short today. Then pin a comment that says where to go next.', effort: 'This week', practice: 'related', clips: [c.id], score: 9 })
      : s ? next({ key: 'join', title: `Put ${s.name} up in full`, do: `There’s nowhere for people to go yet. A lyric video is enough. Then set it as the Short’s Related video.`, effort: 'This week', practice: 'related', clips: [c.id], score: 9 })
      : next({ key: 'join', title: 'Give it somewhere to go', do: `Set Related video on the Short. ${onto} is the one to send people to. Pin a comment that says so.`, effort: 'This week', practice: 'related', clips: [c.id], score: 9 })
    : next({ key: 'join', title: old ? `Send people from ${name} to what’s new` : 'Send people somewhere next', do: `Pin a comment with a link to ${onto}. Put the same link on the first line of the description.`, effort: 'This week', practice: old ? 'refresh' : 'comments', clips: [c.id], score: 9 });
  const big = p.times >= 2 && !old ? `${run(p.times)}×` : short(c.views);
  const hit: Slide = {
    id: 'moment', scene: 'idea', art: c.id,
    say: {
      kicker: 'The moment', head: old ? `People are back\nunder ${name}.` : p.times >= 2 ? `${name}\nis taking off.` : `${name}\nis the one to back.`,
      body: old ? `It’s ${words(Math.floor(p.age / 365))} years old. It’s had ${p.back >= 100 ? 'more than 100' : p.back} new comments in the last month.` : `${short(c.views)} views in ${days(p.age)}. A typical ${kind} here has ${short(p.typical)}.`,
      punch: 'New people are here now. What goes up this week gets the most from it. In a month it won’t.',
    },
    data: { key: 'moment', big, does: { title: join.title, act: join.do, effort: join.effort, guide: join.guide, link: join.link } },
  };

  /* 2. What's gone up since. The first time we did this, the answer was nothing. */
  const from = old ? A.now - 30 * DAY : t(c.at), since = A.clips.filter(q => t(q.at) > from && q.id !== c.id), same = s ? since.filter(q => q.song === s.key) : [], ago = old ? 'the last month' : days(p.age), last = A.clips[A.clips.length - 1];
  const ask = askedFor(read, new Set(s ? [...s.versions, ...s.shorts].map(v => v.id) : [c.id]));
  const follow = ask ? next({ key: 'follow', title: ask.title, do: `${ask.n} of the ${ask.of} comments we read ask for it. ${ask.do}`, effort: 'This week', when: 0, practice: 'more', clips: [c.id], score: 8 }) : next({ key: 'follow', title: 'Get the follow-up out this week', do: s ? 'Same song, a different moment from it. Look at what was cut from this one before filming anything.' : 'Same idea, same people, one thing different. Look at what was cut from this one before filming anything.', effort: 'Uses what you have', when: 0, practice: 'more', clips: [c.id], score: 8 });
  const after: Slide = {
    id: 'since', scene: 'moved', art: (same[0] ?? last ?? c).id,
    say: { kicker: old ? 'What’s gone up this month' : 'What’s gone up since', head: s && same.length ? `${cap(words(same.length))} ${same.length === 1 ? 'follows' : 'follow'} it up.\nKeep going.` : since.length ? (s ? 'None of them\nfollow it up.' : 'Now make one\nthat follows it up.') : p.age <= 3 ? 'It’s early.\nGet the next one ready.' : 'People came.\nNothing else was waiting.' },
    data: { big: String(since.length), line: `${since.length === 1 ? 'upload' : 'uploads'} in ${ago}`, facts: [{ n: short(c.views), label: long ? 'views on it' : `views on ${name}` }, ...(s ? [{ n: String(same.length), label: 'with the same song' }] : []), { n: A.quietAll ? cap(plural(A.quietAll, 'day')) : 'Today', label: 'since the last upload' }] },
    next: same.length >= 3 ? undefined : follow,
  };

  /* 3. One song, every way in to it. */
  const ways = s ? waysIn(s, c).filter(w => w.n || w.name !== 'A live take' || liveFits(A)) : [], there = ways.filter(w => w.n).length, gaps = ways.filter(w => !w.n);
  const doors: Slide | null = !s ? null : {
    id: 'ways', scene: 'score', art: c.id,
    say: { kicker: `${s.name}, and every way in to it`, head: there === 5 ? 'Every way in is there.\nJoin them up.' : there <= 1 ? 'One way in.\nPeople need more.' : `${cap(words(there))} ways in.\n${cap(words(5 - there))} still to make.` },
    data: { cols: ways.map(w => ({ name: w.name, verdict: w.n ? 'done' : 'missing', tag: w.n ? 'There' : 'Make this', clip: w.clip?.id, proof: w.clip ? `${short(w.clip.views)} views${w.n > 1 ? `, and ${words(w.n - 1)} more` : ''}` : w.make })), said: [] },
    next: next({ key: 'shelf', title: `One playlist for ${s.name}`, do: 'Every version in it, the big one first. Put it at the top of the channel while people are here.', effort: 'This week', practice: 'playlists', clips: [c.id], score: 7 }),
  };

  /* 3b. The channel has to be ready before anything new goes up. */
  const checks = readyFor(read, s, full && c.short ? full : c), bad = checks.filter(k => !k.ok).length;
  const ready: Slide | null = checks.length < 3 ? null : {
    id: 'ready', scene: 'ready', art: (full ?? c).id,
    say: { kicker: 'Before anything new goes up', head: !bad ? 'The channel’s ready.\nNow give them more.' : 'Get the channel ready.\nNothing to film.' },
    data: { big: String(bad || checks.length), line: bad === checks.length ? 'basics to fix first' : bad ? `of ${checks.length} basics to fix first` : 'basics, all in place', rows: [...checks].sort((p, q) => Number(p.ok) - Number(q.ok)).map(k => ({ name: k.name, ok: k.ok, text: k.ok ? k.is : k.fix })) },
  };

  /* 4. What people say under it is the brief for the next one. */
  const under = { ...read, remarks: read.remarks.filter(r => (s ? [...s.versions, ...s.shorts].some(v => v.id === r.videoId) : r.videoId === c.id)) }, lines = fanLines(under, A.clips, 3).slice(0, 4), themes = fanThemes(under);
  const said: Slide | null = lines.length < 3 ? null : {
    id: 'fans', scene: 'fans', art: c.id,
    say: { kicker: `What people say about ${s?.name ?? name}`, head: themes[0] ? `They talk about ${themes[0].name}.\nMake the next one about that.` : 'Read these before\nyou make the next one.' },
    // Which quotes make it through isn't known until they've been translated, so the headline stays as it is.
    data: { keep: true, quotes: lines.map(f => ({ text: f.text, likes: short(f.likes), label: A.clips.find(q => q.id === f.videoId)?.label ?? '', year: f.at.slice(0, 4), clip: f.videoId })), themes: themes.slice(0, 4).map(h => ({ name: cap(h.name), n: h.n, share: h.n / themes[0].n })), read: under.remarks.length },
  };

  /* 5. The plan, in the order it's worth doing. Nothing gets commissioned until it's earned. */
  const cheap = gaps.find(w => w.name === 'The words') ?? gaps.find(w => w.name === 'A live take') ?? gaps.find(w => w.name !== 'The main video'), step = (when: string, title: string, how: string, tag: string, clip?: string, tone = 'good', know = '') => ({ when, name: title, how, tag, clip, views: '', tone, know });
  const comes = A.coming?.name ?? (A.now - t(era.end) < 0 || era.named && A.now - t(era.drop ?? era.start) < 300 * DAY ? eraLabel(era) : null), g: PracticeKey = 'more';
  const plan: Slide = {
    id: 'window', scene: 'roll', art: newest.id, say: { kicker: 'The next four weeks', head: 'Cheapest first.\nSpend only if it holds.', punch: comes && s && ` ${flat(comes)} `.includes(` ${flat(s.name)} `) ? 'By week four, every one of these should point to the rest of the record.' : comes ? `By week four, every one of these should mention ${comes}.` : 'By week four, every one of these should point to what’s next.' },
    data: { steps: [
      step('Today', 'Join it up', c.short ? 'Related video, pinned comment, first in the playlist.' : 'Pinned comment, first line of the description, first in the playlist.', 'Ten minutes', c.id, 'good', `${full && c.short ? 'the full video' : onto} climbs too.`),
      step('This week', 'Two more Shorts', c.short ? 'Same moment from another angle, then the bit just after it.' : 'The two best moments from the video. Link both back.', 'Use what you have', (s?.shorts.find(q => q.id !== c.id) ?? by(A.shorts.filter(q => q.id !== c.id && A.now - t(q.at) < 365 * DAY))[0])?.id, 'good', A.shorts.length > 4 ? `they pass ${short(median(A.shorts.map(q => q.views)))}, a typical Short here.` : 'they send people to the full video.'),
      step('Next week', cheap ? cheap.name : 'The artist joins in', cheap ? cheap.make : 'Reply to the best comments on camera. Remake the best version a fan has made.', 'Quick to make', cheap ? undefined : full?.id, cheap ? 'new' : 'good', 'views keep coming after the first week.'),
      step('Weeks two to four', 'Send them on', `Everyone who came for this should meet ${onto}. Link it from all of the above.`, 'Every time', newest.id, 'good', `${onto} gains views each week.`),
      // Learned from Elyanna: paid views stop the day the money does. The places already watching for nothing are where it's worth spending.
      s && !gaps.find(w => w.name === 'The main video') ? step('If it’s still moving', 'Put money behind it', 'Only in countries already watching without ads. YouTube Studio shows which.', 'Only then', undefined, 'new', 'views hold up after the ads stop.')
        : step('If it’s still moving', s ? 'Make the video' : 'Make the bigger one', 'A proper shoot, or a premiere. Not before.', 'Only then', undefined, 'new', 'at least two of the steps before this worked.'),
    ], guide: PRACTICE[g].line, link: guideLink(g) },
  };
  // Nobody needs telling to follow it up when they already have. Then it's the version that's missing.
  const TITLE: Record<string, string> = { 'The words': 'Put the words on screen', 'A live take': 'Put a live version up', 'How it was made': 'Show how it was made', 'Shorts from it': 'Cut Shorts from it' };
  const reply = next({ key: 'reply', title: 'Get the artist in the comments', do: 'Reply to the top ten today, from the artist’s account. Ask what people want next.', effort: 'This week', practice: 'comments', clips: [c.id], score: 6 });
  const make = ask || same.length < 3 ? follow : cheap ? next({ key: 'version', title: TITLE[cheap.name], do: cheap.make, effort: 'Uses what you have', when: 1, practice: 'formats', clips: [c.id], score: 8 }) : reply;
  const names = checks.filter(k => !k.ok && k.name !== 'A next video').map(k => ({ 'A playlist': 'a playlist', Subtitles: 'subtitles', 'Both spellings': 'both spellings in the title', 'A welcome': 'a video for new visitors' }[k.name]!));
  const fix = names.length >= 2 ? next({ key: 'ready', title: 'Get the channel ready', do: `${cap(names.slice(0, -1).join(', '))} and ${names[names.length - 1]}. Do it before anything new goes up.`, effort: 'This week', practice: 'playlists', clips: [c.id], score: 8.5 }) : null;
  const moves = [join, fix ?? doors?.next ?? reply, make].filter((m, i, xs) => xs.findIndex(q => q.key === m.key) === i);
  return { slides: [hit, after, doors, ready, said, plan].filter((x): x is Slide => !!x), moves, cover: [old ? `${name} is back.` : p.times >= 2 ? `${name} is taking off.` : `Back ${name}.`, 'Here’s what to do next.'], pages: ['cover', 'today', 'moment', 'since', 'ways', 'ready', ...(s ? [] : ['shorts']), 'fans', 'window', 'moves'] };
}
/** For the first question: why we'd start here. */
export const hotWhy = (p: Pick) => `${nameOf(p.clip)} has ${run(p.times)} times the usual views. Move now.`;
