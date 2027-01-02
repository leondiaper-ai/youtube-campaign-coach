/**
 * The spine of a deep dive. One or two big ideas, said straight: what's happening, why it matters, what to do.
 * Then the pictures that prove it. The last campaign drawn as a pattern, formats down and weeks across, so the gaps show.
 * The biggest songs with the missing versions left as holes. What works, by size. Then the same pattern again, filled in.
 *
 * A live version is never the default. It's one moment in a campaign, given to the songs that earn it, and it only comes
 * up at all when `liveFits` says something points to it. “They haven't got one” is not a reason.
 */
import { cap, DAY, day, daysBetween, FORMAT_NAME, list, liveFits, median, month, planStart, short, steerLine, t, words, type Analysis } from './analyse';
import { type Make } from './agree';
import { followUps } from './angle';
import { fromSets } from './effort';
import { fanThemes, kindsOf, next } from './chapters';
import { guideLink, PRACTICE, type PracticeKey } from './practice';
import type { Extras } from './story';
import type { Answers, ChannelRead, Clip, Era, Format, Move, Next, Slide, StageCheck } from './types';

type Ctx = { read: ChannelRead; A: Analysis; era: Era; E: Extras; ans: Answers; stages: StageCheck[]; moves: Move[] };
const WEEK = 7 * DAY;
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
const WORDS: Format[] = ['lyric', 'visualiser', 'audio'], LIVE: Format[] = ['live', 'acoustic'];
/** A song called “What now?” already ends itself. */
const stop = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);
/** "the September 2024 singles" is how a spreadsheet talks. The songs are how people do. */
export const eraLabel = (e: Era) => {
  if (e.named) return e.name;
  const vs = Array.from(new Set(e.clips.filter(c => c.fmt === 'omv').sort((p, q) => t(p.at) - t(q.at)).map(c => c.label)));
  return e.kind === 'singles' && vs.length >= 2 ? `${vs[0]} to ${vs[vs.length - 1]}` : e.name;
};

/* ── What works here ─────────────────────────────────────────────── */

export type Standing = 'best' | 'good' | 'some' | 'low' | 'few' | 'new';
/** How a format does on this channel, against the best one that isn't an official video. */
export function standing(A: Analysis, fmt: Format): { is: Standing; mid: number; n: number; best?: Clip } {
  const f = A.formats.find(q => q.fmt === fmt), xs = A.long.filter(c => c.fmt === fmt), rest = A.formats.filter(q => q.fmt !== 'omv' && q.n >= 3);
  if (!f) return { is: xs.length ? 'few' : 'new', mid: median(xs.map(c => c.views)), n: xs.length, best: by(xs)[0] };
  if (f.n < 3) return { is: 'few', mid: f.mid, n: f.n, best: f.best };
  const top = Math.max(...rest.map(q => q.mid)), k = f.mid / top;
  return { is: k >= 1 ? 'best' : k >= 0.5 ? 'good' : k >= 0.2 ? 'some' : 'low', mid: f.mid, n: f.n, best: f.best };
}
/** The quick one that needs no shoot: whichever of the two does better here. */
const quick = (A: Analysis, ans?: Answers): Format => { const l = standing(A, 'lyric'), v = standing(A, 'visualiser'); return A.dj && !l.n || v.n >= 3 && v.mid > l.mid || A.steer.visualiser && !A.steer.lyric && v.is !== 'low' || ans?.asset === 'look' && l.is !== 'best' && v.is !== 'low' ? 'visualiser' : 'lyric'; };
/** Acoustic is a different artist, not just a different video. It needs one that's done all right here, or fans asking. */
const unplugs = (A: Analysis) => standing(A, 'acoustic').is !== 'low' && (standing(A, 'acoustic').n > 0 || A.steer.acoustic?.why === 'ask');
/** The other take, when live isn't it. */
export const other = (A: Analysis, ans: Pick<Answers, 'have'> & Partial<Answers>): Format => {
  if (ans.asset === 'people' && standing(A, 'bts').is !== 'low') return 'bts';
  const pool = (['acoustic', 'bts', 'remix'] as Format[]).map(f => ({ f, s: standing(A, f) })).filter(q => q.s.n >= 2 && q.s.is !== 'low').sort((p, q) => q.s.mid - p.s.mid);
  // What's done well here comes first. Then what fans ask for. Then the one anybody can film.
  const asked = (['acoustic', 'remix', 'bts'] as Format[]).filter(f => A.steer[f]?.why === 'ask' && standing(A, f).is !== 'low' && (f !== 'acoustic' || liveFits(A, ans))).sort((p, q) => A.steer[q]!.n - A.steer[p]!.n)[0];
  return pool[0]?.f ?? asked ?? (['bts', 'remix', 'visualiser', 'lyric'] as Format[]).find(f => standing(A, f).is !== 'low' && f !== quick(A, ans as Answers)) ?? 'bts';
};
const NAME: Partial<Record<Format, string>> = { omv: 'Official video', lyric: 'Lyric video', visualiser: 'Visualiser', live: 'Live', acoustic: 'Acoustic', bts: 'Behind the scenes', remix: 'Remix' };
const AN: Partial<Record<Format, string>> = { lyric: 'a lyric video', visualiser: 'a visualiser', live: 'a live version', acoustic: 'an acoustic take', bts: 'a behind-the-scenes film', remix: 'a remix' };

/* ── The big songs, and what's missing ───────────────────────────── */

export type Big = { name: string; key: string; views: number; id: string; slots: (Clip | null)[]; shorts: number };
export const SLOTS = ['Official video', 'Lyric or visualiser', 'Live or acoustic', 'Shorts'];
export function bigSongs(A: Analysis, n = 6): Big[] {
  return Array.from(A.songs.values()).map((s): Big | null => {
    const long = s.versions.filter(v => !v.short && v.fmt !== 'trailer'), top = by(long)[0], pick = (fs: Format[]) => by(long.filter(v => fs.includes(v.fmt)))[0] ?? null;
    return top ? { name: s.name, key: s.key, views: top.views, id: top.id, slots: [pick(['omv']), pick(WORDS), pick(LIVE), by(s.shorts)[0] ?? null], shorts: s.shorts.length } : null;
  }).filter((s): s is Big => !!s).sort((p, q) => q.views - p.views).slice(0, n);
}

const make = (s: { key: string; name: string }, fmt: Format): Make => ({ song: s.key, name: s.name, fmt });
/** Which hole to fill first: the one most of the big songs have, weighed by how that kind of video does on this channel and what fans ask for. */
const WORTH: Record<Standing, number> = { best: 1.5, good: 1.25, some: 1, few: 0.95, new: 0.95, low: 0.35 };
export function gapOf(A: Analysis, songs: Big[], ans: Answers, only?: 1 | 2 | 3): { i: 1 | 2 | 3; n: number; fmt: Format; songs: Big[]; makes: Make[] } {
  const film = ans.have.includes('live') || ans.have.includes('archive'), qf = quick(A, ans), live = Math.max(WORTH[standing(A, 'live').is], standing(A, 'acoustic').n >= 3 ? WORTH[standing(A, 'acoustic').is] : 0);
  const fan = (...fs: Format[]) => Math.max(0, ...fs.map(f => (A.steer[f] && standing(A, f).is !== 'low' ? A.steer[f]!.why === 'ask' ? 0.25 : 0.12 : 0)));
  const all = ([[2, live + fan('live', 'acoustic') + (film ? 0.15 : 0) + (ans.asset === 'live' && standing(A, 'live').is !== 'low' ? 0.5 : 0)], [1, WORTH[standing(A, qf).is] + fan(qf)], [3, 1]] as [1 | 2 | 3, number][]).filter(([i]) => i !== 2 || only === 2 || liveFits(A, ans)).map(([i, w]) => { const xs = songs.filter(s => !s.slots[i]); return { i, w, n: xs.length, songs: xs }; });
  const g = all.find(q => q.i === only) ?? [...all].sort((p, q) => q.n * q.w - p.n * p.w)[0], fmt: Format = g.i === 2 ? 'live' : g.i === 1 ? qf : 'short' as Format;
  return { i: g.i, n: g.n, fmt, songs: g.songs, makes: g.i === 3 ? [] : g.songs.slice(0, 2).map(s => make(s, fmt)) };
}

