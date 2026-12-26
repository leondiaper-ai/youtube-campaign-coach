/**
 * The other half of the cycle: the record's out. What we said to do against what happened, this campaign against the
 * last one, whether the channel moved, and the next eight weeks. Works from the first deck when there is one, and from
 * the channel alone when there isn't. It says what happened, never what caused it.
 */
import { cap, DAY, days, daysBetween, list, median, month, plural, short, t, words, type Analysis } from './analyse';
import { eraLabel } from './direct';
import type { Answers, ChannelRead, Clip, Deck, Era, Slide, StageCheck } from './types';

/** What a deck leaves behind, so the next one can pick up from it. */
export type Mark = NonNullable<Deck['mark']>;
export type Phase = 'during' | 'after';
const WEEK = 7 * DAY;
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);

/** Is the record out, or are we still in the run-up? */
export function phaseOf(era: Era, now: number, mark?: Mark | null): Phase {
  if (era.drop) return t(era.drop) <= now ? 'after' : 'during';
  if (mark?.nextDate) return t(`${mark.nextDate}T00:00:00Z`) <= now ? 'after' : 'during';
  return era.kind === 'singles' && mark?.next === 'album' ? 'during' : 'after';
}

/** The same stretch of each campaign: first single to the same number of days past release. */
function stretch(A: Analysis, era: Era, tail: number) {
  const vids = era.clips.filter(c => c.fmt === 'omv').sort((p, q) => t(p.at) - t(q.at)), from = Math.min(t(era.lead.at), vids[0] ? t(vids[0].at) : Infinity), end = Math.min(A.now, (era.drop ? t(era.drop) : t((vids[vids.length - 1] ?? era.lead).at)) + tail * DAY);
  const xs = A.clips.filter(c => t(c.at) >= from - DAY && t(c.at) <= end + DAY).sort((p, q) => t(p.at) - t(q.at)), weeks = Math.max(1, Math.ceil((end - from) / WEEK)), on = new Set(xs.map(c => Math.min(weeks - 1, Math.max(0, Math.floor((t(c.at) - from) / WEEK))))), live = on.size, beat = Array.from({ length: weeks }, (_, w) => on.has(w)), drop = era.drop ? Math.min(weeks - 1, Math.max(0, Math.floor((t(era.drop) - from) / WEEK))) : -1;
  let gap = 0; for (let i = 1; i < xs.length; i++) gap = Math.max(gap, Math.floor((t(xs[i].at) - t(xs[i - 1].at)) / DAY));
  gap = Math.max(gap, xs.length ? Math.floor((end - t(xs[xs.length - 1].at)) / DAY) : 0);
  const mine = era.clips.filter(c => c.fmt === 'omv'), kinds = new Set(xs.map(c => (c.short ? 'short' : c.fmt))).size;
  return { era, vids: mine, views: mine.reduce((n, c) => n + c.views, 0), uploads: xs.length, weeks, live, beat, drop, gap, all: xs, kinds, face: by(mine)[0] ?? era.cover };
}
export type Side = ReturnType<typeof stretch>;
export function sides(A: Analysis, era: Era): { now: Side; then: Side | null } {
  const tail = era.drop ? Math.min(60, Math.max(0, Math.floor((A.now - t(era.drop)) / DAY))) : 0, i = A.eras.findIndex(e => e.id === era.id), older = A.eras.slice(0, Math.max(0, i)).reverse().filter(e => e.clips.filter(c => c.fmt === 'omv').length >= 2 && t(era.start) - t(e.start) > 120 * DAY);
  // Like with like: an album against the last album, not against the live record in between.
  const prev = older.find(e => e.kind === era.kind && e.named) ?? older.find(e => e.kind === era.kind) ?? older.find(e => e.kind !== 'singles') ?? older[0];
  return { now: stretch(A, era, tail), then: prev ? stretch(A, prev, tail) : null };
}

