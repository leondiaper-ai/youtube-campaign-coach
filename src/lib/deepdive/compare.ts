/**
 * The last campaign against the one being planned, format by format, with a call on each.
 * They tell us which videos are planned. The channel tells us what they did last time and what people here watch.
 */
import { cap, days, list, liveFits, median, short, steerLine, words, type Analysis } from './analyse';
import { type Side } from './after';
import { next } from './chapters';
import { bigSongs, eraLabel, other, standing } from './direct';
import type { Answers, Clip, Era, Format, Planned, Slide, StageCheck } from './types';

const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
export const KINDS: { key: Planned; name: string; many: string; fmts: Format[] }[] = [
  { key: 'omv', name: 'Official videos', many: 'official videos', fmts: ['omv'] }, { key: 'lyric', name: 'Lyric videos', many: 'lyric videos', fmts: ['lyric'] }, { key: 'visualiser', name: 'Visualisers', many: 'visualisers', fmts: ['visualiser'] },
  { key: 'live', name: 'Live', many: 'live videos', fmts: ['live', 'acoustic'] }, { key: 'bts', name: 'Behind the scenes', many: 'behind the scenes videos', fmts: ['bts'] }, { key: 'shorts', name: 'Shorts', many: 'Shorts', fmts: [] },
];
export const madeLast = (era: Era | null | undefined, k: (typeof KINDS)[number]) => (era ? era.clips.filter(c => (k.key === 'shorts' ? c.short : !c.short && k.fmts.includes(c.fmt))).length : 0);

type Row = { key: Planned; name: string; many: string; last: number; planned: boolean; mid: string; clip: string; tag: string; do: string; tone: 'add' | 'keep' | 'skip'; weight: number };
export function compareRows(A: Analysis, era: Era, planned: Planned[], ans?: Partial<Answers>): Row[] {
  const fits = liveFits(A, { ...ans, planned }), proof = A.stage;
  const songs = bigSongs(A, 5), bare = songs.filter(s => !s.slots[2]).length, L = standing(A, 'lyric'), V = standing(A, 'visualiser'), easy: Planned = V.n >= 3 && V.mid > L.mid ? 'visualiser' : 'lyric', words = planned.includes('lyric') || planned.includes('visualiser');
  return KINDS.map(k => {
    const pool = k.key === 'shorts' ? A.shorts : A.long.filter(c => k.fmts.includes(c.fmt)), s = k.key === 'shorts' ? null : standing(A, k.fmts[0]), on = planned.includes(k.key), good = !!s && (s.is === 'best' || s.is === 'good'), face = by(pool)[0] ?? era.cover;
    let tone: Row['tone'] = 'skip', tag = '', act = '', weight = 0;
    if (k.key === 'omv') { tone = on ? 'keep' : 'add'; tag = on ? 'Yes' : 'Add this'; act = on ? 'One for each single. Premiere the biggest.' : 'At least one, for the biggest single.'; weight = 6; }
    else if (k.key === 'shorts') { tone = on ? 'keep' : 'add'; tag = on ? 'Yes' : 'Add this'; act = on ? 'One a week, each linked to the full video.' : 'One a week, starting before the first single.'; weight = A.shorts.length ? 3 : 5; }
    else if (k.key === 'live') {
      if (on) { tone = 'keep'; tag = s!.is === 'low' ? 'Just one' : 'Yes'; act = s!.is === 'low' ? 'It’s quiet here. Save it for one big moment.' : 'One or two songs, filmed properly. Not every single.'; }
      else if (fits && (good || (bare >= 3 && s!.is !== 'low'))) { tone = 'add'; tag = 'Add one'; act = `${good || proof?.why === 'videos' ? 'People here watch them.' : proof?.why === 'shorts' ? 'Live clips hold up here as Shorts.' : proof?.why === 'fans' ? 'Fans here bring up the shows.' : 'You told us there’s live to work with.'} Film one song, properly.`; weight = good ? 5.5 : 4.5; }
    } else if (on) { tone = 'keep'; tag = good ? 'Yes' : s!.is === 'low' ? 'Keep it small' : 'Worth a try'; act = good ? 'It works here. Out two weeks after the official video.' : s!.is === 'low' ? 'It’s quiet here, so don’t spend much on it.' : 'Try it on one single, then see.'; }
    else if (good) { tone = 'add'; tag = 'Add this'; act = k.key === 'bts' ? 'It works here. Film it on the day of the video.' : 'It works here, and there’s no shoot.'; weight = s!.is === 'best' ? 5 : 4; }
    else if (k.key === easy && !words) { tone = 'add'; tag = 'Add this'; act = 'No shoot. It gives every single a second video.'; weight = 4; }
    // Fans are the second steer. They can bring a kind of video in, but never one that's been tried and gone quiet.
    const fan = k.key === 'omv' || k.key === 'shorts' || k.key === 'live' ? undefined : A.steer[k.fmts[0]], note = steerLine(k.fmts[0], fan);
    if (fan?.why === 'ask' && !on && tone === 'skip' && s!.is !== 'low' && !((k.key === 'lyric' || k.key === 'visualiser') && words)) { tone = 'add'; tag = 'Try one'; act = 'Put it out with one single, then see.'; weight = 3.5; }
    if (note && tone !== 'skip') { act = `${act} ${note}`; if (fan!.why === 'ask') weight += 0.5; }
    if (tone === 'skip') {
      act = k.key === 'live' ? s!.is === 'low' ? fits && s!.best ? `Most are quiet here, but the best got ${short(face.views)}. One big moment, not a habit.` : 'Quiet here so far. One big moment at most.' : 'Nothing on the channel points to it.' : (k.key === 'lyric' || k.key === 'visualiser') && words ? `${planned.includes('lyric') ? 'The lyric video' : 'The visualiser'} already does this job.` : k.key === 'bts' && s && s.n ? 'It works harder as Shorts.' : s && s.n >= 3 ? 'Quiet here, so it can wait.' : 'Not a priority this time.';
      tag = k.key === 'live' && fits && s!.is === 'low' ? 'Just one' : 'Can wait';
      // The calendar tries one of these when live isn't the other take, so this page says so too.
      if (k.key === 'bts' && s && s.n < 2 && other(A, { have: [], ...ans, planned }) === 'bts') { act = `${s.n ? 'Only tried once' : 'New here'}. Try one or two, then see.`; tag = 'Try it'; }
    }
    return { key: k.key, name: k.name, many: k.many, last: madeLast(era, k), planned: on, mid: s ? (s.n >= 2 ? short(s.mid) : '') : pool.length >= 2 ? short(median(pool.map(c => c.views))) : '', clip: face.id, tag, do: act, tone, weight };
  });
}