/** Only the songs from this campaign. */
export const eraBig = (A: Analysis, era: Era, n = 5) => bigSongs(A, 999).filter(s => era.clips.some(c => c.song === s.key) && Math.min(...A.songs.get(s.key)!.versions.filter(v => v.fmt !== 'trailer').map(v => t(v.at))) >= t(era.start) - 30 * DAY).slice(0, n);

export function songsSlide(x: Ctx, songs: Big[], taken: boolean): Slide | null {
  // When the big idea is live versions, this is the page that proves it.
  const hole = gapOf(x.A, songs, x.ans, taken ? 2 : undefined);
  if (songs.length < 3 || hole.n < 2) return null;
  const off = !liveFits(x.A, x.ans) && !songs.some(s => s.slots[2]) ? 2 : 0;
  const what = ['', 'lyric video or visualiser', 'live version', 'Short'][hole.i], first = songs.filter(s => !s.slots[hole.i]).slice(0, 2).map(s => s.name), all = hole.n === songs.length;
  const fix = hole.i === 2 ? next({ key: 'gap', ...(x.A.dj ? fromSets(x.A, list(first)) : { title: `Put up ${list(first)}, live`, do: 'Filmed properly, three weeks apart. The best songs get it, not every single.' }), effort: x.A.dj || x.ans.have.includes('live') || x.ans.have.includes('archive') ? 'Uses what you have' : 'Needs a small shoot', practice: 'formats', clips: [songs.find(s => !s.slots[2])!.id], score: 5, start: '', makes: hole.makes }) : hole.i === 1 ? next({ key: 'gapwords', title: `Give ${list(first)} ${AN[quick(x.A, x.ans)]}`, do: `No shoot. The words, the record’s artwork, done this month.${quick(x.A, x.ans) === 'lyric' && x.A.steer.lyric ? ` ${steerLine('lyric', x.A.steer.lyric)}` : ''}`, effort: 'Nothing new to film', practice: 'formats', clips: [songs.find(s => !s.slots[1])!.id], score: 5, start: '', makes: hole.makes })
    : next({ key: 'gapshorts', title: `Cut the first Shorts from ${list(first)}`, do: `${x.A.dj ? 'The ten seconds around the drop' : 'The ten seconds people sing back'}. Link each one to the full video.`, effort: 'Nothing new to film', practice: 'related', clips: [songs.find(s => !s.slots[3])!.id], score: 5, start: '' });
  return {
    id: 'songs', scene: 'holes', art: songs.find(s => !s.slots[hole.i])!.id,
    say: { kicker: 'The biggest songs, and what each one has', head: `${all ? 'None' : cap(words(hole.n))} of the ${words(songs.length)} biggest\n${all ? 'has' : 'have no'}${all ? ` a ${what}` : ` ${what}`} here.` },
    // With nothing pointing to live, an empty space for it would be asking for one.
    data: { cols: off ? SLOTS.filter((_, i) => i !== off) : SLOTS, hole: hole.i, ...(off ? { off } : {}), rows: songs.map(s => ({ song: s.name, id: s.id, views: short(s.views), slots: s.slots.map((c, i) => (c ? { id: c.id, views: i === 3 ? `${s.shorts} ${s.shorts === 1 ? 'Short' : 'Shorts'}` : short(c.views) } : null)) })) },
    next: taken || !fix ? undefined : fix,
  };
}

/* ── The pattern ─────────────────────────────────────────────────── */

const LANES: { key: string; label: string; fmts: Format[] }[] = [
  { key: 'video', label: 'Official video', fmts: ['omv'] }, { key: 'words', label: 'Lyric, visualiser, audio', fmts: WORDS }, { key: 'live', label: 'Live, acoustic', fmts: LIVE },
  { key: 'extra', label: 'Behind the scenes, other', fmts: ['bts', 'remix', 'interview', 'documentary', 'cover', 'other'] }, { key: 'shorts', label: 'Shorts', fmts: ['short'] as Format[] },
];
type Pattern = { weeks: number; lanes: { key: string; label: string; cells: number[] }[]; out: number | null; names: { at: number; name: string }[]; /** "real" is the whole wait, when it runs on past the edge of the picture. */ quiet: { from: number; n: number; real: number; after?: string } | null };

/** The last campaign, week by week, as it actually went out. */
export function pattern(A: Analysis, era: Era): Pattern {
  const vids = era.clips.filter(c => c.fmt === 'omv').sort((p, q) => t(p.at) - t(q.at)), start = Math.min(t(era.lead.at), vids[0] ? t(vids[0].at) : Infinity) - 3 * WEEK;
  const end = Math.min(A.now, (era.drop ? t(era.drop) : t((vids[vids.length - 1] ?? era.lead).at)) + 13 * WEEK), weeks = Math.max(8, Math.min(46, Math.ceil((end - start) / WEEK))), at = (c: { at: string }) => Math.floor((t(c.at) - start) / WEEK);
  const xs = A.clips.filter(c => at(c) >= 0 && at(c) < weeks);
  const lanes = LANES.map(l => ({ key: l.key, label: l.label, cells: Array.from({ length: weeks }, (_, w) => xs.filter(c => at(c) === w && (l.key === 'shorts' ? c.short : !c.short && l.fmts.includes(c.fmt))).length) }));
  const full = Array.from({ length: weeks }, (_, w) => xs.some(c => at(c) === w && !c.short && c.fmt !== 'trailer')), first = full.indexOf(true);
  let quiet: Pattern['quiet'] = null; for (let i = first, run = 0; i < weeks; i++) { run = full[i] ? 0 : run + 1; if (run > (quiet?.n ?? 0)) quiet = { from: i - run + 1, n: run, real: run }; }
  if (quiet && quiet.from + quiet.n >= weeks) {
    const edge = start + weeks * WEEK, then = A.long.find(c => t(c.at) >= edge && c.fmt !== 'trailer');
    const prev = A.long.filter(c => t(c.at) < start + quiet!.from * WEEK && c.fmt !== 'trailer').pop();
    quiet.real = Math.round(((then ? t(then.at) : A.now) - (prev ? t(prev.at) : start + quiet.from * WEEK)) / WEEK);
  }
  if (quiet) { const from = start + quiet.from * WEEK; quiet.after = A.long.filter(c => t(c.at) < from && c.fmt !== 'trailer').pop()?.label; }
  const names = vids.filter((c, i) => vids.findIndex(q => q.label === c.label) === i && at(c) < weeks).map(c => ({ at: at(c), name: c.label }));
  return { weeks, lanes, out: era.drop ? at({ at: era.drop }) : null, names, quiet };
}
/** The same campaign as pictures: every upload that mattered, in order, as tall as its views. Silences are left as space. */
type Step = { id: string; short: boolean; v: number; views: string; when: string; fmt: string; main: boolean } | { gap: number; end?: boolean };
export function skyline(A: Analysis, era: Era, P: Pattern): Step[] {
  const vids = era.clips.filter(c => c.fmt === 'omv').sort((p, q) => t(p.at) - t(q.at)), from = Math.min(t(era.lead.at), vids[0] ? t(vids[0].at) : Infinity) - 3 * WEEK, to = from + P.weeks * WEEK;
  const all = A.clips.filter(c => t(c.at) >= from && t(c.at) < to && c.fmt !== 'trailer' && c.views > 0).sort((p, q) => t(p.at) - t(q.at)), keep = new Set(by(all.filter(c => c.fmt === 'omv')).slice(0, 8).map(c => c.id));
  // Every official video, then the biggest of the rest, with a second format always getting in ahead of another Short.
  for (const c of [...by(all.filter(c => !c.short && c.fmt !== 'audio')), ...by(all)]) if (keep.size < 11) keep.add(c.id);
  const show = all.filter(c => keep.has(c.id)), top = Math.max(1, ...show.map(c => c.views)), out: Step[] = [];
  show.forEach((c, i) => {
    const next = show[i + 1], i0 = all.indexOf(c), i1 = next ? all.indexOf(next) : -1;
    out.push({ id: c.id, short: c.short, v: Math.max(0.1, Math.sqrt(c.views / top)), views: short(c.views), when: day(c.at), fmt: c.short ? 'Short' : c.fmt === 'omv' || c.fmt === 'other' ? c.label : cap(FORMAT_NAME[c.fmt]?.[0] ?? 'video'), main: c.fmt === 'omv' });
    let gap = 0; for (let k = i0; next && k < i1; k++) gap = Math.max(gap, Math.floor((t(all[k + 1].at) - t(all[k].at)) / WEEK));
    if (gap >= 5) out.push({ gap });
  });
  if (P.quiet && P.quiet.from + P.quiet.n >= P.weeks && P.quiet.real >= 5) out.push({ gap: P.quiet.real, end: true });
  return out;
}
const lit = (p: Pattern, k: string) => p.lanes.find(l => l.key === k)!.cells.filter(Boolean).length;

