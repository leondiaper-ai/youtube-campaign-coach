/**
 * The working, as tables. People open this to check something, so it's figures first and hardly any sentences.
 * It leads with the audit: the biggest videos, what sits behind each one, and what isn't there.
 */
import { cap, DAY, day, daysBetween, median, short, t, type Analysis } from './analyse';
import { kindsOf } from './chapters';
import { bigSongs, eraBig, eraLabel } from './direct';
import { SEEN, tuneRows } from './profile';
import { guideLink, PRACTICE } from './practice';
import type { Cell, ChannelRead, Clip, Era, Format, Table } from './types';

const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
const pct = (n: number, of: number) => (of ? `${(n / of * 100).toFixed(1)}%` : '–');
const full = (n: number) => n.toLocaleString('en-GB');
const NAME: Partial<Record<Format, string>> = { omv: 'Official videos', lyric: 'Lyric videos', visualiser: 'Visualisers', audio: 'Audio', live: 'Live', acoustic: 'Acoustic', bts: 'Behind the scenes', remix: 'Remixes', interview: 'Interviews', documentary: 'Films', cover: 'Covers', trailer: 'Trailers', other: 'Other' };
/** For a DJ, the column that matters is whether the song's been cut out of a set. */
const DJ_BACKING: typeof BACKING = [{ label: 'Visuals', fmts: ['visualiser', 'lyric'] }, { label: 'From a set', fmts: ['live'] }, { label: 'Remix', fmts: ['remix', 'acoustic'] }, { label: 'Making of', fmts: ['bts', 'documentary'] }, { label: 'Shorts', fmts: null }];
export const BACKING: { label: string; fmts: Format[] | null }[] = [{ label: 'Lyric or visualiser', fmts: ['lyric', 'visualiser'] }, { label: 'Live', fmts: ['live'] }, { label: 'Acoustic or remix', fmts: ['acoustic', 'remix'] }, { label: 'Making of', fmts: ['bts', 'documentary'] }, { label: 'Shorts', fmts: null }];
const none: Cell = { v: 'Not found', tone: 'no' };

/** The biggest songs against everything that could sit behind them. The lead video never counts as its own support. */
export function backing(A: Analysis, n = 10): { song: string; id: string; views: number; found: Clip[][] }[] {
  return bigSongs(A, n).map(s => { const v = A.songs.get(s.key)!, rest = v.versions.filter(c => !c.short && c.id !== s.id); return { song: s.name, id: s.id, views: s.views, found: (A.dj ? DJ_BACKING : BACKING).map(b => (b.fmts ? by(rest.filter(c => b.fmts!.includes(c.fmt))) : by(v.shorts))) }; });
}

