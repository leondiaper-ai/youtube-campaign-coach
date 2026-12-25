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
import {
  a, analyse, cap, DAY, dateKey, day, days, daysBetween, FORMAT_NAME, isNews, list, median, month, planStart, playbook, plural, shape, short, shortKind, t, thingOf, words,
  type Analysis, type Shape,
} from './analyse';
import { buildAlbum, kitSlide } from './album';
import { findAngles, voiceSlide, type Angle } from './angle';
import { assets, bareSongs, bigVideos, company, cycleNext, fansSlide, fillGap, lineUp, next, shortsSlides, today } from './chapters';
import { lesson, SEEN, seedOf } from './intel';
import { tintOf } from './look';
import { guideLink, PRACTICE } from './practice';
import type { Answers, ChannelRead, Clip, Deck, Era, Frame, Look, Move, Next, Slide, StageCheck } from './types';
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

const WHO: Record<Answers['who'], string> = { artist: 'For the artist', manager: 'For management', label: 'For the label team', youtube: 'For YouTube' };

export function buildDeck(read: ChannelRead, ans: Answers, looks: Look[], id: string, frames: Record<string, Frame> = {}): Deck {
  const A = analyse(read);
  let era = pickEra(A, ans.era);
  if (!era) throw new Error('not-enough');
  if (ans.eraName?.trim()) { era = { ...era, name: ans.eraName.trim().slice(0, 60), named: true }; A.eras = A.eras.map(e => (e.id === era!.id ? era! : e)); }
  const stages = playbook(era, A.clips, A.songs, A.now);
  const E = extras(A, era);
  const W = readWorld(read, A), angles = findAngles(A, era, E, W);
  // A Short that took off, or having none, is a stronger opening than anything else.
  const flew = A.standout?.clip.short && A.standout.times >= 10 && (!!A.standout.clip.song || shortKind(A.standout.clip) !== 'moment');
  const loud = flew || !A.shorts.length;
  const angle = loud ? undefined : angles[0];
  const all = findMoves(A, era, E, stages, ans, W, angle);
  const moves = all.slice(0, 3);
  const plan = buildPlan(A, era, E, all, ans);
  const look = looks.find(l => l.id === ans.look) ?? looks[0];
  const album = ans.next === 'album';
  const own = titleOf(A, era, E, stages, ans), [t1, t2] = angle ? [angle.title[0], album && ans.nextName ? `Now set up ${ans.nextName}.` : angle.title[1]] : own;
  const slides: Slide[] = [];
  const thing = thingOf(era);

  /* Cover: two years of uploads as one strip. */
  const from = A.now - 730 * DAY;
  const strip = shape(A.clips, from, A.now);
  slides.push({
    id: 'cover', scene: 'cover', art: look.cover,
    say: { kicker: `${A.artist} on YouTube · ${WHO[ans.who]} · ${month(A.now)}`, head: `${t1}\n${t2}`, body: 'Every upload day in the last two years.' },
    data: { strip: strip.strip, from: strip.from, to: strip.to, eras: A.eras.filter(e => e.named && t(e.end) > from).map(e => ({ name: e.name, from: e.start, to: e.drop ?? e.end })) },
  });

  /* The campaign against the playbook. The heart of it. */
  const good = stages.filter(s => s.verdict === 'done').length, bad = stages.filter(s => s.verdict === 'missing');
  const strongest = stages.find(s => s.verdict === 'done'), weakest = bad.find(s => s.key === 'always') ?? bad.find(s => s.key === 'extend') ?? bad[0] ?? stages.find(s => s.verdict === 'partly');
  const X = { read, A, era, E, W, ans, stages, moves: all }, cyc = cycleNext(X, angle?.key === 'gaps');
  const plainStage: Record<string, [string, string, string]> = {
    build: ['The build was there.', 'There was no build-up.', 'The build was thin.'], hero: ['The main videos landed.', 'There was no main event.', 'There was no main event.'], extend: ['The big songs kept going.', 'The big songs got one shot each.', 'The follow-ups came late.'],
    release: ['Release week felt like a week.', 'Release week was one day.', 'Release week was mostly one day.'], always: ['The channel kept moving.', 'Then it went quiet.', 'Then it slowed down.'],
  };
  slides.push({
    id: 'playbook', scene: 'playbook', art: era.cover.id,
    say: {
      kicker: `${era.named ? era.name : cap(era.name)} · the campaign, stage by stage`,
      head: good === 5 ? 'All five stages.\nThat’s rare.' : `${strongest ? plainStage[strongest.key][0] : 'Some of it was there.'}\n${weakest ? plainStage[weakest.key][weakest.verdict === 'missing' ? 1 : 2] : ''}`,
      punch: cyc.think,
    },
    next: cyc.next, beside: cyc.beside,
    data: { stages: stages.map(({ key, name, job, verdict, line, proof }) => ({ key, name, job, verdict, line, proof })) },
  });

  /* This campaign beside the one before: same length of time, counted the same way. */
  const span = (e: Era) => (e.drop ? daysBetween(e.lead.at, e.drop) : 60);
  const before = [...A.eras].reverse().filter(e => t(e.start) < t(era!.start) - 60 * DAY && e.named);
  // Album beside album, wherever there is one.
  const prev = (era.kind === 'album' ? before.find(e => e.kind === 'album') : undefined) ?? before.find(e => span(e) > 40) ?? before[0] ?? null;
  const tail = Math.min(90, daysBetween(era.drop ?? era.start, A.now));
  // With no release day we'd be lining up the wrong weeks, so there's nothing fair to say.
  if (prev && tail >= 30 && (!era.named || era.drop) && prev.drop) {
    const win = (e: Era): Shape => { const d = t(e.drop ?? e.lead.at); return shape(A.clips, d - 120 * DAY, d + tail * DAY); };
    const now = win(era), was = win(prev);
    const formats = (e: Era) => new Set(e.clips.map(c => c.fmt).filter(f => f !== 'other')).size;
    const moreWeeks = now.activeWeeks - was.activeWeeks;
    // The mix of Shorts and full-length is often the real change, even when the rhythm isn't.
    const mix = now.shorts >= 10 && now.shorts >= was.shorts * 2.5 ? 'more' : was.shorts >= 10 && was.shorts >= now.shorts * 2.5 ? 'fewer' : null;
    if (Math.abs(moreWeeks) >= 5 || mix) slides.push({
      id: 'versus', scene: 'versus',
      say: {
        kicker: `${era.name} beside ${prev.name}`,
        head: Math.abs(moreWeeks) <= 2 ? (mix ? `Same rhythm as last time.\n${mix === 'more' ? 'Far more' : 'Far fewer'} Shorts.` : formats(era) > formats(prev) ? `Same rhythm as last time.\nMore kinds of video.` : `Same rhythm\nas last time.`) : moreWeeks > 2 ? `Busier than\nlast time.` : `Quieter than\nlast time.`,
        punch: `${cap(words(now.activeWeeks))} of ${now.weeks} weeks had something new${moreWeeks ? `. Last time it was ${words(was.activeWeeks)}` : ', both times'}.${mix ? ` ${cap(words(now.shorts))} Shorts, against ${words(was.shorts)}.` : ''}`,
      },
      data: {
        note: `From 120 days before each ${thing} to ${tail} days after.`,
        rows: [[era, now], [prev, was]].map(([e, s]) => ({ name: (e as Era).name, when: month((e as Era).drop ?? (e as Era).start), drop: 120, strip: (s as Shape).strip, weeks: `${(s as Shape).activeWeeks}/${(s as Shape).weeks}`, long: (s as Shape).long, shorts: (s as Shape).shorts, formats: formats(e as Era) })),
      },
    });
  }

  /* What people went for */
  const shown = [...E.heroes.slice(0, 3), ...(E.unsung ? [E.unsung.clip] : []), ...era.clips.filter(c => !c.short && isMain(c)).sort((p, q) => q.views - p.views)]
    .filter((c, i, l) => l.findIndex(q => q.id === c.id) === i).slice(0, 4).sort((p, q) => q.views - p.views);
  if (shown.length >= 2) {
    const u = E.unsung, low = E.heroes[E.heroes.length - 1];
    slides.push({
      id: 'worked', scene: 'showcase', art: shown[0].id,
      say: {
        kicker: `${era.named ? era.name : cap(era.name)} · what people went for`,
        head: u ? `${u.song.name} had no video.\n${!fair(u.clip, low, A.now) ? `${short(u.clip.views)} views anyway.` : u.clip.views >= low.views * 1.15 ? `It still beat ${low.label}.` : u.clip.views >= low.views * 0.85 ? 'It kept up with the ones that did.' : `${short(u.clip.views)} views anyway.`}` : shown[0].views >= shown[1].views * 2.5 ? `${shown[0].label}\ndid most of the work.` : shown[0].views >= shown[1].views * 1.4 ? `${shown[0].label}\nwas the one.` : shown.every(c => c.views >= 1_000_000) ? `${cap(words(shown.length))} big songs.\nAll past a million.` : `No single hit.\nPeople went for a few.`,
        body: u ? `Just ${a(verOf(u.clip))}. It never had an official one.` : shown[0].views >= shown[1].views * 1.4 ? `${short(shown[0].views)} views, against ${short(shown[1].views)} for ${shown[1].label}.` : `From ${short(shown[shown.length - 1].views)} to ${short(shown[0].views)} across the ${words(shown.length)}.`,
      },
      data: { clips: shown.map(c => ({ id: c.id, label: c.label, what: verOf(c), views: short(c.views), share: c.views / shown[0].views, mark: c.id === u?.clip.id })) },
    });
  }

  /* The format that isn't there */
  if (!A.shorts.length) {
    const ideas = [...E.heroes, ...A.top].filter((c, i, l) => l.findIndex(q => q.id === c.id) === i).slice(0, 4);
    slides.push({
      id: 'noshorts', scene: 'noshorts',
      say: { kicker: 'Shorts', head: `${A.long.length} videos.\nNo Shorts.`, body: `You don’t need to film anything. There are good moments already sitting in ${list(ideas.slice(0, 3).map(c => c.label))}.`, punch: 'One a week is enough to start.' },
      data: { clips: ideas.map(c => ({ id: c.id, label: c.label })) },
    });
  }

  /* Signposts: the actual words on the biggest videos */
  const S = A.signs, sign = S.signs.find(s => s.problem === 'two names') ?? S.signs.find(s => s.problem === 'wrong artist') ?? (S.signs.filter(s => s.problem === 'old news').length >= 2 ? S.signs.find(s => s.problem === 'old news') : undefined) ?? S.signs.find(s => s.problem === 'no mention') ?? S.signs[0];
  // One quiet video out of ten isn't a problem worth a slide.
  if (sign && (sign.problem !== 'no mention' || (S.latest && (S.quiet >= 2 || (ans.next !== 'none' && !A.coming && A.now - t(S.latest.start) > 300 * DAY))))) {
    const old = S.signs.filter(s => s.problem === 'old news').length;
    // A record from years ago isn't news. What matters is where these point next.
    const due = sign.problem === 'no mention' && ans.next !== 'none' && !A.coming && A.now - t(S.latest!.start) > 300 * DAY, sum = S.checked.reduce((n, c) => n + c.views, 0);
    const to = ans.next !== 'none' && ans.nextName ? ans.nextName : due ? `the ${ans.next}, coming soon` : S.latest?.name ?? 'what’s out now';
    slides.push({
      id: 'signs', scene: 'signs', art: sign.clip.id,
      say: {
        kicker: 'The easy win',
        head: due ? `${short(sum)} views on ten videos.\nPoint them at what’s next.` : sign.problem === 'two names' ? `The new ${A.coming!.kind} has\ntwo names on the channel.` : sign.problem === 'typo' ? `One title spells\nthe name wrong.` : sign.problem === 'wrong artist' ? `${sign.clip === S.checked[0] ? 'The biggest video' : sign.clip.label}\nnames the wrong artist.` : old >= 2 ? `${cap(words(old))} of the top ten\nstill say pre‑order ${sign.found}.` : sign.problem === 'old news' ? `${sign.clip.label}\nstill says pre‑order ${sign.found}.` : `${S.quiet === S.checked.length ? `None of the top ${words(S.checked.length)}` : `${cap(words(S.quiet))} of the top ${words(S.checked.length)}`}\n${S.quiet === S.checked.length ? 'mention' : 'don’t mention'} ${S.latest!.name}.`,
        body: due ? `This is near the top of the description on ${sign.clip.label} today. People still arrive here first.` : sign.problem === 'two names' ? `It’s ${A.coming!.name} on the newest videos, and ${sign.found} on ${words(A.coming!.other!.clips.length)} others, including ${sign.clip.label}.` : sign.problem === 'typo' ? `${sign.clip.label} went up as “${sign.quote}”.` : `${sign.clip.label} has ${short(sign.clip.views)} views. This is ${sign.where <= 3 ? 'near the top of' : 'in'} its description today.`,
        punch: 'No filming. An afternoon to fix.',
      },
      data: {
        title: sign.clip.title, views: short(sign.clip.views), was: sign.quote, keep: sign.problem === 'no mention', now: `New: ${to} → [link]`,
        more: due ? S.checked.filter(c => c !== sign.clip).slice(0, 5).map(c => ({ label: c.label, views: short(c.views), problem: `${short(c.views)} views` })) : S.signs.filter((s, i, l) => s !== sign && s.clip.label !== sign.clip.label && l.findIndex(q => q.clip.label === s.clip.label) === i).sort((a, b) => Number(b.problem === 'typo') - Number(a.problem === 'typo')).slice(0, 5).map(s => ({ label: s.clip.label, views: short(s.clip.views), problem: s.problem === 'old news' ? `still says pre-order ${s.found}` : s.problem === 'wrong artist' ? `names ${s.found}` : s.problem === 'typo' ? `title says ${s.found}` : s.problem === 'two names' ? `says ${s.found}` : `no mention of ${s.found}` })),
      },
    });
  }

  /* Everything the walk needs, each with its next move. */
  const slideOf = (id: string) => slides.find(s => s.id === id) ?? null, moveOf = (...ks: string[]) => { const m = ks.map(k => all.find(q => q.key === k)).find(Boolean); return m ? next(m) : undefined; };
  // The description itself is only worth its own slide when what it says is wrong or years old.
  const loudSign = !!sign && ['wrong artist', 'two names', 'typo'].includes(sign.problem) || S.signs.filter(s => s.problem === 'old news').length >= 2;
  const signs = loudSign ? slideOf('signs') : null; if (signs) signs.next = moveOf('signs');
  const used0 = [angle?.key === 'live' ? ['fullsongs', 'live', 'series'] : angle?.key === 'unsung' ? ['unsung'] : angle?.key === 'world' ? ['series'] : []].flat();
  const at0 = (angle ?? angles[0])?.key;
  const big = bigVideos(X, !!signs), make = assets(X, used0);
  const { slide: kit, full, last: kitEra } = album ? { slide: null, full: true, last: era } : kitSlide(A, era, lesson('picked', seedOf(read.channel.id)));
  const bare = bareSongs(X), alone = angles.find(q => q.key === 'alone')?.slide ?? null;
  if (kit) { kit.next = fillGap(X, kit.data!.rows as { song: string; cells: (string | null)[] }[], [make?.next?.title, at0 === 'unsung' ? moveOf('unsung')?.title : ''].join(' ')) ?? undefined; kit.say.kicker = `What’s missing · ${kitEra.named ? kitEra.name : cap(kitEra.name)}, song by song`; }
  const missing = kit && !full && kit.next ? kit : bare ?? alone;
  const aloneNext = () => { const r = alone!.data!.rows as { id: string; label: string }[]; return { ...company(r[0].label, r.slice(1, 3).map(q => q.label)), clips: [r[0].id] }; };
  if (missing && missing === alone) missing.next = aloneNext();
  const none = slideOf('noshorts'); if (none) none.next = moveOf('startshorts');
  const shorts = none ? [none] : shortsSlides(X), fans = fansSlide(X);
  /* The part only this artist has. It sits where it belongs in the walk, not in a slot of its own. */
  const special = (angle ?? angles[0]) && !(missing === alone && (angle ?? angles[0]).key === 'alone') ? angle ?? angles[0] : angles[1];
  const own1 = special?.slide ?? null, at = special?.key;
  if (own1) own1.next = at === 'world' ? (moveOf('series') ?? next({ key: 'shelf', title: `Give ${String((own1.data!.things as { name: string }[])[0].name)} its own shelf`, do: 'One playlist for each, near the top of the channel. Then make the next one, so people learn to expect it.', effort: 'This week', practice: 'playlists', clips: [], start: 'Start with the playlist.\nThe world is already there.' }))
    : at === 'live' ? moveOf('fullsongs', 'live', 'series') : at === 'gaps' ? moveOf('second', 'fill') : at === 'alone' ? aloneNext() : at === 'busy' ? next({ key: 'land', title: 'Link every Short to something longer', do: 'Go back through the last twenty and set Related video on each. From now on, no Short goes up without something longer behind it.', effort: 'This week', practice: 'related', clips: [], score: 5, start: 'Start with the last twenty Shorts.\nGive each one somewhere to go.' })
      : at === 'catalogue' ? moveOf('birthday', 'signs') : at === 'unsung' ? moveOf('unsung') : undefined;
  if (at === 'live' && make && A.formats.find(f => f.fmt !== 'omv')?.fmt === 'live') make.id = 'dropped';
  const picked = at === 'unsung' ? slideOf('worked') : null; if (picked) picked.next = moveOf('unsung');

  const walk: (Slide | null)[] = [
    slideOf('cover'), today(X), at === 'world' ? own1 : null, voiceSlide(W, 0),
    slideOf('playbook'), at === 'gaps' ? own1 : null, slideOf('versus'), picked,
    big, signs, at === 'catalogue' ? own1 : null,
    at === 'live' ? own1 : null, make?.id === 'assets' ? make : null,
    missing, at === 'alone' && missing !== alone ? own1 : null,
    at === 'busy' ? own1 : null, ...shorts, fans, voiceSlide(W, 1),
    ...(album ? buildAlbum(read, A, era, E, W, ans) : []),
  ];
  const ids = new Set<string>(), order = walk.filter((s): s is Slide => !!s && !ids.has(s.id) && !!ids.add(s.id));

  /* The same advice twice reads as padding, so a repeat gives way to the thing it repeats. */
  const given = new Set<string>();
  for (const s of order) if (s.next) { if (given.has(s.next.key)) s.next = undefined; else given.add(s.next.key); }
  const every = order.map(s => s.next).filter((n): n is Next => !!n), most = new Set([...every].sort((p, q) => q.score - p.score).slice(0, 8).map(n => n.key));
  // The one to start with is the strongest they can do now, not the first in the list. If it needs no camera, it belongs to this week.
  const pull = (n: Next) => n.score + (n.key === own1?.next?.key ? 1.5 : 0) + (ans.focus && lifts(ans.focus).includes(n.key) ? 2 : 0), ready = every.filter(n => most.has(n.key) && n.when !== 'release').sort((p, q) => pull(q) - pull(p)), soon = ready.filter(n => (n.when as number) < 2)[0] ?? null;
  const line = lineUp(every.filter(n => most.has(n.key)).map(n => (n === soon ? { ...n, when: 0 } : n)), planStart(A.now));
  order.push({
    id: 'moves', scene: 'nexts',
    say: { kicker: 'The moves, in order', head: line.length > 1 ? `${cap(words(line.length))} moves.\n${cap(words(line.filter(n => n.on === 'This week').length))} this week.` : 'One thing first.' },
    data: { moves: line.map(m => ({ key: m.key, title: m.title, do: m.do, why: m.why, effort: m.effort, when: m.on, clips: m.clips.slice(0, 1), guide: m.guide, link: m.link })) },
  });
  if (plan.anchored) order.push({ id: 'plan', scene: 'plan', say: { kicker: 'The run-up and the follow-through', head: 'From now\nto the second video.', punch: plan.note }, data: { steps: plan.steps } });
  const lead = (soon ?? ready[0])?.key, first = line.find(n => n.key === lead) ?? line[0];
  order.push({
    id: 'close', scene: 'close', art: first?.clips.find(c => A.long.some(l => l.id === c)) ?? look.cover,
    say: { kicker: first?.on === 'This week' ? 'If you only do one thing this week' : 'If you only do one thing', head: first?.start ?? t2 },
    data: { then: line.filter(n => n !== first).slice(0, 2).map(m => m.title) },
  });
  slides.splice(0, slides.length, ...order);
  const FLOOD = ['voice', 'number', 'power'];
  for (const s of slides) { const cs = s.art ? frames[s.art]?.colours : undefined; if (cs?.length && s.scene !== 'cover') s.tint = tintOf(cs, FLOOD.includes(s.scene)); }

  /* The working, kept off the slides */
  const used = new Set<string>();
  JSON.stringify(slides, (k, v) => { if (typeof v === 'string' && /^[\w-]{11}$/.test(v)) used.add(v); return v; });
  for (const l of looks) used.add(l.cover);
  // Titles come with typewriter apostrophes. Slides are set in type.
  const slidesSet = JSON.parse(JSON.stringify(slides).replace(/(\w)'(?=\w)/g, '$1’')) as Slide[];
  const clips = Object.fromEntries(A.clips.filter(c => used.has(c.id)).map(c => [c.id, { title: c.title, label: c.label, views: c.views, at: c.at, short: c.short, hd: c.hd, frame: frames[c.id]?.n ?? (c.short && Object.keys(frames).length ? -1 : 0), zoom: frames[c.id]?.zoom }]));
  const table = (cs: Clip[]): [string, string][] => cs.map(c => [`${c.title}`, `${short(c.views)} · ${day(c.at, true)}`]);
  return {
    id, made: new Date().toISOString(), readAt: read.at, artist: A.artist, handle: read.channel.handle, channelId: read.channel.id, avatar: read.channel.avatar, look, looks,
    title: `${t1} ${t2}`.replace(/(\w)'(?=\w)/g, '$1’'), slides: slidesSet, clips, casing: W.casing,
    analysis: [
      { heading: 'What this is based on', text: `Every public upload we could read on ${read.channel.handle || A.artist}: ${A.long.length} full-length videos and ${A.shorts.length} Shorts, read on ${day(read.at, true)}. Public YouTube figures only. Nothing from YouTube Studio.` },
      { heading: `${era.named ? era.name : cap(era.name)}, stage by stage`, rows: stages.map(s => [`${s.name}: ${s.verdict === 'done' ? 'there' : s.verdict === 'partly' ? 'partly there' : 'not found'}`, s.proof]) },
      { heading: 'Campaigns we found', rows: A.eras.map(e => [e.name, `${day(e.start, true)} to ${day(e.end, true)}${e.drop ? `, out ${day(e.drop, true)}` : ''}. ${plural(e.clips.length, 'upload')}.`]) },
      ...(angles.length ? [{ heading: 'The angles we weighed up', rows: angles.map((q): [string, string] => [q.title.join(' '), q === angle ? 'The one this is built on.' : q.slide.say.punch ?? q.slide.say.body ?? '']) }] : []),
      { heading: 'The next moves, and what they rest on', rows: line.map((n): [string, string] => [n.title, `${n.do}${n.why ? ` Why: ${n.why}` : ''}`]) },
      { heading: 'Every move we considered', rows: all.map(m => [m.title, m.why]) },
      { heading: 'YouTube’s advice we used', rows: Array.from(new Set([...line, ...all].map(m => m.practice))).map(p => [PRACTICE[p as keyof typeof PRACTICE].line, guideLink(p)]) },
      { heading: 'Biggest videos', rows: table(A.top.slice(0, 10)) },
      { heading: 'How we count', text: 'Views are totals to date, so older videos have had longer to collect them. “Typical” is the middle video, not the average, so one hit can’t skew it, and uses the last five years. A campaign starts at the first single leading to a record and runs 90 days past it. Upload times are London time. Shorts are sorted into kinds by their captions, and fan comments into subjects by keyword, so read both as a guide.' },
      { heading: 'Other channels we’ve studied', text: `Where a slide says how common something is, it’s from the same questions asked of ${SEEN.channels} artists’ public channels in December 2026. It’s a small group picked by hand, so it shows what’s normal among them, not across music.` },
      { heading: 'What we can’t see', text: 'Watch time, where viewers came from, whether someone who saw a Short went on to the full video, paid support, end screens, cards, and videos on other channels. “Not found” means we didn’t find it on this channel. Someone with Studio access should check those before anything big is decided.' },
    ],
  };
}