export function lastSlide(x: Ctx, P: Pattern, taken: boolean): Slide {
  const { A, era, stages, ans } = x, vids = P.names.length, q = P.quiet?.real ?? 0, between = lit(P, 'live') + lit(P, 'extra') + Math.max(0, lit(P, 'words') - (P.out !== null ? 1 : 0)), kinds = P.lanes.filter(l => l.cells.some(Boolean)).length;
  const fine = kinds >= 4 && q <= 4, head = vids >= 3 && between <= Math.max(1, vids / 3) ? `${cap(words(vids))} official videos.\n${between ? 'Very little' : 'Nothing'} in between.` : q >= 7 ? `${P.quiet!.after && P.quiet!.after.length <= 28 ? `After ${P.quiet!.after},` : 'It started well. Then'}\n${words(q)} weeks without a full video.` : fine ? 'Every part was playing.\nRun it again.' : kinds <= 2 ? `${cap(words(kinds))} ${kinds === 1 ? 'format' : 'formats'},\nstart to finish.` : 'The parts are there.\nThe full videos are too far apart.';
  const soft = ({ build: 'the warm-up', extend: 'the second versions', release: 'release week', always: 'the weeks after release' } as Record<string, string>)[[...stages].reverse().find(s => s.verdict !== 'done')?.key ?? ''];
  const sky = skyline(A, era, P), rich = sky.filter(q => 'id' in q).length >= 4;
  const bad = stages.find(s => s.key === 'build' && s.verdict !== 'done'), up = ans.next === 'none' ? 'the next release' : ans.nextName || (ans.next === 'tour' ? 'the tour' : `the next ${ans.next}`);
  return {
    id: 'last', scene: rich ? 'rise' : 'seq', art: era.cover.id,
    say: { kicker: `Last time: ${eraLabel(era)}${rich ? '' : ', week by week'}`, head, punch: q >= 5 ? `YouTube’s advice is a full-length video every few weeks. The longest wait here was ${words(q)} weeks.` : undefined },
    data: { ...(rich ? { steps: sky } : P), stages: stages.map(s => ({ name: { build: 'Warm-up', hero: 'Main video', extend: 'Second version', release: 'Release week', always: 'After release' }[s.key], verdict: s.verdict })) },
    next: taken ? undefined : fine ? next({ key: 'again', title: `Use this as the first draft for ${up}`, do: `Same rhythm.${soft ? ` The one soft spot was ${soft}.` : ''} Write it down week by week.`, effort: 'For the next release', practice: 'more', clips: [], score: 4 }) : bad ? next({ key: 'build', title: `Start ${up} three weeks early`, do: 'A Short every few days. A trailer two weeks out. Then the song.', effort: 'For the next release', practice: 'tease', clips: [], score: 4.8, start: '' })
      : next({ key: 'after', title: 'Finish three videos before release day', do: 'One for week two, one for week four, one for week seven. Then it can’t go quiet.', effort: 'For the next release', practice: 'longform', clips: [], score: 5, start: '' }),
  };
}

/* ── What works, by size ─────────────────────────────────────────── */

const TAG: Record<Standing, string> = { best: 'Do more', good: 'Keep going', some: 'Pick your moments', low: 'Not a priority', few: 'Too few to call', new: 'Not tried yet' };
export function worksSlide(x: Ctx, taken: boolean): Slide | null {
  const { A, ans } = x, rows = A.formats.filter(f => f.n >= 2).slice(0, 5); if (!rows.length) return null;
  // Album audio is a job that has to be done, not a format to do more or fewer of.
  const rest = rows.filter(f => f.fmt !== 'omv'), top = rest.find(f => standing(A, f.fmt).is === 'best'), low = rest.filter(f => f !== top && f.fmt !== 'audio').pop(), max = Math.max(...rows.map(f => f.mid)), loud = top?.fmt === 'audio' && !rows.some(f => f.fmt === 'omv' && f.mid > top.mid);
  const untried = ((A.dj ? ['visualiser', 'remix'] : liveFits(A, ans) ? ['lyric', 'visualiser', 'live', 'bts'] : ['lyric', 'visualiser', 'bts']) as Format[]).filter(f => !A.long.some(c => c.fmt === f)).sort((p, q) => Number(A.steer[q]?.why === 'ask') - Number(A.steer[p]?.why === 'ask')), clear = top && low && low.mid < top.mid * 0.4;
  const up = ans.next === 'none' ? 'the next release' : ans.nextName || (ans.next === 'tour' ? 'the tour' : `the next ${ans.next}`), n1 = top ? FORMAT_NAME[top.fmt][1] : '';
  return {
    id: 'works', scene: 'loud', art: (top ?? rows[0]).best.id,
    say: { kicker: 'What works on this channel, by typical views', head: loud ? 'People press play\nwithout a picture.' : clear && low.fmt === 'live' ? `${cap(n1)} work.\nLive has to be an event.` : clear ? (['bts', 'remix', 'interview', 'documentary'].includes(low.fmt) ? `More ${n1}.\nFewer ${FORMAT_NAME[low.fmt][1]}.` : `${cap(n1)}\nbeat ${FORMAT_NAME[low.fmt][1]} here.`) : top ? `After the official video,\n${n1} ${rest.length > 1 ? 'do best' : 'are all there is'}.` : `Official videos,\nand not much else yet.` },
    data: { rows: rows.map(f => { const s = standing(A, f.fmt).is; return { name: cap(FORMAT_NAME[f.fmt][1]), mid: short(f.mid), size: Math.sqrt(f.mid / max), tag: f.fmt === 'omv' ? 'The main event' : f.fmt === 'audio' ? 'Doing its job' : f.fmt === 'live' && s === 'low' ? 'Make it an event' : TAG[s], tone: f.fmt === 'omv' ? 'main' : s, clip: f.best.id }; }), untried: untried.map(f => cap(FORMAT_NAME[f][1])), asks: untried.map(f => (A.steer[f]?.why === 'ask' ? `Not tried yet. ${A.steer[f]!.n} fans ask for it` : '')) },
    next: taken ? undefined : top && top.fmt !== 'audio' ? next({ key: 'habit', title: top.fmt === 'live' ? (A.dj ? 'Put the next big set up in full' : 'Give each campaign one live moment') : `Make ${AN[top.fmt] ?? 'one'} for every single`, do: top.fmt === 'live' ? A.dj ? 'Then cut the three best moments out as their own videos, weeks apart, and Shorts from the rest.' : 'Film it properly, once. Two or three songs from it, weeks apart, and Shorts from the rest.' : 'Finished before release day. Out in week two.', effort: 'For the next release', practice: 'formats', clips: [top.best.id], score: 4.6, start: '', fmt: top.fmt })
      : next({ key: 'try', title: `Test ${untried.length ? list(untried.slice(0, 2).map(f => AN[f] ?? FORMAT_NAME[f][0])) : 'one new format'} on ${up}`, do: 'One of each, two weeks apart. Then do more of the one people go for.', effort: 'For the next release', practice: 'more', clips: [], score: 4.6, start: '' }),
  };
}

/* ── The big ideas ───────────────────────────────────────────────── */

