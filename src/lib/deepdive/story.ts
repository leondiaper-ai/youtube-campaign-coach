/**
 * Turns what we found into a deep dive: the story, the advice and the plan.
 *
 * Every figure is written here, from the analysis, never by a model. An AI pass (writer.ts) may later improve
 * the wording of a line, but it cannot add a number, a video or a claim, and a line that fails is simply left as it was.
 *
 * House rules, from Leon's corrections on past decks:
 * one claim per slide; start from what works; at most three moves, each naming a real video; no rights talk on slides;
 * never say one thing caused another; never recommend footage we have not seen signs of.
 */
import { fanLines,
  a, analyse, cap, DAY, dateKey, day, days, daysBetween, FORMAT_NAME, isNews, list, median, month, planStart, playbook, plural, shape, short, shortKind, t, thingOf, words,
  type Analysis, type Shape,
} from './analyse';
import { afterCover, markOf, movedSlide, phaseOf, promises, scoreSlide, sides, versusSlide, type Mark, pairsSlide } from './after';
import { toolsSlide } from './tools';
import { compareSlide, lessonsSlide } from './compare';
import { numbers, smallPrint } from './numbers';
import { homeSlide, tuneSlide } from './profile';
import { effortSlide, forDj } from './effort';
import { usualOf } from './ideas';
import { auditSlide, favesSlide, jobCover, jobMoves, pagesFor, tighten, type Job } from './jobs';
import { assetSlide, bigIdeas, bigSongs, eraBig, eraLabel, ideaSlide, lastSlide, pattern, planSlide, rolloutSlide, songsSlide, threeSlide, worksSlide } from './direct';
import { checkSlide } from './checklist';
import { findAngles, type Angle } from './angle';
import { fansSlide, next, rhythmSlide, shortsSlide, today } from './chapters';
import { momentDeck } from './moment';
import { dressPages, paletteOf } from './look';
import { guideLink, PRACTICE } from './practice';
import type { Advice, Answers, ChannelRead, Clip, Deck, Era, Frame, Look, Move, Next, Slide, StageCheck } from './types';
import { readWorld, type World } from './world';

const ref = (c: Clip) => c.id;
const x = (n: number) => (n >= 10 ? `${Math.round(n)}` : n.toFixed(1).replace(/\.0$/, ''));
const verOf = (c: Clip) => FORMAT_NAME[c.fmt][0];
/** Someone else's cameras. Their films are not the artist's to post again. */
const PARTNER = /\bnpr\b|tiny desk|colou?rs\b|kexp|\bbbc\b|triple j|open mic|graham norton|jools|kimmel|fallon|\bin session\b|prize|awards?\b|brits?\b/i;
const isMain = (c: Clip) => ['omv', 'lyric', 'visualiser', 'audio', 'live', 'acoustic'].includes(c.fmt);

/* ── Things worth saying, beyond the five stages ─────────────────── */

