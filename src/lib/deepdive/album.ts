/**
 * Planning a record. The part people most need spelled out: what was missing last time, when each thing goes out,
 * what to have in hand before it starts, and YouTube's own release checklist written for this artist.
 *
 * The second-video window (one to two weeks) is ours, from the campaigns we've studied. Everything credited to
 * YouTube is from its release guides, read 25 December 2026.
 */
import { followUps } from './angle';
import { cap, DAY, day, list, planStart, short, t, words, type Analysis } from './analyse';
import { guideLink } from './practice';
import { secondOf, type Extras } from './story';
import type { Answers, ChannelRead, Clip, Era, Slide } from './types';
import type { World } from './world';

const WEEK = 7 * DAY;
type Ev = { lane: 'main' | 'second' | 'shorts' | 'channel'; at: number; to?: number; name: string; what: string };

/** The last record, song by song: which kinds of video each one got, and which it didn't. */
export function kitSlide(A: Analysis, era: Era, punch: string): { slide: Slide | null; last: Era; full: boolean } {
  /* Last time, song by song. */
  // Only songs that arrived with the record. An old single re-cut that month isn't part of it.
  const newIn = (e: Era) => Array.from(new Set(e.clips.filter(c => c.song).map(c => c.song!))).filter(k => { const vs = A.songs.get(k)?.versions ?? []; return vs.length > 0 && Math.min(...vs.map(v => t(v.at))) >= t(e.start) - 30 * DAY; });
  const recs = [...A.eras].reverse().filter(e => e.kind !== 'singles'), last = recs.find(e => newIn(e).length >= 5) ?? recs.find(e => newIn(e).length >= 3) ?? era;
  const inLast = newIn(last);
  const best = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views)[0];
  const rows = inLast.map(k => A.songs.get(k)!).filter(Boolean).map(s => {
    const v = (fs: string[]) => best(s.versions.filter(c => !c.short && fs.includes(c.fmt)));
    const cells = [v(['omv']), v(['lyric', 'visualiser', 'audio']), v(['live', 'acoustic', 'bts', 'remix']), best(s.shorts)];
    return { song: s.name, top: best(s.versions)?.views ?? 0, cells: cells.map(c => (c ? short(c.views) : null)), n: cells.filter(Boolean).length };
  }).sort((p, q) => q.top - p.top).slice(0, 6);
  const full = rows.filter(r => r.n === 4).length, thin = rows.filter(r => r.n <= 2).length;
  // A whole column missing says more than a count of gaps.
  const none = ['official video', 'lyric video or visualiser', 'live version', 'Short'].map((what, i) => ({ what, i })).filter(q => rows.every(r => !r.cells[q.i])), hasAll = ['an official video', 'a lyric video or visualiser', 'a live version', 'a Short'].filter((_, i) => rows.every(r => r.cells[i]));
  const slide: Slide | null = rows.length >= 3 ? {
    id: 'kit', scene: 'kit',
    art: A.songs.get(inLast.find(k => A.songs.get(k)?.name === rows[0].song) ?? '')?.versions.sort((p, q) => q.views - p.views)[0]?.id,
    say: {
      kicker: `${cap(last.name)} · the biggest songs, and what each one got`,
      head: none.length ? `${hasAll.length ? `Every song had ${hasAll[0]}.` : 'Look down the empty column.'}\nNone had a ${none[0].what}.` : full === rows.length ? 'Every big song got the full set.\nDo that again.' : full ? `${cap(words(full))} ${full === 1 ? 'song' : 'songs'} got everything.\n${cap(words(rows.length - full))} had gaps.` : `No song got the full set.\n${thin ? `${cap(words(thin))} had one or two.` : 'Each was missing one.'}`,
      punch,
    },
    data: { cols: ['Official video', 'Lyric or visualiser', 'Live or another take', 'Shorts'], rows: rows.map(r => ({ song: r.song, cells: r.cells })) },
  } : null;
  return { slide, last, full: full === rows.length };
}