export type Idea = { key: string; fam: string; score: number; big: string; cover: [string, string]; head: string; what: string; why: string; next: Next; art: string };
export function bigIdeas(x: Ctx, songs: Big[], P: Pattern): Idea[] {
  const { read, A, era, E, ans, moves } = x, out: Idea[] = [], has = (k: Answers['have'][number]) => ans.have.includes(k), name = eraLabel(era);
  const mk = (key: string, practice: PracticeKey, effort: Move['effort'], title: string, act: string, clip: string, makes?: Make[]): Next => next({ key, title, do: act, effort, practice, clips: [clip], score: 9, start: title, ...(makes?.length ? { makes } : {}) });

  /* Big songs with no live version. */
  const bare = songs.filter(s => !s.slots[2]), L = standing(A, 'live'), themes = fanThemes(read), fansWant = themes[0]?.key === 'live', gap = gapOf(A, songs, ans);
  // Where live does worst, and another kind of version is missing too, live isn't the thing to lead with.
  const fits = liveFits(A, ans), P1 = A.stage;
  if (!fits || L.is === 'low' && gap.i !== 2) { /* The other ideas have it. */ } else if (ans.out ? songs.length >= 3 && bare.length >= 2 : songs.length >= 4 && bare.length >= 3) {
    const [p, q] = bare, face = bare.find(s => s.name.length <= 24), weak = L.is === 'low', strong = L.is === 'best' || L.is === 'good';
    out.push({
      key: 'nolive', fam: 'mix', score: 4.6 + (bare.length - 3) * 0.35 + (strong ? 1.5 : 0) + (fansWant ? 0.9 : 0) + (has('live') || has('archive') ? 0.6 : 0) - (weak ? 1 : 0), big: `${bare.length}/${songs.length}`, art: p.id,
      cover: face ? [`${stop(face.name)} ${short(face.views)} views.`, 'No live version here.'] : ['Big songs.', bare.length === songs.length ? 'No live versions.' : 'Most have no live version.'], head: bare.length === songs.length ? 'The biggest songs\nhave no live version.' : bare.length * 2 > songs.length ? 'Most of the biggest songs\nhave no live version.' : `${cap(words(bare.length))} of the ${words(songs.length)} biggest songs\nhave no live version.`,
      what: `${p.name} has ${short(p.views)} views. ${q.name} has ${short(q.views)}. Neither has a live video of its own.`,
      why: L.is === 'best' ? `After the official video, live is what does best here: ${short(L.mid)} typical.` : fansWant ? `Fans bring up the live shows more than anything else: ${themes[0].n} of ${themes[0].of} comments.` : weak ? `Live gets a typical ${short(L.mid)} here. So this is about two great ones, not ten quick ones.` : P1?.why === 'videos' ? `Live has an audience here. A typical one gets ${short(P1.mid)}.` : P1?.why === 'shorts' ? `Clips from the shows hold up here. A typical live Short gets ${short(P1.mid)}.` : P1?.why === 'fans' ? `Fans bring up the shows: ${P1.n} of ${P1.of} comments.` : 'You told us there’s live to work with. These are the songs to use it on.',
      next: A.dj ? { ...mk('nolive', 'formats', 'Uses what you have', '', '', p.id, [make(p, 'live'), make(q, 'live')]), ...fromSets(A, `${p.name} and ${q.name}`) } : mk('nolive', 'formats', has('live') || has('archive') ? 'Uses what you have' : 'Needs a small shoot', `Put up ${p.name} and ${q.name}, live`, `${has('live') || has('archive') ? 'Check what’s already filmed.' : 'One session, both songs, filmed properly.'} Three weeks apart. Not every single needs one.`, p.id, [make(p, 'live'), make(q, 'live')]),
    });
  }

  /* One video each, then nothing. */
  const recent = Array.from(new Set(era.clips.filter(c => c.song && !c.short).map(c => c.song!))).map(k => A.songs.get(k)!).filter(s => s && s.versions.some(v => v.fmt === 'omv')), once = recent.filter(s => s.versions.filter(v => !v.short).length === 1);
  const never = !A.long.some(c => c.fmt === 'lyric' || c.fmt === 'visualiser'), qf = quick(A, ans);
  if (recent.length >= 3 && once.length / recent.length >= 0.6) out.push({
    key: 'onefmt', fam: 'mix', score: 4.8 + once.length / recent.length * 1.5 + (never ? 1 : 0), big: `${once.length}/${recent.length}`, art: by(once.map(s => s.versions[0]))[0].id,
    cover: once.length === recent.length ? [`${cap(words(recent.length))} songs. ${cap(words(recent.length))} videos.`, 'Then it’s over.'] : [`${cap(words(once.length))} songs got one video.`, 'Then it was over.'], head: `${once.length === recent.length ? 'Every' : 'Most'} ${once.length === recent.length ? 'song gets' : 'songs get'} one video.\nThen it’s over.`,
    what: `${once.length === recent.length ? `All ${words(recent.length)}` : `${cap(words(once.length))} of the ${words(recent.length)}`} songs from ${name} got an official video and no second version.${never ? ' There isn’t one lyric video or visualiser on the channel.' : ''}`,
    why: 'YouTube’s advice is to keep a song going with other versions. Each one is another chance to find it.',
    next: ans.out ? mk('onefmt', 'formats', 'Nothing new to film', `Give ${list(by(once.map(s => s.versions[0])).slice(0, 2).map(c => c.label))} a second version`, `${cap(AN[qf]!)} for the first${once.length > 1 ? `, ${AN[other(A, ans)]} for the second` : ''}. Two weeks apart, on the record people have just met.`, by(once.map(s => s.versions[0]))[0].id, by(once.map(s => s.versions[0])).slice(0, 2).map((c, i) => ({ song: c.song!, name: c.label, fmt: i ? other(A, ans) : qf }))) : mk('onefmt', 'formats', 'For the next release', 'Give each single three versions', `Official video. ${NAME[qf]} in week two. One different take in week four.`, by(once.map(s => s.versions[0]))[0].id),
  });

  /* The format that's already winning. */
  const pool = A.formats.filter(f => !['omv', 'audio'].includes(f.fmt) && f.n >= 4), w = pool[0], w2 = A.formats.filter(f => f.fmt !== 'omv' && f !== w && f.n >= 3)[0];
  if (w && w2 && w.mid >= w2.mid * 2.2) out.push({
    key: 'winner', fam: 'mix', score: 3.8 + Math.min(2.2, Math.log2(w.mid / w2.mid)), big: short(w.mid), art: w.best.id,
    cover: [`${cap(FORMAT_NAME[w.fmt][1])} work here.`, 'Use them every time.'], head: `${cap(FORMAT_NAME[w.fmt][1])}\nwork here.`,
    what: `A typical ${FORMAT_NAME[w.fmt][0]} gets ${short(w.mid)}. The next best, ${FORMAT_NAME[w2.fmt][1]}, get ${short(w2.mid)}.`,
    why: 'It’s the clearest thing the channel tells us. Do more of what people already watch.',
    next: mk('winner', 'more', 'For the next release', `Make ${AN[w.fmt] ?? 'one'} for every single`, w.fmt === 'live' ? 'One song at a time, filmed properly, about four weeks after the video.' : 'Finished before release day. Out in week two.', w.best.id),
  });

  /* The song people went for without being pushed. */
  const u = E.unsung, later = u?.song.versions.filter(v => LIVE.includes(v.fmt)).sort((p, q) => q.views - p.views)[0];
  if (u && u.clip.views >= 50_000) out.push({
    key: 'unsung', fam: 'song', score: 4.5 + Math.max(0, Math.min(2.6, Math.log2(u.clip.views / E.heroes[E.heroes.length - 1].views) * 0.9)), big: short(u.clip.views), art: u.clip.id,
    cover: [`${u.song.name}.`, 'No official video. Still flew.'], head: `${u.song.name}\ndid it without a video.`,
    what: `${short(u.clip.views)} views on ${AN[u.clip.fmt] ?? 'the audio'} alone.${u.clip.views > E.heroes[E.heroes.length - 1].views && t(u.clip.at) < t(E.heroes[E.heroes.length - 1].at) + 45 * DAY ? ` That’s more than ${E.heroes[E.heroes.length - 1].label}, which had an official one.` : ''}`,
    why: 'When a song does this well with this little, it’s the one to back.',
    next: mk('unsung', 'formats', later ? 'Nothing new to film' : has('live') || has('archive') ? 'Uses what you have' : 'Needs a small shoot', `Give ${u.song.name} a second run`, later ? 'The live version is already up. Three Shorts from it, one a week, each one linked.' : `${cap(AN[L.is === 'low' || !fits ? other(A, ans) : 'live']!)}, done properly. Two Shorts from it, both linked.`, (later ?? u.clip).id, later ? undefined : [make(u.song, L.is === 'low' || !fits ? other(A, ans) : 'live')]),
  });

  /* The quiet. */
  const now = A.quietLong ?? 0, after = era.drop ? A.long.find(c => t(c.at) > t(era.drop!) + DAY) : undefined, wait = era.drop ? (after ? daysBetween(era.drop, after.at) : daysBetween(era.drop, A.now)) : 0, f = followUps(A, era), fast = f.filter(g => g.gap !== null && g.gap <= 14).length;
  // The same songs and the same kind of video as the page that shows what's missing.
  const fill = gap.i === 3 ? gapOf(A, songs, ans, L.is === 'low' || !fits ? 1 : 2) : gap, pick = fill.songs.slice(0, 2), lastLong = A.long[A.long.length - 1];
  const seldom = 'YouTube’s advice is a full-length video every few weeks.';
  if (now >= 70 && lastLong) out.push({
    key: 'quiet', fam: 'rhythm', score: 4.6 + Math.min(2.2, now / 90), big: `${now} days`, art: lastLong.id, cover: [`${now} days without`, 'a full-length video.'], head: 'No full-length video\nsince ' + month(lastLong.at) + '.',
    what: `The last one was ${lastLong.label}.${A.shorts.some(c => t(c.at) > t(lastLong.at)) ? ' There have been Shorts since, with nothing longer behind them.' : ' Nothing longer has gone up since.'}`,
    why: `${seldom}${E.alive && E.alive.n >= 10 ? ` People are still here: ${E.alive.n >= 100 ? 'more than 100' : E.alive.n} new comments on ${E.alive.clip.label} last month.` : ''}`,
    next: mk('quiet', 'longform', fill.i === 1 || !pick.length ? 'Nothing new to film' : has('live') || has('archive') ? 'Uses what you have' : 'Needs a small shoot', 'One full-length video every three weeks', pick.length ? `Start with ${AN[fill.fmt]} for ${list(pick.map(s => s.name))}. New versions, not new songs.` : 'Start with songs people already love. New versions, not new songs.', (pick[0] ?? songs[0])?.id ?? lastLong.id, fill.makes),
  });
  else if (wait >= 40) out.push({
    key: 'quiet', fam: 'rhythm', score: 4.3 + Math.min(1.8, wait / 60), big: `${wait} days`, art: era.cover.id, cover: ['Great run-up.', 'Then silence.'], head: 'Release day.\nThen a long wait.',
    what: `After ${name} came out, the next full-length video took ${wait} days.`, why: `${seldom} A new record is the best reason you’ll have to keep turning up.`,
    next: mk('quiet', 'longform', 'For the next release', 'Finish three videos before release day', 'One for week two, one for week four, one for week seven. Then it can’t go quiet.', era.cover.id),
  });
  else if (f.length >= 3 && fast / f.length <= 0.34) out.push({
    key: 'quiet', fam: 'rhythm', score: 4.3 + (1 - fast / f.length) * 1.2, big: `${fast}/${f.length}`, art: era.cover.id, cover: ['Big videos.', 'Nothing behind them.'], head: 'Big videos.\nNothing behind them.',
    what: `${fast ? cap(words(fast)) : 'None'} of the ${words(f.length)} official videos had another full-length video within two weeks.`, why: `${seldom} The first two weeks are the window to fill.`,
    next: mk('quiet', 'longform', 'For the next release', 'Finish video two before video one goes out', `${NAME[qf]} in week two. A different take in week four.`, era.cover.id),
  });

  /* The old videos do the work and point nowhere. */
  const signs = moves.find(m => m.key === 'signs'), S = A.signs, sum = S.checked.reduce((n, c) => n + c.views, 0), upNext = ans.next !== 'none' ? ans.nextName || (ans.next === 'tour' ? 'the tour' : `the next ${ans.next}`) : S.latest?.name ?? 'what’s new';
  if (signs && S.quiet >= 5) out.push({
    key: 'old', fam: 'front', score: 4 + Math.min(1.4, S.quiet * 0.14) + (E.alive ? Math.min(1.2, E.alive.n / 60) : 0), big: `${S.quiet}/${S.checked.length}`, art: S.checked[0].id,
    cover: [`${short(sum)} views.`, 'Point them at the new one.'], head: S.quiet >= S.checked.length ? `None of the top ten\nmention ${S.latest?.name ?? 'what’s new'}.` : `${cap(words(S.quiet))} of the top ten\ndon’t mention ${S.latest?.name ?? 'what’s new'}.`,
    what: `The ten most-watched videos have ${short(sum)} views between them, and ${S.quiet >= S.checked.length ? 'not one description points to it' : 'most of them say nothing about it'}.`,
    why: E.alive && E.alive.n >= 10 ? `People still turn up: ${E.alive.n >= 100 ? 'more than 100' : E.alive.n} new comments on ${E.alive.clip.label} last month.` : 'Anyone who lands on an old song should be one tap from the new one.',
    next: mk('signs', 'refresh', 'This week', `Point the top ten at ${ans.nextName || (S.latest?.name ?? upNext)}`, 'New first line and a link on each one. Pin a comment that says the same. An afternoon.', S.checked[0].id),
  });

  /* Shorts: none, stopped, or one that flew. */
  const st = A.standout, lastShort = A.shorts[A.shorts.length - 1], since = lastShort ? daysBetween(lastShort.at, A.now) : 0, src = by(A.long.filter(c => c.fmt === 'omv')).slice(0, 2);
  if (!A.shorts.length && src.length) out.push({ key: 'noshorts', fam: 'shorts', score: 7.4, big: '0', art: src[0].id, cover: ['Big videos.', 'Not one Short.'], head: 'Not one Short\non the channel.', what: `${A.long.length} full-length videos. No Shorts.`, why: 'YouTube’s advice is one a week. The good moments are already sitting in the videos.', next: mk('noshorts', 'shorts', 'Nothing new to film', 'Start with one Short a week', `The first six are already in ${list(src.map(c => c.label))}. Link each one to the full video.`, src[0].id) });
  else if (since > 90 && src.length) out.push({ key: 'stopped', fam: 'shorts', score: 3.9 + Math.min(1.4, since / 200), big: `${since} days`, art: src[0].id, cover: ['The songs are there.', 'The Shorts have stopped.'], head: 'The Shorts\nhave stopped.', what: `The last one went up in ${month(lastShort.at)}.`, why: 'YouTube’s advice is one a week. It keeps the channel moving between the bigger videos.', next: mk('stopped', 'shorts', 'Nothing new to film', 'Bring back one Short a week', `Cut the first few from ${list(src.map(c => c.label))}. Link each one.`, src[0].id) });
  else if (st?.clip.short && st.times >= 8 && st.clip.song) out.push({
    key: 'spike', fam: 'shorts', score: 4 + Math.min(1.8, st.times / 14) + (st.hasFull ? 0 : 0.6), big: `${Math.round(st.times)}×`, art: st.clip.id, cover: [`${st.clip.label} took off.`, 'What do they watch next?'], head: `One Short\ntook off.`,
    what: `${st.clip.label} got ${short(st.clip.views)}. A typical Short here gets ${short(st.typical)}.`, why: st.hasFull ? 'There’s a full version to send people to. Make sure the Short does.' : 'There’s no full version on the channel, so people have nowhere to go next.',
    next: mk('spike', 'related', 'This week', st.hasFull ? `Link it to the full ${st.clip.label}` : `Put up ${st.clip.label} in full`, `${st.hasFull ? 'Set Related video on the Short.' : 'Then set it as the Short’s Related video.'} Cut a second clip from the same performance.`, st.clip.id),
  });
  const yr = A.clips.filter(c => A.now - t(c.at) < 365 * DAY), sh = yr.filter(c => c.short).length, pc = Math.round(sh / Math.max(1, yr.length) * 100);
  if (sh >= 40 && pc >= 82) out.push({ key: 'busy', fam: 'shorts', score: 4 + (pc - 80) / 9, big: `${pc}%`, art: by(yr.filter(c => !c.short))[0]?.id ?? era.cover.id, cover: ['So many Shorts.', 'So little behind them.'], head: 'Lots of Shorts.\nNot much behind them.', what: `${sh} Shorts in a year, against ${words(yr.length - sh)} full-length ${yr.length - sh === 1 ? 'video' : 'videos'}.`, why: 'YouTube’s advice is to link every Short to a full video. Give each one somewhere to lead.', next: mk('busy', 'related', 'This week', 'Link the last twenty Shorts to full videos', 'Set Related video on each. From now on, no Short goes up on its own.', era.cover.id) });

  const build = x.stages.find(s => s.key === 'build')!;
  if (build.verdict === 'missing' && ans.next !== 'none') out.push({ key: 'build', fam: 'rhythm', score: 4.4, big: '0', art: era.cover.id, cover: ['Big release.', 'No warm-up.'], head: 'It arrived\nwithout a warm-up.', what: build.proof, why: 'YouTube’s advice is to tease a song with several kinds of Short, and a trailer two weeks out.', next: mk('build', 'tease', 'For the next release', `Start ${upNext} three weeks early`, 'A Short every few days. A trailer two weeks out. Then the song.', era.cover.id) });

  // The record's out, so “before release day” is no use to anyone.
  if (ans.out) for (const i of out) if (i.key === 'quiet' && now < 70) i.next = mk('quiet', 'longform', 'Nothing new to film', 'Something full-length every two weeks', 'Songs from this record first, in a version they haven’t had. The next eight weeks are laid out below.', i.next.clips[0]);
  const lift: Record<string, string[]> = { quiet: ['quiet'], standout: ['spike'], songs: ['onefmt', 'nolive', 'winner'], shorts: ['noshorts', 'stopped', 'spike', 'busy'], old: ['old', 'nolive'], next: ['build', 'onefmt', 'quiet'] };
  for (const i of out) if (ans.focus && lift[ans.focus]?.includes(i.key)) i.score += 1.6;
  out.sort((p, q) => q.score - p.score);
  // Two ideas about different things. The same point twice is one idea said slowly.
  const second = out.find(i => i.fam !== out[0]?.fam), pair = [out[0], second].filter((i): i is Idea => !!i), quiet = pair.find(i => i.key === 'quiet');
  // Each names songs of its own, so the page of three reads as a plan and not as the same line twice.
  if (quiet && now >= 70 && pair.some(i => i.key === 'nolive')) {
    const rest = songs.filter(s => !s.slots[1] && !bare.slice(0, 2).includes(s)).slice(0, 2), more = rest.map(s => s.name);
    quiet.next = { ...quiet.next, makes: [...bare.slice(0, 2).map(s => make(s, 'live')), ...rest.map(s => make(s, qf))], do: `The two live versions first.${more.length ? ` Then ${AN[qf]} for ${list(more)}.` : ' Then one new version of a song people love.'}` };
  }
  // Said once. The same fact under both ideas reads as if there's nothing else to say.
  const alive = E.alive && `new comments on ${E.alive.clip.label}`, last = pair[1]; if (alive && last && pair[0].why.includes(alive) && last.why.includes(alive)) last.why = last.key === 'old' ? 'Anyone who lands on an old song should be one tap from the new one.' : last.why.split(' People are still here')[0];
  return pair;
}