/** The line the whole deck hangs off: the best true thing about it. */
export function afterCover(era: Era, s: ReturnType<typeof sides>, stages: StageCheck[], phase: Phase): [string, string] {
  const name = eraLabel(era), done = stages.filter(q => q.verdict === 'done').length, dot = /[.!?…]$/.test(name) ? '' : '.', { now, then } = s;
  if (phase === 'during') return [name.length <= 26 ? `${name}, so far.` : 'So far.', done >= 2 ? 'It’s working. Keep going.' : 'Here’s what to fix now.'];
  const first = name.length <= 28 ? `${name}${dot}` : 'The record’s out.';
  if (then && now.views > then.views * 1.05 && now.vids.length && then.vids.length) return [first, 'It went further.'];
  if (then && now.gap <= then.gap * 0.6 && then.gap - now.gap >= 7) return [first, 'It never went quiet.'];
  return [first, done >= 3 ? 'Now keep it going.' : 'It isn’t over yet.'];
}

/** The plan, or the shape of a good campaign, against what actually went up. */
export function scoreSlide(A: Analysis, era: Era, stages: StageCheck[], phase: Phase, mark?: Mark | null): Slide {
  const drop = era.drop ? t(era.drop) : null, lead = t(era.lead.at), heroes = by(era.clips.filter(c => c.fmt === 'omv')), near = (from: number, to: number, ok: (c: Clip) => boolean) => by(A.clips.filter(c => t(c.at) >= from && t(c.at) < to && ok(c)))[0];
  // A picture each, and never the same one twice.
  const used = new Set<string>(), own = (from: number, to: number, ok: (c: Clip) => boolean) => { const c = near(from, to, q => ok(q) && !used.has(q.id)); if (c) used.add(c.id); return c; };
  if (heroes[0]) used.add(heroes[0].id);
  const face: Record<StageCheck['key'], Clip | undefined> = {
    hero: heroes[0], build: own((drop ?? lead) - 21 * DAY, drop ?? lead, c => c.short || c.fmt === 'trailer'),
    release: drop ? own(drop, drop + 8 * DAY, c => !c.short) : undefined, extend: own(t(era.start), A.now + 1, c => !c.short && c.fmt !== 'omv' && c.fmt !== 'audio' && !!c.song && era.clips.some(q => q.id === c.id)), always: drop ? own(drop + 8 * DAY, A.now + 1, c => !c.short) ?? own(drop + 1, A.now + 1, c => !c.short) : undefined,
  };
  const NAME = { build: 'Warm-up', hero: 'Main videos', extend: 'Second versions', release: 'Release week', always: 'Keep it going' }, wait = (k: string) => phase === 'during' && (k === 'release' || k === 'always');
  const cols = stages.map(s => ({ name: NAME[s.key], verdict: wait(s.key) ? 'next' : s.verdict, proof: wait(s.key) ? 'Still to come.' : s.proof, clip: wait(s.key) || s.verdict === 'missing' ? undefined : face[s.key]?.id }));
  const real = cols.filter(c => c.verdict !== 'next'), done = real.filter(c => c.verdict === 'done').length, weak = [...real].reverse().find(c => c.verdict === 'missing') ?? [...real].reverse().find(c => c.verdict === 'partly');
  const weakest = weak ? { 'Warm-up': 'the warm-up', 'Main videos': 'the main videos', 'Second versions': 'the second versions', 'Release week': 'release week', 'Keep it going': 'the weeks after' }[weak.name] : '';
  return {
    id: 'score', scene: 'score', art: heroes[0]?.id ?? era.cover.id,
    say: { kicker: mark ? `The plan from ${month(mark.at)}, against what happened` : 'The campaign, part by part', head: done === real.length ? 'Every part landed.\nKeep this one as the template.' : done ? `${cap(words(done))} of ${words(real.length)} parts landed.\nThe soft spot is ${weakest}.` : `The pieces are there.\nStart with ${weakest}.` },
    data: { cols, said: mark ? promises(A, mark) : [] },
  };
}

