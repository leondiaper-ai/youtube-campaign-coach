/**
 * What people watch while the deck is being made: the channel in big numbers, one at a time. Exact figures, because
 * 4,412,867 is more fun to watch than 4.4M. Each one says something the deck builds on, and YouTube's advice goes between.
 */
import { cap, DAY, days, list, month, plural, short, t, words, type Analysis } from './analyse';
import type { ChannelRead, Clip } from './types';

export type Fact = { kind: 'number' | 'quote' | 'tip'; /** Counts up to this. */ n?: number; /** Or this, as it is. */ big?: string; /** Goes after the number. */ unit?: string; line?: string; note?: string; clip: { id: string; short: boolean; hd: boolean } };

export function buildFacts(read: ChannelRead, A: Analysis): Fact[] {
  const see = (c: Clip) => ({ id: c.id, short: c.short, hd: c.hd }), out: Fact[] = [], total = read.channel.views;
  const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views), vids = by(A.long.filter(c => c.fmt === 'omv')), wall = vids.length >= 4 ? vids : by(A.long);
  const year = read.channel.since.slice(0, 4), face = A.eras[A.eras.length - 1]?.cover ?? wall[0];
  if (total > 0) out.push({ kind: 'number', n: total, line: `views${year ? ` since ${year}` : ''}`, clip: see(face) });

  const songs = Array.from(A.songs.values()).map(s => { const all = [...s.versions, ...s.shorts]; return { name: s.name, n: all.reduce((k, c) => k + c.views, 0), of: all.length, top: by(all.filter(c => !c.short))[0] ?? by(all)[0] }; }).sort((p, q) => q.n - p.n);
  const [s] = songs;
  if (s) out.push({ kind: 'number', n: s.n, line: `on ${s.name}`, note: s.of > 1 ? `Their biggest song. ${cap(plural(s.of, 'video'))} of it.` : 'Their biggest song. One video of it.', clip: see(s.top) });

  const best = by(A.shorts)[0], mid = by(A.shorts)[Math.floor(A.shorts.length / 2)]?.views ?? 0;
  if (best && A.shorts.length >= 5) { const k = Math.round(best.views / Math.max(1, mid)); out.push({ kind: 'number', n: best.views, line: 'views on one Short', note: k >= 3 ? `${k >= 100 ? 'More than 100' : cap(words(k))} times a typical one.` : `Out of ${A.shorts.length}.`, clip: see(best) }); }

  const three = songs.slice(0, 3), pc = Math.round(three.reduce((k, q) => k + q.n, 0) / Math.max(1, total) * 100);
  if (songs.length >= 6 && pc >= 12 && pc <= 100) out.push({ kind: 'number', n: pc, unit: '%', line: 'of all their views come from three songs', note: list(three.map(q => q.name)), clip: see(three[1].top) });

  // Not the ones the deck opens with.
  const fan = [...A.fans].reverse().find(f => f.text.length >= 24 && f.text.length <= 150), under = fan && A.clips.find(c => c.id === fan.videoId);
  if (fan && under) out.push({ kind: 'quote', big: fan.text, line: `${plural(fan.likes, 'like')}, under ${under.label}`, clip: see(under) });

  const mins = A.long.reduce((k, c) => k + c.dur, 0) / 60, hours = Math.round(mins / 60);
  if (hours >= 2) out.push({ kind: 'number', n: hours, unit: ' hours', line: 'to watch every full-length video', note: `${A.long.length.toLocaleString('en-GB')} of them, back to back.`, clip: see(wall[2] ?? wall[0]) });

  const old = by(A.long.filter(c => A.now - t(c.at) > 700 * DAY && (A.pulse[c.id]?.last30 ?? 0) >= 10))[0];
  if (old) { const n = A.pulse[old.id].last30; out.push({ kind: 'number', ...(n >= 100 ? { big: '100+' } : { n }), line: `new comments on ${old.label} last month`, note: `It came out in ${old.at.slice(0, 4)}.`, clip: see(old) }); }

  const byMonth = new Map<string, number>(); A.clips.forEach(c => byMonth.set(c.at.slice(0, 7), (byMonth.get(c.at.slice(0, 7)) ?? 0) + 1));
  const top = Array.from(byMonth.entries()).sort((p, q) => q[1] - p[1])[0];
  if (top && top[1] >= 5) out.push({ kind: 'number', n: top[1], line: `uploads in ${month(`${top[0]}-15T12:00:00Z`)}`, note: 'The busiest month on the channel.', clip: see(by(A.clips.filter(c => c.at.startsWith(top[0]) && !c.short))[0] ?? wall[3] ?? wall[0]) });

  const tip = (big: string, line: string, c?: Clip): Fact => ({ kind: 'tip', big, line, clip: see(c ?? wall[0]) });
  const tips = [
    A.shorts.length ? tip('One Short a week.', 'Then do more of what works.', by(A.shorts)[1] ?? wall[1]) : tip('Start with one Short a week.', 'The good bits are already in the videos.', wall[1]),
    tip('Something full-length every few weeks.', (A.quietLong ?? 0) > 45 ? `The last one here was ${days(A.quietLong!)} ago.` : 'Live, lyric video, remix, behind the scenes.', wall[3]),
    tip('Link every Short to the full video.', 'It takes a minute, in YouTube Studio.', wall[4]),
  ];
  // Two or three numbers, then one thing worth knowing.
  return out.flatMap((f, i) => (i % 3 === 2 && tips.length ? [f, tips.shift()!] : [f]));
}