export const ideaSlide = (i: Idea, n: number, of: number, out = false): Slide => ({
  id: `idea${n + 1}`, scene: 'idea', art: i.art, say: { kicker: out ? (n ? 'And then this' : 'What to do next') : of < 2 ? 'The big idea' : n ? 'The second thing' : 'The first thing', head: i.head, body: i.what, punch: i.why },
  data: { key: i.key, big: i.big, does: { key: i.next.key, practice: i.next.practice, title: i.next.title, act: i.next.do, effort: i.next.effort, guide: i.next.guide, link: i.next.link } },
});

/* ── One song, six weeks ─────────────────────────────────────────── */

const EV: Record<Standing, string> = { best: 'Works here', good: 'Works here', some: 'Does OK here', low: 'Quiet here', few: 'Barely tried here', new: 'New here' };
/** How it does here. When nobody's tried it, whether fans are asking. */
const tagOf = (A: Analysis, f: Format, is: Standing) => ((is === 'new' || is === 'few') && A.steer[f]?.why === 'ask' ? 'Fans ask for it' : EV[is]);
export function rolloutSlide(x: Ctx): Slide {
  const { A, ans, read, E } = x, L = standing(A, 'live'), qf = quick(A, ans), alt = other(A, ans), fits = liveFits(A, ans), liveLead = fits && L.is !== 'low', kinds = kindsOf(A, read.channel.name).filter(k => k.k !== 'news'), up = ans.next === 'none' || ans.next === 'tour' ? 'the next song' : ans.next === 'single' && ans.nextName ? ans.nextName : 'each single';
  const step = (when: string, f: Format | null, name: string, how: string, clip?: string) => { const s = f ? standing(A, f) : null; return { when, name, how, clip: clip ?? s?.best?.id, tag: s ? (f === 'omv' ? 'The main event' : tagOf(A, f!, s.is)) : 'Every time', views: s && s.n >= 2 ? `${short(s.mid)} typical` : '', tone: s?.is ?? 'good' }; };
  const heroes = by(A.long.filter(c => c.fmt === 'omv')), sh = by(A.shorts).slice(0, 2), third: Format = liveLead ? 'live' : alt;
  return {
    id: 'rollout', scene: 'roll', art: L.best?.id ?? heroes[1]?.id ?? heroes[0]?.id,
    say: { kicker: `How to roll out ${up}`, head: 'One song.\nFive moments, six weeks.', punch: liveLead ? 'Live is for one or two songs, not all of them. The others get something lighter.' : L.is !== 'low' ? 'One new kind of video at a time. Then do more of the one people go for.' : `Live gets a typical ${short(L.mid)} here. Save it for one big moment in the campaign.` },
    data: { steps: [
      step('Day one', 'omv', 'Official video', 'Premiere it, with the artist in the chat.', heroes[0]?.id),
      { when: 'That week', name: 'Three Shorts', how: 'Cut from the video. Every one linked to it.', clip: sh[0]?.id, tag: A.shorts.length ? 'Keep going' : 'New here', views: '', tone: 'good' },
      step('Week two', qf, NAME[qf]!, 'No shoot. Ready before release day.'),
      step('Week four', third, NAME[third]!, third === 'live' ? 'One song, one room, filmed properly.' : third === 'bts' ? 'Two minutes on how it was made.' : third === 'remix' ? 'Somebody else’s take, somebody else’s fans.' : 'One take, up close.'),
      { when: 'Every week', name: 'One more Short', how: kinds[0] ? `Best kind here: ${kinds[0].many}.` : 'The hook, the room, the people.', clip: sh[1]?.id ?? sh[0]?.id, tag: 'Every time', views: '', tone: 'good' },
    ], guide: PRACTICE.formats.line, link: guideLink('formats'), after: E.heroes.length ? undefined : '' },
  };
}