/** The three things the first deck asked for, checked against what's gone up since. Anything we can't see is left out. */
export function promises(A: Analysis, mark: Mark): { key: string; title: string; verdict: 'done' | 'partly' | 'missing'; proof: string }[] {
  const since = A.clips.filter(c => t(c.at) > t(mark.at)), long = since.filter(c => !c.short && c.fmt !== 'trailer'), shorts = since.filter(c => c.short), weeks = Math.max(1, (A.now - t(mark.at)) / WEEK), grade = (a: boolean, b: boolean) => (a ? 'done' as const : b ? 'partly' as const : 'missing' as const);
  const label = (cs: Clip[]) => list(Array.from(new Set(cs.map(c => c.label))).slice(0, 3));
  const check: Record<string, () => { verdict: 'done' | 'partly' | 'missing'; proof: string }> = {
    nolive: () => { const l = long.filter(c => c.fmt === 'live' || c.fmt === 'acoustic'); return { verdict: grade(l.length >= 2, l.length > 0), proof: l.length ? `${cap(plural(l.length, 'live or acoustic video'))} since: ${label(l)}.` : 'No live or acoustic video has gone up since.' }; },
    words: () => { const l = long.filter(c => c.fmt === 'lyric' || c.fmt === 'visualiser'); return { verdict: grade(l.length >= 2, l.length > 0), proof: l.length ? `${cap(plural(l.length, 'lyric video or visualiser', 'lyric videos or visualisers'))} since: ${label(l)}.` : 'No lyric video or visualiser has gone up since.' }; },
    onefmt: () => { const v = long.filter(c => c.fmt === 'omv' && c.song), two = v.filter(c => long.some(q => q.song === c.song && q.id !== c.id)); return { verdict: grade(v.length > 0 && two.length >= v.length * 0.75, two.length > 0), proof: v.length ? `${cap(words(two.length))} of ${words(v.length)} new ${v.length === 1 ? 'song' : 'songs'} got a second version.` : 'No new official video since.' }; },
    quiet: () => { let gap = 0, last = t(mark.at); for (const c of long) { gap = Math.max(gap, t(c.at) - last); last = t(c.at); } gap = Math.round(Math.max(gap, A.now - last) / DAY); return { verdict: grade(gap <= 28, gap <= 45), proof: `The longest wait for a full-length video since was ${days(gap)}.` }; },
    shorts: () => { const w = new Set(shorts.map(c => Math.floor((t(c.at) - t(mark.at)) / WEEK))).size; return { verdict: grade(w >= weeks * 0.75, w >= weeks * 0.35), proof: `Shorts in ${words(w)} of ${words(Math.ceil(weeks))} weeks.` }; },
    build: () => { const n = shorts.length; return { verdict: grade(n >= 8, n >= 3), proof: `${cap(plural(n, 'Short'))} since.` }; },
  };
  const as: Record<string, string> = { stopped: 'shorts', noshorts: 'shorts', spike: 'shorts', busy: 'shorts', winner: 'onefmt', gap: 'nolive', gapwords: 'words', gapshorts: 'shorts', pace: 'quiet' };
  return mark.moves.flatMap(m => { const f = check[m.key === 'gap' && !/live/.test(m.title) ? 'words' : as[m.key] ?? m.key]; return f ? [{ key: m.key, title: m.title, ...f() }] : []; }).slice(0, 3);
}

/** Two campaigns, side by side. */
export function versusSlide(A: Analysis, s: ReturnType<typeof sides>): Slide | null {
  const { now, then } = s; if (!then || !now.vids.length || !then.vids.length) return null;
  const a = eraLabel(now.era), b = eraLabel(then.era), fits = (n: string) => n.length <= 24, further = now.views > then.views * 1.05, mid = (x: Side) => median(x.vids.map(c => c.views)), each = !further && now.vids.length < then.vids.length && now.vids.length >= 2 && then.vids.length >= 2 && mid(now) > mid(then) * 1.15, close = !further && now.views >= then.views * 0.85, calmer = now.gap < then.gap * 0.75 && then.gap - now.gap >= 5;
  const head = further ? `The videos went further\nthan ${fits(b) ? b : 'last time'}.` : each ? `Fewer videos,\nbut each one went further.` : calmer ? 'Shorter gaps\nthan last time.' : close ? 'Nearly level already,\nwith less time.' : 'Last time is still ahead.\nIt’s had longer.';
  const col = (x: Side) => ({ name: eraLabel(x.era), year: x.era.drop ? month(x.era.drop) : month(x.era.start), clip: x.face.id, views: short(x.views), of: `views on ${plural(x.vids.length, 'official video')}`, beat: x.beat, drop: x.drop, facts: [{ n: `${x.live}/${x.weeks}`, label: 'weeks with something new' }, { n: days(x.gap), label: 'longest silence' }, { n: String(x.uploads), label: 'uploads' }] });
  return { id: 'versus', scene: 'versus', art: now.face.id, say: { kicker: `${fits(b) ? cap(b) : 'Last time'} against ${fits(a) ? a : 'this time'}`, head, punch: `Views are totals to date, and the older videos have had ${daysBetween(then.era.start, now.era.start) > 500 ? 'years' : 'months'} longer.` }, data: { cols: [col(then), col(now)] } };
}