export function buildAlbum(read: ChannelRead, A: Analysis, era: Era, E: Extras, W: World, ans: Answers): Slide[] {
  const slides: Slide[] = [];
  const name = ans.nextName || 'the next album', R = ans.nextDate ? t(`${ans.nextDate}T12:00:00Z`) : null, dated = !!R && R > A.now + 5 * DAY;
  const has = (k: Answers['have'][number]) => ans.have.includes(k);

  const { slide, last } = kitSlide(A, era, `Pick three songs from ${name} now. Give each one all four.`);
  if (slide) slides.push(slide);

  /* The release map. */
  const start = planStart(A.now), zero = dated ? R! : A.now + 20 * WEEK, weeks = Math.floor((zero - A.now) / WEEK);
  const want = ans.singles ? Number(ans.singles) : weeks >= 16 ? 3 : weeks >= 10 ? 2 : weeks >= 6 ? 1 : 0;
  const n = Math.min(want, Math.max(0, Math.floor((weeks - 2) / 3))), step = n ? Math.min(6, Math.floor((weeks - 1) / n)) : 0;
  const out = era.kind === 'singles' && A.now - t(era.clips[era.clips.length - 1].at) < 150 * DAY ? E.eraSongs.map(s => ({ s, longs: s.versions.filter(v => !v.short && v.fmt !== 'bts') })).filter(o => o.longs.length === 1).sort((p, q) => q.longs[0].views - p.longs[0].views) : [];
  const other = W.series ? `the next ${W.series.name}` : has('live') ? 'live' : has('bts') ? 'from the studio' : has('phone') ? 'one take, one room' : 'lyric video';
  // Straight after a big video goes whatever this channel has shown works. The later ones can come from what they've filmed.
  const { pick, after } = secondOf(A), quickly = !W.series && pick ? cap(after.replace(/^(?:a|one) /, '').replace(/^song live$/, 'live')) : cap(other);
  const ev: Ev[] = [];
  const pairUp = (at: number, title: string) => {
    ev.push({ lane: 'main', at, name: title, what: 'Official video, as a Premiere' });
    ev.push({ lane: 'second', at: at + 10 * DAY, name: title, what: quickly });
    ev.push({ lane: 'shorts', at: Math.max(start, at - 12 * DAY), to: at + 8 * DAY, name: 'Every few days', what: 'Teasers, then moments from the video' });
  };
  // Songs already out that only ever had one version can carry the wait.
  if (!n) out.slice(0, 2).forEach((o, i) => { const at = start + (2 + i * 8) * DAY; if (at < zero - 5 * DAY) ev.push({ lane: 'second', at, name: o.s.name, what: `Already out. ${cap(other)} next` }); });
  for (let i = 0; i < n; i++) pairUp(zero - (n - i) * step * WEEK, `Single ${i + 1}`);
  ev.push({ lane: 'channel', at: start, name: 'Clear the path', what: `The biggest videos point to ${name}` });
  ev.push({ lane: 'channel', at: zero - 14 * DAY, name: 'Trailer up', what: 'New banner. The trailer becomes the featured video' });
  ev.push({ lane: 'main', at: zero, name: cap(name), what: 'The main video, as a Premiere' });
  ev.push({ lane: 'channel', at: zero, name: 'Album playlist', what: 'At the top of the channel, from day one' });
  ev.push({ lane: 'second', at: zero + 10 * DAY, name: 'The main song', what: quickly });
  ev.push({ lane: 'shorts', at: Math.max(start, zero - 21 * DAY), to: zero + 14 * DAY, name: 'Every few days', what: 'All using the same clip of the song' });
  const film = ans.moment === 'show' ? 'From the launch show' : ans.moment === 'film' ? 'From the film' : has('live') || W.series ? cap(other) : 'Another take';
  if (ans.moment === 'none') ev.push({ lane: 'main', at: zero + 5 * DAY, name: has('live') || A.formats.some(q => q.fmt === 'live') ? 'A filmed launch show' : 'One room, filmed properly', what: 'Our suggestion. The songs come out one by one after' });
  [31, 52, 73].forEach((d, i) => ev.push({ lane: 'second', at: zero + d * DAY, name: ['An album song', 'Another album song', 'And another'][i], what: film }));
  ev.push({ lane: 'shorts', at: zero + 21 * DAY, to: zero + 84 * DAY, name: 'One a week', what: 'Each linked to a full song' });
  if (ans.moment === 'show' || ans.moment === 'film') ev.push({ lane: 'main', at: zero + 5 * DAY, name: ans.moment === 'show' ? 'Launch show' : 'The film', what: 'In full, for the fans' });
  const say = (x: number) => { if (dated) return day(x); const w = Math.round((x - zero) / WEEK); return w === 0 ? (Math.abs(x - zero) < 2 * DAY ? 'Release day' : x > zero ? `+${Math.round((x - zero) / DAY)} days` : 'That week') : w < 0 ? `${-w} ${w === -1 ? 'week' : 'weeks'} before` : `${w} ${w === 1 ? 'week' : 'weeks'} after`; };
  // Read across the top: the moments, in order. Each event sits under the moment it belongs to.
  const singlesAt = ev.filter(e => e.lane === 'main' && /^Single/.test(e.name)).map(e => e.at), firstBig = singlesAt[0] ?? zero;
  const moments: { name: string; when: string; from: number; to: number; big?: boolean }[] = [];
  if (singlesAt.length) moments.push({ name: 'Set up', when: 'Before anything goes out', from: -Infinity, to: firstBig - 13 * DAY });
  else moments.push({ name: 'Between now and then', when: dated ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'}` : 'The run-up', from: -Infinity, to: zero - 2 * DAY });
  singlesAt.forEach((at, i) => moments.push({ name: `Single ${i + 1}`, when: say(at), from: at - 13 * DAY, to: singlesAt[i + 1] ? singlesAt[i + 1] - 13 * DAY : zero - 22 * DAY }));
  if (singlesAt.length) moments.push({ name: 'Album week', when: say(zero), from: zero - 22 * DAY, to: zero + 8 * DAY, big: true });
  else moments.push({ name: 'Album week', when: say(zero), from: zero - 2 * DAY, to: zero + 8 * DAY, big: true });
  moments.push({ name: 'The month after', when: 'While it’s still new', from: zero + 8 * DAY, to: zero + 38 * DAY }, { name: 'Months two and three', when: 'Keep songs arriving', from: zero + 38 * DAY, to: Infinity });
  for (let i = moments.length - 1; i >= 0; i--) if (!ev.some(e => e.at >= moments[i].from && e.at < moments[i].to)) moments.splice(i, 1);
  const f = followUps(A, era), quick = f.filter(q => q.gap !== null && q.gap <= 14).length;
  const missed = !A.shorts.length ? 'shorts' : 'second';
  const lanes: [Ev['lane'], string][] = [['main', 'Main videos'], ['second', 'Second versions'], ['shorts', 'Shorts'], ['channel', 'The channel']];
  slides.push({
    id: 'map', scene: 'map', art: (E.heroes[1] ?? E.heroes[0])?.id,
    say: {
      kicker: dated ? `${cap(name)} · out ${day(zero, true)}` : `${cap(name)} · set the date and these follow`,
      head: missed === 'shorts' ? 'Same big videos.\nShorts all the way through.' : `Every big video\ngets a second one.`,
      punch: missed === 'shorts' ? 'The marked row is the new part. There are no Shorts on the channel today.' : f.length >= 2 && quick / f.length <= 0.5 ? `The marked row is the new part. Last time ${!quick && f.length === 2 ? 'neither big video' : `${quick ? words(quick) : 'none'} of the ${words(f.length)} big videos`} had anything full-length within two weeks.` : 'The marked row is what keeps each song going after its first week.',
    },
    data: { cols: moments.map(m => ({ name: m.name, when: m.when, big: m.big })), lanes: lanes.map(([key, label]) => ({ key, label, hot: key === missed, cells: moments.map(m => ev.filter(e => e.lane === key && e.at >= m.from && e.at < m.to).sort((p, q) => p.at - q.at).map(e => ({ when: e.to ? `${say(e.at)} on` : say(e.at), name: e.name, what: e.what }))) })) },
  });

  /* What to have in hand. */
  const count = (l: Ev['lane']) => ev.filter(e => e.lane === l).length, before = (d: number) => (dated ? (zero - d * DAY < start + 3 * DAY ? 'Now' : `By ${day(zero - d * DAY)}`) : `${Math.round(d / 7)} weeks before`);
  const mains = ev.filter(e => e.lane === 'main' && !/show|film/i.test(e.name + e.what)).length, seconds = count('second');
  const oneDay = ans.moment === 'show' ? 'Film the launch show properly, once. The full show, the single songs and most of the Shorts all come from it.' : ans.moment === 'film' ? 'Shoot the film so each song stands alone. Then it feeds the whole plan, not one night.' : `One filmed day covers ${quickly === cap(other) ? 'the second versions' : 'the later songs'} and most of the Shorts. ${E.places.length || W.places.length ? 'It can be a show you’re already playing.' : 'One room is enough.'}`;
  slides.push({
    id: 'pack', scene: 'pack', art: (A.formats.find(q => q.fmt === 'live')?.best ?? E.heroes[0] ?? A.top[0])?.id,
    say: { kicker: `What to have in hand for ${name}`, head: 'Make it once.\nUse it for months.', punch: oneDay },
    data: { rows: [
      { n: String(mains), what: `Official ${mains === 1 ? 'video' : 'videos'}`, detail: n ? `${cap(words(n))} ${n === 1 ? 'single' : 'singles'} and the album’s main video` : 'For the song that leads the album', by: n && !dated ? `First: ${say(zero - n * step * WEEK - 14 * DAY)}` : n ? `First by ${day(zero - n * step * WEEK - 14 * DAY)}` : before(14) },
      { n: String(seconds), what: 'Second versions', detail: out.length && !n ? `${list(out.slice(0, 2).map(o => o.s.name))} first, then songs from the album` : 'One per single, then one every three weeks', by: (() => { const f1 = Math.min(...ev.filter(e => e.lane === 'second').map(e => e.at)); return dated ? `First by ${day(f1)}` : `First: ${say(f1)}`; })() },
      { n: '1', what: 'Trailer', detail: '30 to 60 seconds, two weeks before release', by: before(14) },
      { n: '1', what: 'Clip of the song', detail: 'The same few seconds on every teaser Short, so they collect in one place', by: before(28) },
      { n: '12', what: 'Shorts to start', detail: 'Performance, behind the scenes, the hook, one that invites fans to join in', by: before(21) },
    ] },
  });

  /* YouTube's release checklist, checked against what we can see. */
  const prem = E.heroes.some(c => c.premiere), trailer = last.clips.some(c => c.fmt === 'trailer') || era.clips.some(c => c.fmt === 'trailer');
  const lists = read.playlists, had = lists?.some(p => p.title.toLowerCase().includes(last.name.toLowerCase())) ?? null;
  const it = (text: string, seen?: boolean | null) => ({ text, seen: seen ?? null });
  slides.push({
    id: 'check', scene: 'check', art: (W.lines[2]?.clip ?? E.heroes[2] ?? A.top[1])?.id,
    say: { kicker: 'YouTube’s release checklist', head: `Before. On the day. After.\nTick these off for ${name}.` },
    data: { cols: [
      { name: 'Before', link: guideLink('tease'), items: [it('Trailer up two weeks out, set as the featured video', trailer), it('Same song clip on every teaser Short, so fans can use it early'), it('Pre-save link and new banner on the channel'), it('Featured artists added as collaborators. YouTube says similar-sized channels saw about 25% more views in the first weeks')] },
      { name: 'On the day', link: guideLink('premiere'), items: [it(`Premiere the main video, with ${A.artist} in the chat`, prem), it('Album playlist at the top of the channel', had), it('One Short that links straight to the Premiere'), it('Everything else goes up later. Don’t post it all at once')] },
      { name: 'After', link: guideLink('formats'), items: [it('A full-length video every few weeks: live, lyric, demo, remix'), it('Every Short linked to a full video, using Related video'), it('Save the best fan Shorts into a playlist'), it('Reply to comments and pin one that says where to go next')] },
    ] },
  });
  return slides;
}