/* ── The best thing they have, made the most of ─────────────────────────── */

/** They tell us what they'd build on. This is one of it, made once, turned into everything the channel can use. */
export function assetSlide(x: Ctx, told: Make[]): Slide | null {
  const { A, ans, E } = x, k = ans.asset, fits = liveFits(A, ans); if (!k) return null;
  const qf = quick(A, ans), L = standing(A, 'live'), sh = by(A.shorts)[0]?.id, omv = by(A.long.filter(c => c.fmt === 'omv')), up = ans.next !== 'none' && ans.nextName && ans.next !== 'tour' ? ans.nextName : '';
  type S = { when: string; name: string; how: string; clip?: string; tag: string; views: string; tone: string };
  const of = (when: string, f: Format, name: string, how: string): S => { const s = standing(A, f); return { when, name, how, clip: s.best?.id, tag: f === 'omv' ? 'The main event' : tagOf(A, f, s.is), views: s.n >= 2 ? `${short(s.mid)} typical` : '', tone: s.is }; };
  const shorts = (when: string, name: string, how: string): S => ({ when, name, how, clip: sh, tag: A.shorts.length ? 'Keep going' : 'New here', views: '', tone: 'good' }), plain = (when: string, name: string, how: string, clip?: string): S => ({ when, name, how, clip, tag: 'Costs nothing', views: '', tone: 'good' });
  // Making-of films and quiet takes that don't travel here as full videos still work as Shorts.
  const small = (when: string, f: Format, name: string, how: string): S => (standing(A, f).is === 'low' ? shorts(when, name, `${how.replace(/^Two minutes on how/, 'How')} As a Short.`) : of(when, f, name, how));
  // Their song, starting with the version the rest of the deck says to make.
  const songs = bigSongs(A, 5), firstOf = (s?: Big) => told.find(m => m.song === s?.key)?.fmt;
  const waysOf = (s: Big): Format[] => [firstOf(s) as Format, ...([qf, 'live', 'acoustic', 'bts', 'remix'] as Format[]).filter(f => standing(A, f).is !== 'low' && (f !== 'live' || fits) && (f !== 'acoustic' || unplugs(A)) && !A.songs.get(s.key)?.versions.some(v => v.fmt === f))].filter((f, i, l) => f && l.indexOf(f) === i).slice(0, 3);
  const song = songs.find(firstOf) ?? songs.find(s => waysOf(s).length >= 2) ?? songs[0], ways = song ? waysOf(song) : [];
  const how: Partial<Record<Format, string>> = { lyric: 'No shoot. The words, in the record’s artwork.', visualiser: 'One strong image that moves, for the whole song.', live: 'One room, one take, filmed properly.', acoustic: 'One take, up close.', bts: 'Two minutes on how it was made.', remix: 'Somebody else’s take, somebody else’s fans.' };
  const T: Record<NonNullable<Answers['asset']>, { kicker: string; head: string; punch: string; steps: S[] } | null> = {
    song: song ? { kicker: 'Your best asset: a big song', head: `${song.name.length <= 30 ? song.name : 'One song'}.\n${cap(words(ways.length + 2))} more ways in.`, punch: 'People already love it. Give them a new reason to press play.', steps: [...ways.map((f, i) => of(['First', 'Three weeks on', 'Then'][i], f, NAME[f]!, how[f] ?? '')), shorts('In between', 'Three Shorts', 'A different moment each time, all linked to the full song.'), plain('Same day', 'A pinned comment', 'Point everyone who’s already there at the newest version.', song.id)] } : null,
    live: { kicker: 'Your best asset: the live show', head: 'Film one show.\nGet ten videos.', punch: L.is === 'low' ? `Live gets a typical ${short(L.mid)} here, so make this one big night and not a habit.` : 'One night, filmed properly, can feed the channel for two months.', steps: [shorts('Before doors', 'Two Shorts', 'Soundcheck, and the walk to the stage.'), of('The night', 'live', 'The whole show', 'Film it all, or stream it as it happens.'), of('Week one', 'live', 'The best song', 'Cut out as its own video, with its own title.'), shorts('Weeks two to six', 'A Short a week', 'Five in all. One moment each, linked to the song it’s from.'), small('Week six', 'bts', 'The day of the show', 'Everything from the van to the encore.')] },
    people: { kicker: `Your best asset: ${A.artist} on camera`, head: 'One afternoon.\nSix videos.', punch: 'People come for the songs and stay for who’s singing them.', steps: [small('Film first', 'bts', 'The story of one song', `${up ? `Where ${up} came from` : 'Where it came from'}, told to camera.`), unplugs(A) ? small('Same room', 'acoustic', 'One acoustic take', 'The same song, played straight after the story.') : shorts('Same room', 'The hook, to camera', 'One take, no set. Linked to the full song.'), shorts('Same room', 'Four Shorts', 'One good answer in each. Ask what fans ask in the comments.'), plain('Any week', 'Replies to comments', 'Ten minutes from the artist’s own account.', E.alive?.clip.id ?? omv[0]?.id), plain('On release day', 'In the Premiere chat', 'Be there when the video goes up.', omv[1]?.id ?? omv[0]?.id)] },
    look: { kicker: 'Your best asset: the visuals', head: 'One shoot.\nSix videos.', punch: 'The world’s already built. Use all of it.', steps: [of('Day one', 'omv', 'Official video', 'The main event, as a Premiere.'), shorts('That week', 'Three Shorts', 'The three best shots, each linked to the video.'), of('Week two', qf, NAME[qf]!, 'Made from the shots that didn’t get used.'), small('Week four', 'bts', 'How it was made', 'The set, the clothes, the mistakes.'), plain('Same day', 'The channel page', 'Banner and thumbnails from the same shoot.', omv[1]?.id ?? omv[0]?.id)] },
    fans: { kicker: 'Your best asset: the fans', head: 'Give the fans\na part in it.', punch: 'They already talk about the music. Talk back.', steps: [plain('This week', 'Ask them something', `Pin a question under ${E.alive?.clip.label ?? songs[0]?.name ?? 'the biggest video'}.`, E.alive?.clip.id ?? songs[0]?.id), shorts('Next week', 'Answer in a Short', 'Read out the best reply. Do one a week.'), of('Release day', 'omv', 'Watch it together', 'Premiere the video, with the artist in the chat.'), of('Week two', qf, NAME[qf]!, 'Use the lines they quote most.'), plain('Every upload', 'A thank you', 'Reply to the first ten comments.', omv[1]?.id ?? omv[0]?.id)] },
  };
  const S = T[k]; if (!S || S.steps.length < 3) return null;
  return { id: 'asset', scene: 'roll', art: S.steps.find(q => q.clip)?.clip, say: { kicker: S.kicker, head: S.head, punch: S.punch }, data: { steps: S.steps, guide: PRACTICE.formats.line, link: guideLink('formats') } };
}