export function numbers(read: ChannelRead, A: Analysis, era: Era): Table[] {
  const out: Table[] = [], ch = read.channel, seen = A.clips.reduce((n, c) => n + c.views, 0), add = (x: Table | null | false) => { if (x && x.rows.length) out.push(x); };
  const year = A.clips.filter(c => A.now - t(c.at) < 365 * DAY), quarter = A.clips.filter(c => A.now - t(c.at) < 90 * DAY);

  const back = A.dj ? DJ_BACKING : BACKING, B = backing(A), holes = B.reduce((k, r) => k + r.found.filter(f => !f.length).length, 0);
  add({
    as: 'dots', tab: 'Songs', heading: 'What’s behind the biggest videos', big: [{ n: String(holes), label: `of ${B.length * back.length} not found` }, ...back.map((b, i) => ({ n: `${B.filter(r => !r.found[i].length).length}/${B.length}`, label: b.fmts ? `have no ${b.label === 'Live' ? 'live version' : b.label === 'Making of' ? 'making of' : b.label.toLowerCase()}` : 'have no Shorts' }))],
    cols: ['Song', 'Views', ...back.map(b => b.label), 'Missing'],
    rows: B.map(r => [{ v: r.song, id: r.id }, short(r.views), ...r.found.map((f): Cell => (f.length ? { v: `${f.length} · ${short(f[0].views)}`, tone: 'yes', id: f[0].id } : none)), { v: String(r.found.filter(f => !f.length).length), tone: r.found.every(f => f.length) ? 'yes' : undefined }]),
    note: 'How many we found, and the views on the best one. Not found means not on this channel. No song needs all five.',
  });

  const T = tuneRows(A);
  add({
    as: 'dots', tab: 'Checks', heading: 'The ten biggest, checked against YouTube’s advice', big: T.cols.map((c, i) => ({ n: `${T.rows.filter(r => r.ok[i] === false).length}/${T.rows.length}`, label: c.short })),
    cols: ['Video', 'Views', ...T.cols.map(c => c.name)], rows: T.rows.map(r => [{ v: r.label, id: r.id }, short(r.views), ...r.ok.map((k): Cell => (k === null ? '–' : { v: k ? 'Yes' : 'No', tone: k ? 'yes' : 'no' }))]),
    note: `${SEEN} A dash means we couldn’t tell.`,
  });

  add({
    as: 'tiles', tab: 'Channel', heading: 'The channel', cols: ['', ''], rows: ([
      ['Subscribers', ch.subs === null ? 'Hidden' : full(ch.subs)], ['Views, all time', full(ch.views)],
      ['Full-length videos', full(A.long.length)], ['Shorts', full(A.shorts.length)], ['Uploads in the last 12 months', full(year.length)], ['Uploads in the last 90 days', full(quarter.length)],
      ['Last upload', A.last ? A.quietAll === 0 ? 'Today' : day(A.last.at, true) : '–'], ['Last full-length video', A.lastLong ? A.quietLong === 0 ? 'Today' : day(A.lastLong.at, true) : '–'],
      ...(read.playlists ? [['Playlists', `${read.playlists.length}${read.playlists.length >= 50 ? ' or more' : ''}`]] : []), ['Channel started', ch.since ? day(ch.since, true) : '–'],
    ] as Cell[][]),
    note: `We read ${full(A.clips.length)} uploads${ch.views ? `. They hold ${pct(Math.min(seen, ch.views), ch.views)} of the channel’s views` : ''}.`,
  });

  const top = A.top.slice(0, 10); let run = 0;
  top.forEach(c => { run += c.views; });
  add({ as: 'bars', tab: 'Views', heading: 'Where the views are', cols: ['Video', 'Year', 'Views', 'Share'], rows: top.map(c => [{ v: c.label, id: c.id }, c.at.slice(0, 4), short(c.views), pct(c.views, seen)]), note: `These ${top.length} hold ${pct(run, seen)} of the views on the uploads we read.` });

  const kinds = Array.from(new Set(A.long.map(c => c.fmt))).map(f => ({ f, xs: A.long.filter(c => c.fmt === f) })).sort((p, q) => median(q.xs.map(c => c.views)) - median(p.xs.map(c => c.views)));
  const line = (name: string, xs: Clip[]): Cell[] => { const v = xs.reduce((n, c) => n + c.views, 0), best = by(xs)[0]; return [{ v: name, id: best.id }, `${full(xs.length)} up, best ${short(best.views)}`, `${short(median(xs.map(c => c.views)))} typical`, pct(v, seen)]; };
  add({ as: 'bars', tab: 'Formats', heading: 'By kind of video', cols: ['Kind', 'Videos', 'Typical', 'Share of views'], rows: [...kinds.map(k => line(A.dj && k.f === 'other' ? 'Vlogs and the rest' : A.dj && k.f === 'live' ? 'Sets' : NAME[k.f] ?? 'Other', k.xs)), ...(A.shorts.length ? [line('Shorts', A.shorts)] : [])], note: 'Typical is the middle video, so one hit can’t skew it. The bar is share of views. All years.' });

  const fans = (Object.entries(A.steer) as [Format, NonNullable<typeof A.steer[Format]>][]).sort(([, p], [, q]) => Number(q.why === 'ask') - Number(p.why === 'ask') || q.n - p.n);
  add({
    tab: 'Fans', heading: 'What the comments point to', cols: ['Kind of video', 'Fans', 'Comments', 'How it does here'],
    rows: fans.map(([f, s]) => { const xs = A.long.filter(c => c.fmt === f); return [NAME[f] ?? 'Other', s.why === 'ask' ? 'Ask for it' : f === 'lyric' ? 'Talk about the words' : 'Talk about the videos', `${full(s.n)} of ${full(s.of)}`, xs.length ? `${short(median(xs.map(c => c.views)))} typical, ${full(xs.length)} up` : 'Not tried yet']; }),
    note: 'Counted by keyword in the comments we read, on the biggest and newest videos. Three people asking is the least we count, more where there are more comments. A steer, not proof.',
  });

  const K = kindsOf(A, read.channel.name);
  const most = Math.max(1, ...K.map(k => k.mid));
  add(K.length > 1 && { as: 'bars', tab: 'Shorts', heading: 'Shorts, by what’s in them', cols: ['Kind', 'Shorts', 'Typical views', 'Against the best'], rows: K.map(k => [cap(k.name), `${full(k.n)} ${k.n === 1 ? 'Short' : 'Shorts'}`, `${short(k.mid)} typical`, pct(k.mid, most)]), note: 'Recent ones, sorted by their captions. Read it as a guide.' });

  /* The last campaign: each song, and how long it waited for a second video. */
  const E = eraBig(A, era, 12).map(s => { const v = A.songs.get(s.key)!.versions.filter(c => !c.short && c.fmt !== 'trailer').sort((p, q) => t(p.at) - t(q.at)), first = v[0], then = v.find(c => t(c.at) > t(first.at) + DAY); return { s, first, then, wait: then ? daysBetween(first.at, then.at) : null }; }).sort((p, q) => t(p.first.at) - t(q.first.at));
  const inTime = E.filter(e => e.wait !== null && e.wait <= 14).length;
  add(E.length > 1 && {
    tab: 'Last campaign', heading: cap(eraLabel(era)), big: [{ n: `${inTime}/${E.length}`, label: 'songs had a second video within two weeks' }, { n: String(era.clips.filter(c => !c.short).length), label: 'full-length videos' }, { n: String(era.clips.filter(c => c.short).length), label: 'Shorts' }],
    cols: ['Song', 'First video', 'Views', 'Premiere', 'Second video', 'Wait'], rows: E.map(e => [{ v: e.s.name, id: e.first.id }, day(e.first.at, true), short(e.first.views), e.first.premiere ? { v: 'Yes', tone: 'yes' } : 'No', e.then ? { v: cap((NAME[e.then.fmt] ?? 'Other').replace(/s$/, '')), id: e.then.id } : none, e.wait === null ? '–' : { v: `+${e.wait} days`, tone: e.wait <= 14 ? 'yes' : undefined }]),
    note: 'Two weeks is our own yardstick, not a YouTube rule.',
  });

  add(A.eras.length > 1 && { tab: 'Campaigns', heading: 'Every campaign we found', cols: ['Campaign', 'Started', 'Out', 'Full-length', 'Shorts', 'Biggest'], rows: [...A.eras].reverse().map(e => { const best = by(e.clips.filter(c => !c.short))[0]; return [cap(e.name), day(e.start, true), e.drop ? day(e.drop, true) : '–', String(e.clips.filter(c => !c.short).length), String(e.clips.filter(c => c.short).length), best ? { v: short(best.views), id: best.id } : '–']; }) });

  const now = new Date(A.now).getUTCFullYear(), years = Array.from({ length: 6 }, (_, i) => now - i).map(y => ({ y, xs: A.clips.filter(c => c.at.startsWith(String(y))) })).filter(q => q.xs.length);
  const sum = (xs: Clip[]) => xs.reduce((n, c) => n + c.views, 0), peak = Math.max(1, ...years.map(q => sum(q.xs)));
  add(years.length > 1 && { as: 'bars', tab: 'Years', heading: 'Year by year', cols: ['Year', 'Uploads', 'Views on them now', 'Against the best year'], rows: years.map(q => [String(q.y), `${full(q.xs.filter(c => !c.short).length)} full-length, ${full(q.xs.filter(c => c.short).length)} Shorts`, short(sum(q.xs)), pct(sum(q.xs), peak)]) });
  return out;
}

/** The small print, kept to a line each. */
export const smallPrint = (read: ChannelRead, used: string[]): { heading: string; rows?: [string, string][]; text?: string }[] => [
  { heading: 'YouTube’s guides behind the advice', rows: Array.from(new Set(used)).map(p => [PRACTICE[p as keyof typeof PRACTICE].line, guideLink(p)]) },
  { heading: 'How to read this', rows: [['Source', `Public YouTube figures, read ${day(read.at, true)}`], ['Views', 'Totals to date, so older videos have had longer'], ['Campaigns', 'From the first single to 90 days after release'], ['Can’t be seen from outside', 'Watch time, traffic, ads, end screens, cards, videos on other channels'], ['Before anything big', 'Have someone with Studio access check it']] },
];