/** `said` is a kind of video the last page already asks for, so this one's action is the next thing to add. */
export function compareSlide(A: Analysis, era: Era, ans: Answers, said?: string): Slide | null {
  if (!ans.planned || (ans.next !== 'album' && ans.next !== 'single')) return null;
  const rows = compareRows(A, era, ans.planned, ans), adds = rows.filter(r => r.tone === 'add').sort((p, q) => q.weight - p.weight), top = adds[0], act = adds.find(r => r.key !== said), last = eraLabel(era), label = last.length <= 24 ? cap(last) : 'Last time', now = ans.nextName && ans.nextName.length <= 24 ? ans.nextName : 'This time';
  return {
    id: 'compare', scene: 'compare', art: top?.clip ?? rows[0].clip,
    say: { kicker: `${label === 'Last time' ? 'The last campaign' : label} against ${now === 'This time' ? 'this one' : now}`, head: !ans.planned.length ? `Nothing planned yet.\nStart with ${adds.length === 1 ? 'this' : 'these'}.` : top ? `The plan needs\n${top.many}.` : 'That’s the right mix.\nNow space it out.' },
    data: { last: label, now, rows: rows.map(({ weight: _w, many: _m, key: _k, ...r }) => r) },
    ...(act ? { next: next({ key: 'mix', title: `Add ${act.many} to the plan`, do: act.do, effort: 'For the next release', practice: act.key === 'omv' ? 'premiere' : act.key === 'shorts' ? 'shorts' : 'formats', clips: [act.clip], score: 6, start: '', ...(act.key === 'shorts' ? {} : { fmt: act.key as Format }) }) } : {}),
  };
}
export const lastTime = (n: number) => (n ? `${n} last time` : 'None last time');