/* ── Next time ───────────────────────────────────────────────────── */

type Ev = { w: number; lane: string; name: string; what: string };
export function planSlide(x: Ctx, songs: Big[], said: Make[] = [], out8?: { songs: Big[]; name: string; /** Still in the run-up. */ waiting?: boolean }): Slide {
  const { A, ans } = x, L = standing(A, 'live'), qf = quick(A, ans), alt = other(A, ans), fits = liveFits(A, ans), weak = L.is === 'low' || !fits, lane = (f: Format) => LANES.find(l => l.fmts.includes(f))!.key;
  const start = planStart(A.now), R = ans.nextDate ? t(`${ans.nextDate}T12:00:00Z`) : null, dated = !!R && R > A.now + 5 * DAY, release = ans.next === 'album' || ans.next === 'single';
  const ev: Ev[] = []; let weeks: number, out: number | null = null, zero = start;
  const cards: { when: string; name: string; what: string; hot?: boolean; clip?: string }[] = [];
  const when = (w: number) => (release && !dated ? (w === out! ? 'Release day' : w < out! ? `${out! - w} ${out! - w === 1 ? 'week' : 'weeks'} before` : `${w - out!} ${w - out! === 1 ? 'week' : 'weeks'} after`) : day(zero + w * WEEK));

  if (release) {
    const album = ans.next === 'album', room = dated ? Math.max(0, Math.floor((R! - start) / WEEK)) : album ? 18 : 4, want = album ? Number(ans.singles ?? (room >= 16 ? 3 : room >= 10 ? 2 : room >= 6 ? 1 : 0)) : 0, n = Math.min(want, Math.max(0, Math.floor((room - 3) / 4))), gap = n ? Math.max(4, Math.min(6, Math.floor((room - 3) / n))) : 0;
    out = album ? Math.min(room, n * gap + 3) : Math.min(room, 3); weeks = out + 13; zero = dated ? R! - out * WEEK : start;
    const roll = (w: number, name: string, second: Format | null, late: Format | null) => { ev.push({ w, lane: 'video', name, what: 'Official video' }); if (second) ev.push({ w: w + 2, lane: lane(second), name, what: NAME[second]! }); if (late) ev.push({ w: w + 4, lane: lane(late), name, what: NAME[late]! }); };
    const flip: Format = qf === 'lyric' ? 'visualiser' : 'lyric', trial = standing(A, alt).n < 2;
    // A kind of video nobody's tried here gets a go on the first single, not on every one.
    for (let i = 0; i < n; i++) roll(out - (n - i) * gap, `Single ${i + 1}`, i % 2 ? flip : qf, i === 0 && !weak && gap >= 5 ? 'live' : gap >= 5 ? trial && i !== (weak ? 0 : 1) ? (i % 2 ? qf : flip) : alt : null);
    roll(out, album ? 'Lead track' : ans.nextName || 'The single', album ? 'visualiser' : qf, null);
    const liveWhat = ans.moment === 'show' ? 'From the launch show' : ans.moment === 'film' ? 'From the film' : 'Live';
    ev.push({ w: out + 4, lane: fits ? 'live' : lane(alt), name: album ? 'Album favourite' : ans.nextName || 'The single', what: fits ? liveWhat : NAME[alt]! }); if (album) { ev.push({ w: out + 7, lane: lane(qf), name: 'Next favourite', what: NAME[qf]! }); ev.push({ w: out + 10, lane: !weak ? 'live' : lane(trial ? flip : alt), name: 'One more', what: !weak ? liveWhat : NAME[trial ? flip : alt]! }); } else { const then: Format = !fits ? flip : alt === 'acoustic' ? 'bts' : alt; ev.push({ w: out + 7, lane: lane(then), name: 'The single', what: NAME[then]! }); const end: Format = trial ? (fits ? flip : qf) : alt; ev.push({ w: out + 11, lane: lane(end), name: 'The single', what: NAME[end]! }); }
    const first = n ? out - n * gap : out;
    cards.push({ when: when(Math.max(0, first - 3)), name: 'Warm up', what: 'A Short every few days. Old videos point at what’s coming.' });
    if (n) cards.push({ when: n > 1 ? `Every ${words(gap)} weeks` : when(first), name: `${cap(words(n))} ${n === 1 ? 'single' : 'singles'}`, what: `Official video, then ${AN[qf]}${gap >= 5 ? ', then one other take' : ''}.` });
    if (album || out >= 2) cards.push({ when: when(Math.max(0, out - 2)), name: 'Trailer', what: '30 to 60 seconds. Make it the first thing new visitors see.' });
    cards.push({ when: when(out), name: album ? cap(ans.nextName || 'Album day') : cap(ans.nextName || 'Release day'), what: `One main video, as a Premiere.${album ? ' Album playlist at the top.' : ''}`, hot: true });
    cards.push({ when: release && !dated ? `From ${when(out + 2)}` : `${when(out + 2)} on`, name: 'Keep it going', what: `Something full-length every ${album ? 'two to three' : 'three'} weeks. ${fits ? 'Live once or twice, not every time.' : 'A different kind of video each time.'}` });
  } else {
    // Nothing new to put out, so the songs people already love get another way in. Never the same format twice running.
    const step = out8 ? 2 : 3; weeks = out8 ? 9 : 16; const tour = ans.next === 'tour', left = out8 ? [...out8.songs, ...bigSongs(A, 24).filter(s => !out8.songs.some(q => q.key === s.key))] : bigSongs(A, 24), rota: Format[] = tour ? ['live', qf, 'live', alt, 'live'] : !fits ? [qf, alt, qf, alt, qf] : weak ? [qf, alt, 'live', qf, alt] : ['live', qf, 'live', alt, qf];
    // What we've already said to make comes first, in the order we said it. Then the rest, leaving out anything that does badly here.
    const every = bigSongs(A, 9999), told = said.filter((m, i) => said.findIndex(q => q.song === m.song) === i && every.some(s => s.key === m.song)).slice(0, 5), fair = (f: Format): Format => (f === 'live' || standing(A, f).is !== 'low' ? f : f === qf ? (weak ? alt : 'live') : qf);
    const rest = rota.slice(told.length).map(fair); if (told.length && rest.length > 1 && rest[0] === told[told.length - 1].fmt) rest.push(rest.shift()!);
    [...told.map(m => m.fmt), ...rest].forEach((f, i) => {
      const lacks = (s: Big) => (LIVE.includes(f) ? !s.slots[2] : WORDS.includes(f) ? !s.slots[1] : !A.songs.get(s.key)?.versions.some(v => v.fmt === f)), s = told[i] ? every.find(q => q.key === told[i].song) : left.find(q => lacks(q) && !told.some(m => m.song === q.key)); if (!s) return;
      const spot = left.findIndex(q => q.key === s.key); if (spot >= 0) left.splice(spot, 1); ev.push({ w: i * step, lane: lane(f), name: s.name, what: NAME[f]! });
      const n = s.slots.slice(0, 3).filter(Boolean).length; cards.push({ clip: s.id, when: day(start + i * step * WEEK), name: s.name, what: `${NAME[f]}. ${short(s.views)} views, ${n === 1 ? 'one version so far' : `no ${f === 'live' ? 'live version' : f === 'lyric' ? 'lyric video' : f === 'bts' ? 'film of it being made' : NAME[f]!.toLowerCase()} yet`}.`, hot: !i });
    });
  }
  const cells = LANES.map(l => ({ key: l.key, label: l.key === 'extra' ? 'Behind the scenes, remix' : l.label, cells: Array.from({ length: weeks }, (_, w) => (l.key === 'shorts' ? (ans.have.includes('none') && w % 2 ? 0 : 1) : ev.filter(e => e.w === w && e.lane === l.key).length)) }));
  return {
    id: 'plan', scene: 'seq',
    say: { kicker: release ? `Next time: ${ans.nextName || `the next ${ans.next}`}, week by week${dated ? `, out ${day(R!, true)}` : ''}` : `The next ${words(out8 ? 8 : weeks)} weeks`, head: release ? 'Every format has a job.\nNo long gaps.' : out8?.waiting ? 'Don’t wait for the album.\nKeep these going until it’s out.' : out8 ? `${out8.name} isn’t finished.\nHere’s what keeps it going.` : 'New versions of songs\npeople already love.', punch: 'A Short every week. Something full-length every two to three. That’s YouTube’s advice, laid out.' },
    data: { weeks, lanes: cells.filter(l => l.cells.some(Boolean)), out, names: ev.filter(e => e.lane === 'video').map(e => ({ at: e.w, name: e.name })), quiet: null, plan: true, cards: cards.slice(0, 5) },
  };
}

/* ── Three things ────────────────────────────────────────────────── */

export function threeSlide(ideas: Idea[], more: (Next | undefined)[], first: string): { slide: Slide; moves: Next[] } {
  const own = ideas.map(i => i.next), xs = [...own, ...more.filter((n, i, l): n is Next => !!n && !own.some(q => q.key === n.key) && l.findIndex(q => q?.key === n.key) === i)].slice(0, 3);
  // The big ideas come first. Sorted by date, the smallest job would be number one.
  const order = xs, when = (n: Next) => (n.when === 0 ? 'This week' : n.when === 'release' ? 'Next release' : `From ${first}`);
  return { moves: order, slide: {
    id: 'moves', scene: 'three', say: { kicker: 'If you only remember one page', head: `Do these ${words(order.length)}.` },
    data: { moves: order.map(n => ({ key: n.key, title: n.title, do: n.do, when: when(n), effort: n.effort, practice: n.practice, guide: n.guide, link: n.link, clip: n.clips[0], ...(n.makes ? { makes: n.makes } : {}), ...(n.fmt ? { fmt: n.fmt } : {}) })) },
  } };
}