/** Single against single, matched by their place in each campaign. */
export function pairsSlide(A: Analysis, s: ReturnType<typeof sides>): Slide | null {
  const { now, then } = s; if (!then || now.vids.length < 2 || then.vids.length < 2) return null;
  // One video a song, in the order they came out.
  const singles = (x: Side) => x.vids.filter((c, i, l) => l.findIndex(q => q.song === c.song) === i), N = singles(now), T = singles(then), n = Math.min(3, N.length, T.length); if (n < 2) return null;
  const up = (c: Clip) => { const d = daysBetween(c.at, A.now); return d >= 700 ? `${(d / 365).toFixed(1).replace(/\.0$/, '')} years` : days(d); };
  const rows = Array.from({ length: n }, (_, i) => ({ a: N[i], b: T[i] })).map(({ a, b }) => ({ now: { id: a.id, name: a.label, views: short(a.views), up: up(a), w: Math.round(a.views / Math.max(a.views, b.views) * 100) }, then: { id: b.id, name: b.label, views: short(b.views), up: up(b), w: Math.round(b.views / Math.max(a.views, b.views) * 100) }, ahead: a.views > b.views }));
  const won = rows.filter(r => r.ahead).length;
  return {
    id: 'pairs', scene: 'pairs', art: now.vids[0].id,
    say: { kicker: 'Single against single', head: won === n ? `${n === 2 ? 'Both' : `All ${words(n)}`} singles are ahead\nof last time’s.` : won ? `${cap(words(won))} of ${words(n)} singles\n${won === 1 ? 'is' : 'are'} already ahead.` : 'Last time’s singles lead.\nThey’ve had longer.', punch: 'Matched by their order in the campaign. Public views to date, any paid support included.' },
    data: { rows },
  };
}

/** Has the campaign this plan was for started yet? A record that was already out when the plan was made isn't it. */
export const started = (A: Analysis, mark: Mark) => { const e = A.eras[A.eras.length - 1]; return !(mark.next === 'album' || mark.next === 'single') || !e?.drop || t(e.drop) > t(mark.at); };

/** Two readings of the same counter. Only when there was a first deck. */
export function movedSlide(read: ChannelRead, A: Analysis, mark: Mark | null | undefined): Slide | null {
  if (!mark?.views) return null;
  const up = read.channel.views - mark.views, d = Math.max(1, daysBetween(mark.at, A.now)), subs = read.channel.subs && mark.subs ? read.channel.subs - mark.subs : 0; if (up <= 0 || d < 3) return null;
  const best = by(A.clips.filter(c => t(c.at) > t(mark.at))).slice(0, 3);
  return {
    id: 'moved', scene: 'moved', art: best[0]?.id ?? A.top[0].id, say: { kicker: `Since the first deep dive, ${days(d)} ago`, head: subs > 0 ? 'The channel grew\nwhile the campaign ran.' : 'Here’s what the channel\nadded.' },
    data: { big: `+${short(up)}`, line: `views in ${days(d)}`, facts: [{ n: short(Math.round(up / d)), label: 'a day' }, ...(subs > 0 ? [{ n: `+${short(subs)}`, label: 'subscribers' }] : []), { n: String(A.clips.filter(c => t(c.at) > t(mark.at)).length), label: 'new uploads' }], clips: best.map(c => ({ id: c.id, label: c.label, views: short(c.views) })) },
  };
}

export const markOf = (id: string, read: ChannelRead, ans: Answers, moves: { key: string; title: string }[], era: Era): Mark => ({ id, at: read.at, views: read.channel.views, subs: read.channel.subs, next: ans.next, nextName: ans.nextName, nextDate: ans.nextDate, moves: moves.map(m => ({ key: m.key, title: m.title })), era: era.id });