export type Extras = ReturnType<typeof extras>;
export function extras(A: Analysis, era: Era) {
  const eraSongs = Array.from(new Set(era.clips.filter(c => !c.short && c.song).map(c => c.song!))).map(k => A.songs.get(k)!).filter(Boolean);
  const inEra = new Set(era.clips.map(c => c.id));
  const best = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views)[0];
  const heroes = era.clips.filter(c => c.fmt === 'omv').sort((p, q) => q.views - p.views);

  // A song that kept up with the official videos without having one.
  const unsung = heroes.length ? eraSongs.filter(s => !s.versions.some(v => v.fmt === 'omv'))
    .map(s => ({ song: s, clip: best(s.versions.filter(v => inEra.has(v.id) && ['lyric', 'visualiser', 'audio'].includes(v.fmt))) }))
    .filter(s => s.clip && s.clip.views >= Math.max(10_000, heroes[heroes.length - 1].views * 0.4)).sort((p, q) => q.clip.views - p.clip.views)[0] ?? null : null;

  // Songs people chose, with only one way in.
  const single = eraSongs.map(s => ({ s, long: s.versions.filter(v => !v.short && v.fmt !== 'bts') })).filter(o => o.long.length === 1)
    .map(o => o.long[0]).filter(c => c.id !== unsung?.clip.id).sort((p, q) => q.views - p.views);

  const recentShorts = A.shorts.filter(c => A.now - t(c.at) <= 400 * DAY && A.now - t(c.at) >= 4 * DAY);
  const kinds = (['live', 'cover', 'news', 'moment'] as const).map(k => ({ k, xs: recentShorts.filter(c => shortKind(c) === k) }));
  const live = kinds[0].xs, news = kinds[2].xs;
  // Where the live Shorts were filmed, in the artist's own titles.
  const stage = new Map<string, number>();
  const own = live.filter(c => !PARTNER.test(c.title));
  for (const c of own) {
    if (c.title === c.title.toUpperCase()) continue;
    const m = c.title.match(/\b(?:at|from|in)\s+(?:the\s+)?([A-Z][\w&’' ]{2,34}?)(?:\s+(?:music\s+)?festival)?(?=\s+\d{4}|[.,!#|]|\s*$)/i);
    if (m && /^[A-Z]/.test(m[1]) && !/^(?:him|her|it|them|this|that|us|me|you|my|our|your)\b/i.test(m[1])) stage.set(m[1].trim(), (stage.get(m[1].trim()) ?? 0) + 1);
  }
  const places = Array.from(stage.entries()).sort((p, q) => q[1] - p[1]).map(p => p[0]).slice(0, 3);

  // Newest comments still arriving on an older song.
  const alive = A.top.filter(c => A.now - t(c.at) > 700 * DAY && A.pulse[c.id]).map(c => ({ clip: c, n: A.pulse[c.id].last30 }))
    .sort((p, q) => q.n - p.n)[0] ?? null;
  return { eraSongs, heroes, unsung, single, recentShorts, live, own, news, places, alive, best };
}

const countOf = (missing: number, of: number) => (missing === of ? `None of the ${words(of)} biggest videos has the newer one` : `Only ${words(of - missing)} of the ${words(of)} biggest videos ${of - missing === 1 ? 'has' : 'have'} the newer one`);

/** A video that has had far less time to collect views isn't beaten yet. */
const fair = (older: Clip, newer: Clip, now: number) => t(newer.at) - t(older.at) < 45 * DAY || now - t(newer.at) > 240 * DAY;

const LIFTS: Record<string, string[]> = {
  next: ['second', 'signs'], quiet: ['fullsongs', 'fill', 'live'], standout: ['standout'], songs: ['unsung', 'second'], shorts: ['startshorts', 'standout'], old: ['signs', 'birthday'],
};
const lifts = (focus: string) => LIFTS[focus] ?? [];

/* ── Moves: what to do, and why this channel ─────────────────────── */

/** What the second video should be. Only what this channel has shown works: a weak format isn't an answer because footage exists. */
const SECOND: Record<string, string> = { lyric: 'a lyric video', live: 'one song live', visualiser: 'a visualiser', acoustic: 'a stripped-back take', bts: 'a film of it being made' };
export function secondOf(A: Analysis): { pick: Analysis['formats'][number] | null; after: string } {
  const best = A.formats.find(f => f.fmt !== 'omv'), live = A.formats.find(f => f.fmt === 'live'), pick = best && SECOND[best.fmt] ? best : null;
  return { pick, after: pick ? SECOND[pick.fmt] : live && best && live.mid < best.mid * 0.4 ? 'a lyric video' : 'a live take or lyric video' };
}

export function findMoves(A: Analysis, era: Era, E: Extras, stages: StageCheck[], ans: Answers, W?: World, angle?: Angle): Move[] {
  const out: Move[] = [];
  const add = (m: Move) => out.push(m);
  const has = (k: Answers['have'][number]) => ans.have.includes(k);
  const lf = A.formats.find(f => f.fmt === 'live'), topOther = A.formats.find(f => f.fmt !== 'omv'), liveLow = !!lf && !!topOther && lf.mid < topOther.mid * 0.4;
  const S = A.signs, wrong = S.signs.filter(s => s.problem === 'wrong artist'), old = S.signs.filter(s => s.problem === 'old news'), two = S.signs.find(s => s.problem === 'two names'), silent = S.signs.filter(s => s.problem === 'no mention');
  const latest = S.latest;
  const nextUp = ans.next !== 'none' ? ans.nextName || (ans.next === 'tour' ? 'the tour' : `the next ${ans.next}`) : null;

  const big = S.signs.filter(s => s.problem !== 'typo');
  if (big.length >= 2 || wrong.length || two) {
    const top = S.checked[0];
    const what = nextUp && ans.next !== 'none' ? nextUp : latest?.name ?? 'what’s new';
    const lead = big[0].clip === top || !two ? big[0] : big.find(s => s.problem !== 'two names') ?? big[0];
    add({
      key: 'signs', title: `Point the big videos at ${what}`, clips: [lead.clip.id], effort: 'This week', practice: 'refresh',
      do: `${wrong.length ? `Take the line about ${wrong[0].found} out from under ${wrong[0].clip.label}. ` : ''}${two ? `Settle on one name for the ${A.coming!.kind} and use it everywhere. ` : ''}Rewrite the first line on the ${words(S.checked.length)} most-watched videos, starting with ${lead.clip.label}. Say what’s new and link to it. Then pin a comment that says the same.`,
      why: two ? `The channel calls the new ${A.coming!.kind} ${A.coming!.name} in some places and ${two.found} in others.${S.quiet ? ` ${countOf(S.quiet, S.checked.length)}.` : ''}` : old.length >= 2 ? `${cap(words(old.length))} of the ten biggest videos still say pre-order ${old[0].found}, which came out in ${month(A.eras.find(e => e.name === old[0].found)?.drop ?? A.now)}.`
        : wrong.length ? `Under ${wrong[0].clip.label}${wrong[0].clip === top ? ', the most-watched video,' : ''} it says “${wrong[0].quote}”.${S.quiet ? ` ${S.quiet === S.checked.length ? 'None of the ten biggest mention' : `${cap(words(S.quiet))} of the ten biggest don’t mention`} ${latest!.name}.` : ''}`
          : nextUp && !A.coming && latest && A.now - t(latest.start) > 300 * DAY ? `Those ten have ${short(S.checked.reduce((n, c) => n + c.views, 0))} views between them, and people still arrive there first.`
          : `${S.quiet === S.checked.length ? 'None of the ten biggest videos mention' : `${cap(words(silent.length))} of the ten biggest videos don’t mention`} ${latest!.name}.`,
      diary: `New first line on ${list([...Array.from(new Set(big.filter(s => s.problem !== 'two names').map(s => s.clip.label))).slice(0, 2), 'the rest of the top ten'])}.`,
      start: `Start with ${lead.clip.label}.\n${short(lead.clip.views)} views, one line to change.`,
      score: 6 + old.length * 0.5 + (wrong.length ? 3 : 0) + (two ? 3 : 0) + big.length * 0.2,
    });
  }

  const st = A.standout;
  const newsy = !!st?.clip.short && !st.clip.song && isNews(st.clip);
  if (st?.clip.short && !newsy) {
    const kind = shortKind(st.clip), full = st.hasFull, song = !!st.clip.song || kind === 'live' || kind === 'cover', name = song ? st.clip.label : `“${st.clip.label}”`;
    add({
      key: 'standout', title: song ? `Follow ${st.clip.label}` : `Make another ${name}`, clips: [st.clip.id, ...E.live.filter(c => c.id !== st.clip.id).sort((p, q) => q.views - p.views).slice(0, 2).map(ref)],
      effort: full ? 'This week' : !song ? 'Needs a small shoot' : has('live') || has('archive') || has('phone') ? 'Uses what you have' : 'Needs a small shoot', practice: kind === 'cover' ? 'covers' : 'more',
      do: full ? `Set the full version as the Short’s Related video today. Then post a second clip from the same performance.`
        : kind === 'cover' ? `Is there a full version of the ${st.clip.label} cover? Put it on the channel, or link the Short to wherever it lives. Then plan one more cover.`
          : song ? `Is there a longer version of ${st.clip.label}? Put it up and link the Short to it. Then try one more in the same style.`
            : 'Watch it back together. What made people stop: the face, the line, the timing? Make two more with the same idea this month.',
      why: `It has ${short(st.clip.views)} views. A typical Short here gets ${short(st.typical)}.${full || !song ? '' : ' There’s no full version on the channel to watch next.'}`,
      diary: !song ? 'Same idea, new moment. One this week, one the week after.' : full ? 'Link it to the full version. Then a second clip from the same performance.' : kind === 'cover' ? 'Get the full cover up, or link to it. Pick the next one to cover.' : 'Get the longer version up and link the two.',
      start: `Start with ${name}.\nIt’s already found people.`,
      score: (song ? 6.5 : 5.2) + Math.min(3, st.times / 15),
    });
  }

  if (E.unsung) {
    const footage = has('live') && !liveLow;
    const u = E.unsung, c = u.clip, hero = E.heroes[E.heroes.length - 1];
    const later = u.song.versions.filter(v => !v.short && t(v.at) > t(c.at) + DAY && v.fmt !== 'bts').sort((p, q) => q.views - p.views)[0];
    add({
      key: 'unsung', title: `Give ${u.song.name} another turn`, clips: [c.id, ...(later ? [later.id] : [])], practice: 'formats',
      effort: later?.fmt === 'live' ? 'Nothing new to film' : footage || has('archive') ? 'Uses what you have' : 'Needs a small shoot',
      do: later?.fmt === 'live' ? `The live version is already up. Cut three Shorts from it, one a week, and link each one to it.` : `${footage ? `Put up ${u.song.name} live, as its own video` : has('phone') ? `Film ${u.song.name} in one take: a room, a phone, the song` : later ? `Cut two or three Shorts from the ${verOf(later)} and link each one to it` : `Make a second version: live, acoustic or a simple one-take film`}. ${footage || has('phone') ? 'Cut two Shorts from it and link them back.' : ''}`.trim(),
      why: `Its ${verOf(c)} has ${short(c.views)} views${!fair(c, hero, A.now) ? '' : c.views >= hero.views * 1.15 ? `, more than the official video for ${hero.label}` : `, ${c.views >= hero.views * 0.8 ? 'close to' : 'against'} ${short(hero.views)} for the official video for ${hero.label}`}. It never had an official video of its own.${later ? ` The ${later.fmt === 'live' ? 'live version' : verOf(later)} added ${short(later.views)}.` : ''}`,
      tag: later?.fmt === 'live' ? 'Shorts + link' : undefined,
      diary: later?.fmt === 'live' ? 'First of three Shorts from the live version, linked to it.' : `${footage ? 'The live version' : 'A one-take version'}, as its own video. Two Shorts from it.`,
      start: `Start with ${u.song.name}.\nPeople already picked it.`,
      score: 6.2,
    });
  }

  const fullLive = A.long.filter(c => c.fmt === 'live' && A.now - t(c.at) < 540 * DAY);
  if (E.own.length >= 4 && E.places.length && (A.quietLong ?? 0) > 60) {
    const songs = Array.from(new Set(E.own.filter(c => c.song).sort((p, q) => q.views - p.views).map(c => c.label))).slice(0, 2);
    add({
      key: 'fullsongs', title: 'Turn the live clips into full songs', clips: [...E.own].sort((p, q) => q.views - p.views).slice(0, 3).map(ref), practice: 'longform',
      effort: 'Uses what you have',
      do: `Find the longest cut you have from ${list(E.places)}. Put up one full song every two to three weeks${songs.length ? `, starting with ${list(songs)}` : ''}. Link the matching Short to each one.`,
      why: `${cap(words(E.own.length))} live Shorts from ${words(E.places.length)} ${E.places.length === 1 ? 'show' : 'shows'} in the last year${A.quietLong ? `, and no full-length video for ${A.quietLong} days` : ''}. People see 30 seconds and there’s no full performance to watch next.`,
      diary: `${songs[0] ?? 'The first song'} in full, from the longest cut you have. The Short is already up, so link them.`,
      start: `Start with ${songs[0] ?? 'one song'}, in full.\nThe clip is already out there.`,
      score: 7.4,
    });
  } else if (fullLive.length && A.formats.length >= 2) {
    const f = A.formats.find(q => q.fmt === 'live');
    const others = A.formats.filter(q => q.fmt !== 'omv' && q.fmt !== 'live');
    const filmed = era.clips.filter(c => c.fmt === 'live' && c.song), next = E.single.filter(c => c.fmt !== 'live').slice(0, 2).map(c => c.label);
    if (f && others.length && f.mid > Math.max(...others.map(o => o.mid)) * 1.05) add({
      key: 'live', title: filmed.length >= 2 ? 'Keep the live videos coming' : 'Do more live', clips: [f.best.id, ...fullLive.filter(c => c.id !== f.best.id).slice(-2).map(ref)], practice: 'more',
      effort: has('live') || has('archive') ? 'Uses what you have' : 'Needs a small shoot',
      do: `${filmed.length ? `${list(filmed.slice(0, 3).map(c => c.label))} ${filmed.length === 1 ? 'has' : 'have'} one already. ` : ''}${next.length ? `Do ${list(next)} next` : `Pick two more songs from ${era.name}`}, ${next.length === 1 ? '' : 'each '}as its own video. One every three weeks is plenty.`,
      why: `Outside the official videos, live does best: a typical live video has ${short(f.mid)} views, against ${short(Math.max(...others.map(o => o.mid)))} for ${FORMAT_NAME[others.sort((p, q) => q.mid - p.mid)[0].fmt][1]}.`,
      diary: `${next[0] ?? `One song from ${era.name}`}, live, as its own video.`, start: `Start with one song, live.\nThat’s what people go for.`,
      score: 5.4,
    });
  }

  if (W?.series) {
    const q = W.series, longs = q.clips.filter(c => !c.short), next = E.single.filter(c => !longs.some(l => l.song === c.song)).slice(0, 2).map(c => c.label);
    add({
      key: 'series', title: `Bring back ${q.name}`, clips: longs.slice(0, 1).map(ref), practice: 'more', effort: has('live') || has('bts') || has('archive') ? 'Uses what you have' : 'Needs a small shoot',
      do: `${next.length ? `Do ${list(next)} next` : 'Do two more songs the same way'}, in the same setting and under the same name. One every three weeks, with two Shorts from each.`,
      why: `Fans already know the name. The most-watched one has ${short(longs[0].views)} views.`,
      diary: `${next[0] ?? 'The next one'}, filmed the same way as the others.`, start: `Start with ${q.name}.\nIt already has a name and an audience.`, score: 6.4,
    });
  }

  if (!A.shorts.length) {
    const pick = [...E.heroes, ...A.top].filter((c, i, l) => l.findIndex(q => q.id === c.id) === i).slice(0, 3);
    add({
      key: 'startshorts', title: 'Start with one Short a week', clips: pick.map(ref), practice: 'shorts', effort: 'Nothing new to film',
      do: `Cut the first six from videos you already have: ${list(pick.map(c => c.label))}. One clear moment each. Link every one to the full video.`,
      why: `There are ${A.long.length} videos on the channel and not one Short.`,
      diary: `First one from ${pick[0].label}. One clear moment, linked to the full video.`, start: `Start with one Short.\nIt’s already in ${pick[0].label}.`,
      score: 7.2,
    });
  } else if (!E.recentShorts.length || (A.now - t(A.shorts[A.shorts.length - 1].at)) / DAY > 45) {
    const lastShort = A.shorts[A.shorts.length - 1];
    add({
      key: 'startshorts', title: 'Bring the Shorts back', clips: E.heroes.slice(0, 3).map(ref), practice: 'shorts', effort: 'Nothing new to film',
      do: `One a week, cut from ${list(E.heroes.slice(0, 2).map(c => c.label).concat(E.heroes.length ? [] : ['the videos you already have']))}. Link each to the full video.`,
      why: `The last Short went up ${days(daysBetween(lastShort.at, A.now))} ago.`, score: 5.8, diary: 'One clear moment from a video you already have, linked to the full thing.', start: 'Start with one Short.\nYou already have the footage.',
    });
  }

  const extend = stages.find(s => s.key === 'extend')!;
  if (extend.verdict !== 'done' && E.heroes.length) {
    const alone = E.heroes.find(h => !A.songs.get(h.song ?? '')?.versions.some(v => !v.short && v.id !== h.id && v.fmt !== 'bts' && t(v.at) > t(h.at))) ?? E.heroes[0];
    const { pick, after } = secondOf(A);
    add({
      key: 'second', title: 'Plan the second video before the first goes out', clips: [alone.id], practice: 'formats', effort: 'For the next release',
      do: `For ${nextUp && ans.next !== 'tour' ? nextUp : 'the next release'}, line up two versions of each single before release day: the official video, then ${after} about ten days later.${pick ? ' After the official videos, that’s what does best here.' : ''}`,
      why: extend.proof, diary: 'Agree the second version before the first is finished.', start: 'Start with the second video.\nPlan it before the first is out.', score: nextUp && ans.next !== 'tour' ? 6.6 : 4.6,
    });
  }

  const b = A.birthdays[0];
  if (b) add({
    key: 'birthday', title: `Get ready for ${b.clip.label} turning ${words(b.years)}`, clips: [b.clip.id], practice: 'anniversary', effort: has('phone') || has('archive') ? 'Uses what you have' : 'Needs a small shoot',
    do: `Put ${day(b.on, true)} in the diary. ${has('archive') ? 'Look for something unseen from the time' : 'One new take, or the story behind it, told to camera'}, and pin it on the original.`,
    why: `The video turns ${words(b.years)} that day, with ${short(b.clip.views)} views.${E.alive?.clip.id === b.clip.id && E.alive.n >= 5 ? ` It picked up ${E.alive.n} new comments in the last month.` : ''}`,
    diary: 'Something new around the old song.', start: `Start planning for ${day(b.on)}.\n${b.clip.label} turns ${words(b.years)}.`,
    score: 4.9,
  });

  if ((A.quietLong ?? 0) > 60 && !out.some(m => m.key === 'fullsongs')) {
    const s = E.single[0] ?? E.heroes[0];
    if (s) add({
      key: 'fill', title: 'Fill the quiet with songs people already picked', clips: E.single.slice(0, 3).map(ref), practice: 'longform', effort: liveLow ? 'Nothing new to film' : has('live') || has('archive') ? 'Uses what you have' : 'Needs a small shoot',
      do: `One full-length video every three weeks from ${era.name}. Start with ${list((E.single.length ? E.single : E.heroes).slice(0, 2).map(c => c.label))}: ${liveLow ? 'a lyric video each, in the record’s own artwork' : has('live') ? 'live, as single songs' : has('bts') ? 'behind the scenes, or how the song was made' : 'a live take, an acoustic one, or how it was made'}.`,
      why: `The last full-length video went up ${days(A.quietLong!)} ago, and ${s.label} still only has one version.`, diary: `${s.label}: a second version, as its own video.`, start: `Start with ${s.label}.\nIt only has one version.`, score: 6,
    });
  }

  // What they told us matters most moves up. It never hides a bigger problem.
  const lift = LIFTS;
  for (const m of out) if (angle?.lift.includes(m.key)) m.score += 1.2;
  for (const m of out) if (ans.focus && lift[ans.focus]?.includes(m.key)) m.score += 2;
  // Two moves about the same thing read as one idea said twice.
  const seen = new Set<string>();
  const twin: Record<string, string> = { fullsongs: 'live', live: 'live', fill: 'live', series: 'live' };
  return out.sort((p, q) => q.score - p.score).filter(m => { const k = twin[m.key] ?? m.key; if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ── The plan ────────────────────────────────────────────────────── */

export type Step = { when: string; title: string; what: string; clip?: string; tag: string };
export function buildPlan(A: Analysis, era: Era, E: Extras, moves: Move[], ans: Answers): { steps: Step[]; anchored: boolean; note: string } {
  const start = planStart(A.now), wk = (n: number) => start + n * 7 * DAY;
  const by = (k: string) => moves.find(m => m.key === k);
  const typical = A.formats.find(f => f.fmt === 'live') ?? A.formats.find(f => f.fmt !== 'omv') ?? A.formats[0];
  const steps: Step[] = [];
  const signs = by('signs');
  const release = ans.next !== 'none' && ans.next !== 'tour' && ans.nextDate ? t(ans.nextDate) : null;
  const what = ans.nextName || (ans.next === 'album' ? 'the album' : ans.next === 'single' ? 'the single' : 'the tour');

  if (release && release > A.now + 10 * DAY && release < A.now + 300 * DAY) {
    const at = (d: number) => day(release + d * DAY);
    if (signs) steps.push({ when: 'Now', title: 'Fix the signposts', what: `Update the biggest videos so they point to ${what}.`, clip: signs.clips[0], tag: 'This week' });
    const warm = by('fullsongs') ?? by('unsung') ?? by('live') ?? by('fill');
    if (warm && release - A.now > 45 * DAY) steps.push({ when: `From ${day(start)}`, title: 'Warm the channel up', what: warm.diary, clip: warm.clips[0], tag: 'Every 2–3 weeks' });
    steps.push({ when: `${at(-21)} to ${at(-1)}`, title: 'Tease it', what: `A Short every few days: the hook, the room, the people on it. Trailer up around ${at(-14)}.`, clip: by('standout')?.clips[0] ?? E.recentShorts.at(-1)?.id, tag: 'Shorts' });
    steps.push({ when: at(0), title: `${cap(what)} arrives`, what: `One main video, as a Premiere, with ${A.artist} in the chat.`, tag: 'The main event' });
    steps.push({ when: `${at(3)} to ${at(7)}`, title: 'Keep the week going', what: 'Two or three Shorts from the video, each linked back to it.', tag: 'Shorts' });
    steps.push({ when: at(12), title: 'The second video', what: 'A live take or lyric video of the same song, while people are still looking.', clip: E.unsung?.clip.id, tag: 'Full-length' });
    steps.push({ when: at(30), title: 'Look at what moved', what: 'Which version, and which Shorts, did people go for? Make the next one more like that.', tag: 'Check' });
    return { steps: steps.slice(0, 6), anchored: true, note: `Built around ${day(release, true)}. If the date moves, the gaps stay the same.` };
  }

  const push = (n: number, s: Omit<Step, 'when'>) => steps.push({ when: `${day(wk(n))}`, ...s });
  if (signs) push(0, { title: 'Fix the signposts', what: signs.diary, clip: signs.clips[0], tag: 'An afternoon' });
  const st = by('standout'), ss = by('startshorts');
  if (st) push(steps.length ? 1 : 0, { title: st.title, what: st.diary, clip: st.clips[0], tag: 'Short + link' });
  else if (ss) push(steps.length ? 1 : 0, { title: ss.title, what: ss.diary, clip: ss.clips[0], tag: 'Weekly from here' });
  const long = [by('unsung'), by('fullsongs') ?? by('live') ?? by('fill')].filter((m): m is Move => !!m);
  const picks = E.own.filter(c => c.song).sort((p, q) => q.views - p.views).map(c => c.label).filter((l, i, arr) => arr.indexOf(l) === i);
  if (long[0]) push(2, { title: long[0].title, what: long[0].diary, clip: long[0].clips[0], tag: long[0].tag ?? 'Full-length' });
  const rest = long[1];
  // Don't put the same song in the diary twice.
  const seconds = E.single.filter(c => !long[0]?.diary.includes(c.label));
  const second = rest?.key === 'fullsongs' && picks[0] ? { title: `${picks[0]}, the full song`, what: `The longest live cut you have. The Short is already up, so link it across.`, clip: E.own.find(c => c.label === picks[0])?.id }
    : { title: seconds[0] ? `A second version of ${seconds[0].label}` : 'The next song', what: 'The next song people picked: live, acoustic or one take. Two Shorts from it, linked back.', clip: seconds[0]?.id ?? E.heroes[1]?.id };
  push(5, { ...second, tag: 'Full-length' });
  push(6, { title: 'Look at what moved', what: typical ? `If the first one passes ${short(typical.mid)} views, about typical for ${a(FORMAT_NAME[typical.fmt][0])} here, make two more like it. If not, switch the format, not the song.` : 'Do more of whichever one people went for.', tag: 'Check' });
  const b = A.birthdays[0];
  if (b && t(b.on) > wk(7)) steps.push({ when: day(b.on, true), title: `${b.clip.label} turns ${words(b.years)}`, what: 'Something new around the old song.', clip: b.clip.id, tag: 'One to plan for' });
  return { steps: steps.slice(0, 6), anchored: false, note: 'One full-length video every three weeks, a Short a week in between.' };
}

/* ── The title: what's working, then the turn ────────────────────── */

function titleOf(A: Analysis, era: Era, E: Extras, stages: StageCheck[], ans: Answers): [string, string] {
  const st = A.standout, stage = (k: string) => stages.find(s => s.key === k)!.verdict;
  const strength = st?.clip.short && st.times >= 10 ? `${st.clip.label} took off.`
    : E.heroes.length >= 2 && !A.shorts.length ? `${cap(words(E.heroes.length))} big videos.`
      : E.unsung ? `${E.unsung.song.name} did it without a video.`
        : E.heroes.length >= 2 ? `${era.named ? era.name : 'The last record'} had its big moments.`
          : A.top[0] ? `People still come for ${A.top[0].label}.` : `${A.artist} on YouTube.`;
  const upcoming = ans.next !== 'none' && (ans.nextName || ans.nextDate);
  const turn = st?.clip.short && st.times >= 10 ? (st.hasFull ? 'Now give people the full version.' : 'What do they watch next?')
    : !A.shorts.length ? 'Not one Short.'
      : upcoming ? `Let’s set up ${ans.nextName || `the next ${ans.next}`}.`
        : (A.quietLong ?? 0) > 60 ? 'What fills the quiet?'
          : stage('extend') !== 'done' ? (strength.endsWith('its big moments.') ? 'Give them a second life.' : 'Now give the songs a second life.') : 'Here’s where to build next.';
  return [strength, turn];
}

/* ── The deck ────────────────────────────────────────────────────── */

export function pickEra(A: Analysis, id?: string): Era | null {
  return A.eras.find(e => e.id === id) ?? A.eras[A.eras.length - 1] ?? null;
}


export function buildDeck(read: ChannelRead, ans: Answers, looks: Look[], id: string, frames: Record<string, Frame> = {}, mark: Mark | null = null): Deck {
  const A = analyse(read);
  let era = pickEra(A, ans.era);
  if (!era) throw new Error('not-enough');
  if (ans.eraName?.trim()) { era = { ...era, name: ans.eraName.trim().slice(0, 60), named: true }; A.eras = A.eras.map(e => (e.id === era!.id ? era! : e)); }
  // Mid-campaign the channel hasn't named the record yet, but the plan did.
  if (ans.out && mark?.nextName && !era.named && phaseOf(era, A.now, mark) === 'during') { era = { ...era, name: mark.nextName, named: true }; A.eras = A.eras.map(e => (e.id === era!.id ? era! : e)); }
  const stages = playbook(era, A.clips, A.songs, A.now);
  const E = extras(A, era);
  const W = readWorld(read, A), angles = findAngles(A, era, E, W), world = angles[0]?.key === 'world' ? angles[0].slide : null;
  const all = findMoves(A, era, E, stages, ans, W);
  const look = looks.find(l => l.id === ans.look) ?? looks[0];
  const X = { read, A, era, E, W, ans, stages, moves: all };

  /* One or two ideas. Everything else in the deck is there to prove them or to act on them. */
  const songs = bigSongs(A, 5), P = pattern(A, era), ideas = bigIdeas(X, ans.out && eraBig(A, era).length >= 3 ? eraBig(A, era) : songs, P), has = (...ks: string[]) => ideas.some(i => ks.includes(i.key));
  const [t1, t2] = ideas[0]?.cover ?? [`${A.artist}`, 'on YouTube.'];

  /* Cover: two years of uploads as one strip. */
  const from = A.now - 730 * DAY, strip = shape(A.clips, from, A.now);
  const cover: Slide = {
    id: 'cover', scene: 'cover', art: look.cover,
    say: { kicker: `${A.artist} on YouTube · ${{ fix: 'What’s wrong, and the fix', good: 'What the channel is good at', fans: 'What the fans love', audit: 'The audit', plan: 'The plan', after: '', moment: 'The big moment', all: 'The full deep dive' }[ans.job ?? 'all']} · ${month(A.now)}`, head: `${t1}\n${t2}` },
    data: { strip: strip.strip, from: strip.from, to: strip.to, eras: A.eras.filter(e => e.named && t(e.end) > from).map(e => ({ name: e.name, from: e.start, to: e.drop ?? e.end })) },
  };

  /* The actual words on a big video, when they're wrong. */
  const S = A.signs, old = S.signs.filter(s => s.problem === 'old news'), sign = S.signs.find(s => s.problem === 'two names') ?? S.signs.find(s => s.problem === 'wrong artist') ?? S.signs.find(s => s.problem === 'typo') ?? (old.length >= 2 ? old[0] : undefined);
  const to = ans.next !== 'none' && ans.nextName ? ans.nextName : S.latest?.name ?? 'what’s out now';
  const signs: Slide | null = !sign ? null : {
    id: 'signs', scene: 'signs', art: sign.clip.id,
    say: {
      kicker: 'The easy win',
      head: sign.problem === 'two names' ? `The new ${A.coming!.kind} has\ntwo names on the channel.` : sign.problem === 'typo' ? `One title spells\nthe name wrong.` : sign.problem === 'wrong artist' ? `${sign.clip === S.checked[0] ? 'The biggest video' : sign.clip.label}\nnames the wrong artist.` : `${cap(words(old.length))} of the top ten\nstill say pre‑order ${sign.found}.`,
      body: sign.problem === 'two names' ? `It’s ${A.coming!.name} on the newest videos, and ${sign.found} on ${words(A.coming!.other!.clips.length)} others.` : sign.problem === 'typo' ? `${sign.clip.label} went up as “${sign.quote}”.` : `This is ${sign.where <= 3 ? 'near the top of' : 'in'} the description today.`,
    },
    data: {
      title: sign.clip.title, views: short(sign.clip.views), was: sign.quote, keep: false, now: `New: ${to} → [link]`,
      more: S.signs.filter((s, i, l) => s !== sign && s.problem !== 'no mention' && s.clip.label !== sign.clip.label && l.findIndex(q => q.clip.label === s.clip.label) === i).slice(0, 5).map(s => ({ label: s.clip.label, views: short(s.clip.views), problem: s.problem === 'old news' ? `still says pre-order ${s.found}` : s.problem === 'typo' ? `title says ${s.found}` : s.problem === 'two names' ? `says ${s.found}` : `names ${s.found}` })),
    },
    next: next({ key: 'fix', title: `Fix ${sign.clip.label} today`, do: 'Then check the rest of the ten most-watched. No filming, an afternoon.', effort: 'This week', practice: 'refresh', clips: [sign.clip.id], score: 6 }),
  };

  /* No Shorts at all: show the ones already sitting in the videos. */
  const crops = [...E.heroes, ...A.top].filter((c, i, l) => l.findIndex(q => q.id === c.id) === i).slice(0, 4);
  const noshorts: Slide | null = A.shorts.length ? null : { id: 'noshorts', scene: 'noshorts', say: { kicker: 'Shorts', head: `${A.long.length} videos.\nNo Shorts.`, body: `They’re already in there. Start with ${list(crops.slice(0, 2).map(c => c.label))}.` }, data: { clips: crops.map(c => ({ id: c.id, label: c.label })) } };

  const job: Job = ans.job ?? 'all', now = job === 'moment' ? momentDeck(read, A, era, ans.clip) : null, pages = now?.pages ?? pagesFor(job, ans), shown = !pages || pages.includes('idea1');
  const front = today(X), rhythm = rhythmSlide(X, shown && has('quiet', 'busy', 'stopped', 'noshorts', 'build')), covered = songsSlide(X, songs, shown && has('nolive')), works = worksSlide(X, shown && has('winner', 'onefmt')), clips4 = shortsSlide(X, shown && has('spike', 'stopped', 'busy', 'noshorts')), said = fansSlide(X, shown && has('nolive'));
  const effort = effortSlide(A), faves = favesSlide(A, ans), audit = auditSlide(A, ans), tools = toolsSlide(read, A, era, ans), home = homeSlide(read, A, era, ans, false), tune = tuneSlide(A, false, ans), lead = job === 'audit' ? covered?.next?.makes?.[0]?.fmt : job === 'good' ? works?.next?.fmt : ideas.map(i => i.next.fmt ?? i.next.makes?.[0]?.fmt).find(Boolean), mix = ans.out ? null : compareSlide(A, era, ans, lead), mixNext = mix?.next; if (mix) mix.next = undefined;
  // A record's coming, so look at how the last two went first.
  const pair = !ans.out && (ans.next === 'album' || ans.next === 'single') ? sides(A, era) : null, lessons = pair ? lessonsSlide(A, pair.now, pair.then, stages, ans) : null, before = pair ? versusSlide(A, pair) : null;
  if (world) world.next = next({ key: 'shelf', title: `Give ${String((world.data!.things as { name: string }[])[0].name)} its own shelf`, do: 'One playlist each, near the top. Then make the next one, so people learn to expect it.', effort: 'This week', practice: 'playlists', clips: [], score: 4 });
  const own = now?.moves ?? jobMoves(job, { effort: effort?.next, works: works?.next, shorts: clips4?.next, faves: faves?.next, front: front.next, fans: said?.next, songs: covered?.next, signs: signs?.next, tune: tune?.next, pace: rhythm?.next, mix: mixNext });
  const three = own ? threeSlide([], own, day(planStart(A.now))) : threeSlide(mixNext ? [] : ideas, [mixNext, ...(mixNext ? ideas.filter(i => !(/live/.test(mixNext.title) && i.key === 'nolive') && !(/Shorts/.test(mixNext.title) && i.fam === 'shorts') && !(/lyric|visualiser/.test(mixNext.title) && i.key === 'winner')).map(i => i.next) : []), signs?.next, front.next, covered?.next, works?.next], day(planStart(A.now)));
  const line1 = jobCover(job, A, ans, faves, audit); if (now ?? line1) cover.say.head = (now?.cover ?? line1!).join('\n');
  // An audit opens on what was checked and what's missing. The writer doesn't get to swap that for a slogan.
  if (job === 'audit' && audit.gaps > 0) cover.data = { ...cover.data, keep: true };
  // The calendar starts with what the last page says to make.
  const told = [...three.moves, ...(pages && !pages.includes('idea1') ? [] : ideas.map(i => i.next)), ...(covered?.next ? [covered.next] : [])].flatMap(m => m.makes ?? []);
  three.slide.art = (E.heroes.find(c => !ideas.some(i => i.art === c.id) && c.id !== look.cover) ?? E.heroes[0])?.id;
  /* The record's out: what happened, against the plan and against last time, then what keeps it going. */
  const phase = ans.out ? phaseOf(era, A.now, mark) : 'before', back = ans.out ? sides(A, era) : null, mine = ans.out ? eraBig(A, era) : [];
  const after = (): (Slide | null | undefined)[] => {
    const [a, b] = afterCover(era!, back!, stages, phase as 'after'), short8 = eraLabel(era!).length <= 24 ? eraLabel(era!) : 'The record';
    cover.say = { ...cover.say, kicker: `${A.artist} on YouTube · ${phase === 'during' ? 'Mid-campaign' : 'After the release'} · ${month(A.now)}`, head: `${a}\n${b}` };
    const last = lastSlide(X, P, true); last.say.kicker = `The campaign: ${eraLabel(era!)}`; last.data = { ...last.data, stages: [] };
    // The score page has already said which part fell short, so this one can't say they all landed.
    if (/^Every part/.test(last.say.head) && stages.some(q => q.verdict !== 'done')) last.say.head = 'The whole campaign,\nas it went up.';
    const each = songsSlide(X, mine, has('nolive')); if (each) each.say.kicker = `${short8}, and what each song has`;
    // What people say about this record, if they've said enough. The old favourites have their own deck.
    const ids = new Set(era!.clips.map(c => c.id)), about = { ...read, remarks: read.remarks.filter(r => ids.has(r.videoId)) }, mineA = { ...A, fans: fanLines(about, A.clips) }, heard = about.remarks.length >= 40 && mineA.fans.length >= 3 ? fansSlide({ ...X, read: about, A: mineA }, has('nolive')) : null;
    if (heard) heard.say.kicker = `What the fans say about ${short8 === 'The record' ? 'the record' : short8}`;
    return [cover, front, scoreSlide(A, era!, stages, phase as 'after', mark), versusSlide(A, back!), pairsSlide(A, back!), last, movedSlide(read, A, mark), each, works, tools, heard ?? said, ...ideas.map((i, n) => ideaSlide(i, n, ideas.length, true)), planSlide(X, songs, told, { songs: mine, name: short8, waiting: phase === 'during' }), three.slide];
  };
  const order = (ans.out ? after() : now ? [cover, front, ...now.slides, clips4, three.slide] : [
    cover, front, rhythm, effort, world, ...ideas.map((i, n) => ideaSlide(i, n, ideas.length)), before, lastSlide(X, P, has('quiet', 'build')), lessons, mix, covered, signs, tune, works, tools, home,
    noshorts ?? clips4, said, ...(pages || job === 'all' ? [faves, audit.slide] : []), assetSlide(X, told), ans.asset && (ans.asset === 'song' || ans.next === 'none' || ans.next === 'tour') ? null : rolloutSlide(X), planSlide(X, songs, told), ans.next === 'album' ? checkSlide(read, A, era, E) : null, three.slide,
  ]).filter((s): s is Slide => !!s && (!pages || pages.includes(s.id)));
  if (pages) order.sort((p, q) => pages.indexOf(p.id) - pages.indexOf(q.id));
  const short_ = tighten(order, ans.out ? 'after' : job, ans.next !== 'none'), extra = short_.more.map(m => m.slide);
  /* The same advice twice reads as padding. */
  const given = new Set<string>(order.some(s => s.scene === 'idea') ? ideas.map(i => i.next.key) : []);
  for (const s of [...short_.slides, ...extra]) if (s.next) { if (given.has(s.next.key)) s.next = undefined; else given.add(s.next.key); }
  const line = [...three.moves, ...order.map(s => s.next).filter((n): n is Next => !!n && !three.moves.some(m => m.key === n.key))], slides: Slide[] = [];
  slides.splice(0, slides.length, ...short_.slides, ...extra);
  // Every page wears the artist's own colours, and the lead moves round so no two in a row match.
  const pal = look.pal ?? paletteOf(frames, Object.keys(frames)), worn = dressPages(slides.map(s => s.scene), pal);
  slides.forEach((s, i) => { if (s.scene !== 'cover') s.tint = worn[i]; });

  /* The working, kept off the slides */
  const used = new Set<string>();
  JSON.stringify(slides, (k, v) => { if (typeof v === 'string' && /^[\w-]{11}$/.test(v)) used.add(v); return v; });
  for (const l of looks) for (const v of [l.cover, ...(l.ids ?? [])]) used.add(v);
  // Titles come with typewriter apostrophes. Slides are set in type.
  const slidesSet = JSON.parse(JSON.stringify(A.dj ? forDj(slides) : slides).replace(/(\w)'(?=\w)/g, '$1’')) as Slide[];
  // “Give Harbour another version” names the song and leaves the kind to them, so any version of it counts.
  const open = (n: Next) => { const c = n.key === 'version' || /another version/.test(n.title) ? A.clips.find(q => q.id === n.clips[0]) : null; return n.makes ?? (c?.song ? [{ song: c.song, name: c.label, fmt: 'live' as const }] : undefined); };
  const plain = Array.from(new Map([...ideas.filter((_, i) => order.some(s => s.id === `idea${i + 1}`)).map(i => i.next), ...order.flatMap(s => (s.next ? [s.next] : [])), ...three.moves].map(n => [n.key, { key: n.key, title: n.title, do: n.do, practice: n.practice, ...(open(n) ? { makes: open(n) } : {}), ...(n.fmt ? { fmt: n.fmt } : {}) }])).values());
  const advice = JSON.parse(JSON.stringify(A.dj ? forDj(plain as unknown as Slide[]) : plain).replace(/(\w)'(?=\w)/g, '$1’')) as Advice[];
  const clips = Object.fromEntries(A.clips.filter(c => used.has(c.id)).map(c => [c.id, { title: c.title, label: c.label, views: c.views, at: c.at, short: c.short, hd: c.hd, frame: frames[c.id]?.n ?? (c.short && Object.keys(frames).length ? -1 : 0), zoom: frames[c.id]?.zoom }]));
  const table = (cs: Clip[]): [string, string][] => cs.map(c => [`${c.title}`, `${short(c.views)} · ${day(c.at, true)}`]);
  return {
    id, job: ans.out ? 'after' : job, next: ans.next, made: new Date().toISOString(), readAt: read.at, artist: A.artist, handle: read.channel.handle, channelId: read.channel.id, avatar: read.channel.avatar, banner: frames['@banner'] ? read.channel.banner : '', look, looks,
    title: cover.say.head.replace('\n', ' ').replace(/(\w)'(?=\w)/g, '$1’'), slides: slidesSet.slice(0, short_.slides.length), ...(extra.length ? { more: short_.more.map((m, i) => ({ name: m.name, in: m.in, slide: slidesSet[short_.slides.length + i] })) } : {}), clips, casing: W.casing === 'lower' && A.artist !== A.artist.toLowerCase() ? 'mixed' : W.casing, phase, looked: eraLabel(era).length <= 40 ? eraLabel(era) : undefined, mark: markOf(id, read, ans, three.moves, era), ...(mark ? { before: mark.id } : {}),
    ...(phase === 'after' ? { learnt: { era: era.id, stages: stages.map(q => ({ key: q.key, verdict: q.verdict })), said: mark ? promises(A, mark).map(({ key, verdict }) => ({ key, verdict })) : [] } } : {}),
    advice, usual: usualOf(A),
    analysis: smallPrint(read, [...line, ...all].map(m => m.practice)), numbers: numbers(read, A, era),
  };
}