type Lesson = { title: string; proof: string; w: number };
/** What the last campaign did well and what to do better, each from its own figures or against the one before it. */
export function lessonsSlide(A: Analysis, now: Side, then: Side | null, stages: StageCheck[], ans?: Partial<Answers>): Slide | null {
  const well: Lesson[] = [], better: Lesson[] = [], at = (k: StageCheck['key']) => stages.find(s => s.key === k), era = now.era, name = eraLabel(era), label = name.length <= 24 ? cap(name) : 'The last campaign';
  const last = then && eraLabel(then.era).length <= 24 ? eraLabel(then.era) : 'the one before';
  // Silence, with Shorts counted.
  if (now.gap <= 14) well.push({ title: 'It never went quiet', proof: `The longest silence was ${days(now.gap)}${then && then.gap > now.gap ? `. For ${last} it was ${then.gap}` : ''}.`, w: 6 });
  else if (then && now.gap < then.gap * 0.75) well.push({ title: 'Shorter silences', proof: `The longest was ${days(now.gap)}. For ${last} it was ${then.gap}.`, w: 5 });
  if (now.gap >= 28) better.push({ title: 'Fill the gaps', proof: `${cap(days(now.gap))} went by with nothing at all, Shorts included.`, w: 6 + now.gap / 60 });
  // How far a typical official video went. The older ones have had longer, so only a win says anything.
  if (then && now.vids.length >= 2 && then.vids.length >= 2) { const a = median(now.vids.map(c => c.views)), b = median(then.vids.map(c => c.views)); if (a > b * 1.15) well.push({ title: 'The videos went further', proof: `A typical official video has ${short(a)} views. For ${last}, ${short(b)}, and those have had longer.`, w: 7 }); }
  // One video, or several ways in.
  const total = now.all.reduce((n, c) => n + c.views, 0), top = by(now.all)[0];
  if (top && now.all.length >= 6 && total) { const pc = Math.round(top.views / total * 100); if (pc >= 50) better.push({ title: 'Don’t lean on one video', proof: `${top.label.length <= 32 ? top.label : 'One upload'} took ${pc}% of all the views.`, w: 5 }); else if (pc <= 25) well.push({ title: 'The views were spread out', proof: `The biggest upload took ${pc}% of them. The rest had an audience too.`, w: 4 }); }
  const S: [StageCheck['key'], string, string, number][] = [['build', 'A proper warm-up', 'Warm people up first', 3.5], ['extend', 'Songs got a second video', 'Second videos, sooner', 4.4], ['release', 'Release week was an event', 'Make release week bigger', 4], ['always', 'It kept going afterwards', 'Keep going after release', 5.5]];
  for (const [k, good, fix, w] of S) {
    const s = at(k); if (!s) continue;
    // Two or three weeks isn't a problem worth a line. It only gets one when there's nothing bigger to say.
    const n = Number(s.proof.match(/(\d+) days (?:after|later|for)/)?.[1]), small = (k === 'extend' || k === 'always') && s.verdict !== 'done' && n > 0 && n <= 21;
    const line = { proof: s.proof.split(/(?<=\.) /).slice(0, 1).join(' ') }; if (s.verdict === 'done') well.push({ title: good, ...line, w }); else better.push({ title: fix, proof: k === 'release' && /went up on/.test(s.proof) ? s.proof.split(/(?<=\.) /).slice(-1)[0] : line.proof, w: small ? 0.1 : w + (s.verdict === 'missing' ? 1 : 0) }); }
  const heroes = at('hero'); if (heroes?.verdict === 'done' && now.vids.length >= 2) well.push({ title: `${cap(words(now.vids.length))} official videos`, proof: `${list(now.vids.slice(0, 4).map(c => c.label))}.`, w: 3 });
  if (!era.clips.some(c => !c.short && (c.fmt === 'live' || c.fmt === 'acoustic')) && liveFits(A, ans) && standing(A, 'live').is !== 'low') better.push({ title: 'Film something live', proof: 'Not one full live video in the campaign.', w: 4.6 });
  if (!era.clips.some(c => c.short)) better.push({ title: 'Use Shorts', proof: 'There weren’t any in the campaign.', w: 5.2 });
  const pick = (xs: Lesson[]) => xs.sort((p, q) => q.w - p.w).slice(0, 3).map(({ title, proof }) => ({ title, proof })), a = pick(well), b = pick(better.some(x => x.w > 1) ? better.filter(x => x.w > 1) : better);
  if (!a.length || !b.length) return null;
  return {
    id: 'lessons', scene: 'lessons', art: now.face.id, say: { kicker: `What ${label === 'The last campaign' ? 'the last campaign' : label} teaches the next one`, head: `${a[0].title}.\nNext time: ${b[0].title.charAt(0).toLowerCase()}${b[0].title.slice(1)}.` },
    data: { well: a, better: b, art: [now.face.id, (by(now.all.filter(c => !c.short && c.id !== now.face.id))[0] ?? now.face).id] },
  };
}
