/**
 * What people come for, asked straight. Each job is the same reading of the channel with only the pages that answer it,
 * so nobody has to find their answer in a deck about something else.
 */
import { cap, DAY, FORMAT_NAME, median, plural, short, t, words, type Analysis } from './analyse';
import { next } from './chapters';
import { bigSongs, gapOf, standing } from './direct';
import type { Answers, Clip, Format, Next, Slide } from './types';

export type Job = NonNullable<Answers['job']>;
/** Which pages, in which order. Anything the channel can't support is simply not there. */
export const PAGES: Partial<Record<Job, string[]>> = {
  fix: ['cover', 'today', 'rhythm', 'idea1', 'idea2', 'signs', 'songs', 'tune', 'tools', 'home', 'last', 'noshorts', 'plan', 'moves'],
  good: ['cover', 'today', 'rhythm', 'works', 'faves', 'tools', 'shorts', 'fans', 'rollout', 'moves'],
  fans: ['cover', 'today', 'fans', 'faves', 'world', 'shorts', 'noshorts', 'moves'],
  audit: ['cover', 'today', 'rhythm', 'audit', 'songs', 'tune', 'signs', 'tools', 'home', 'works', 'noshorts', 'moves'],
  plan: ['cover', 'today', 'rhythm', 'versus', 'last', 'lessons', 'compare', 'tools', 'rollout', 'plan', 'home', 'tune', 'check', 'moves'],
};
/** With a record, a single or a tour on the way, or something to build on, the plan comes too, just before the last page. */
export function pagesFor(job: Job, ans: Answers): string[] | undefined {
  const p = PAGES[job]; if (!p) return undefined;
  const out = p.filter(q => q !== 'moves'), add = (q: string) => { if (!out.includes(q)) out.push(q); };
  if (ans.asset) out.splice(out.includes('rollout') ? out.indexOf('rollout') + 1 : out.length, 0, 'asset');
  if (ans.next !== 'none') ['compare', 'plan', 'check'].forEach(add);
  return [...out, 'moves'];
}
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);

/** Songs by how hard people react, not by how many watched. */
export function favesSlide(A: Analysis): Slide | null {
  const floor = median(A.long.filter(c => c.fmt === 'omv').map(c => c.views)) * 0.25;
  const xs = Array.from(A.songs.values()).map(s => ({ name: s.name, key: s.key, c: by(s.versions.filter(v => !v.short && v.fmt !== 'trailer'))[0] })).filter(s => s.c && s.c.views >= Math.max(1000, floor) && s.c.likes > 0 && A.now - t(s.c.at) > 14 * DAY).map(s => ({ ...s, love: s.c.likes / s.c.views * 100 })).sort((p, q) => q.love - p.love).slice(0, 5);
  if (xs.length < 3) return null;
  const [a] = xs, top = bigSongs(A, 1)[0], lone = A.songs.get(a.key)!.versions.filter(v => !v.short && v.fmt !== 'trailer').length === 1;
  return {
    id: 'faves', scene: 'faves', art: a.c.id,
    say: { kicker: 'The fan favourites, by likes for every 100 views', head: top && top.key !== a.key ? `${a.name} is the one they love.\n${top.name} is the one they watch.` : `${a.name} is the favourite.\nIt’s the biggest one too.` },
    data: { rows: xs.map(x => ({ id: x.c.id, song: x.name, love: x.love.toFixed(1), views: short(x.c.views) })) },
    next: next({ key: 'fave', title: lone ? `Give ${a.name} another version` : `Put ${a.name} in front of new people`, do: lone ? `It has one so far. ${standing(A, 'live').is === 'low' ? 'A lyric video' : standing(A, 'lyric').is === 'low' ? 'A live take' : 'A live take or a lyric video'}, then two Shorts from it.` : 'Two Shorts from it, linked to the full video. Then add it to the first playlist on the channel.', effort: lone && standing(A, 'live').is !== 'low' ? 'Needs a small shoot' : 'Nothing new to film', practice: 'more', clips: [a.c.id], score: 5, start: '' }),
  };
}

const COLS: { label: string; fmts: Format[] }[] = [{ label: 'Official video', fmts: ['omv'] }, { label: 'Lyric video', fmts: ['lyric'] }, { label: 'Visualiser', fmts: ['visualiser'] }, { label: 'Live or acoustic', fmts: ['live', 'acoustic'] }, { label: 'Making of, remix', fmts: ['bts', 'remix'] }];
/** Everything they have, song by song, and every hole in it. */
export function auditSlide(A: Analysis, ans?: Answers): { slide: Slide | null; gaps: number; have: number } {
  const songs = bigSongs(A, 8), rows = songs.map(s => { const v = A.songs.get(s.key)!.versions.filter(q => !q.short); return { song: s.name, slots: COLS.map(c => { const m = by(v.filter(q => c.fmts.includes(q.fmt)))[0]; return m ? { id: m.id, views: short(m.views) } : null; }), shorts: s.shorts }; });
  if (songs.length < 3) return { slide: null, gaps: 0, have: 0 };
  // Nobody needs every version of every song. A gap is a song with no words on screen, no other take, or no Shorts.
  const gaps = rows.reduce((n, r) => n + Number(!r.slots[1] && !r.slots[2]) + Number(!r.slots[3] && !r.slots[4]) + Number(!r.shorts), 0), count = COLS.map(c => A.long.filter(q => c.fmts.includes(q.fmt)).length);
  const sorts = [{ name: 'lyric videos', n: rows.filter(r => !r.slots[1] && !r.slots[2]).length }, { name: 'live versions', n: rows.filter(r => !r.slots[3] && !r.slots[4]).length }, { name: 'Shorts', n: rows.filter(r => !r.shorts).length }].sort((p, q) => q.n - p.n);
  // The same place to start as every other page.
  const g = ans && gapOf(A, bigSongs(A, 5), ans), start = g && g.n >= 2 ? g.i === 2 ? 'live versions' : g.i === 3 ? 'Shorts' : g.fmt === 'visualiser' ? 'visualisers' : 'lyric videos' : '';
  return { gaps, have: A.long.length + A.shorts.length, slide: {
    id: 'audit', scene: 'audit', art: songs[0].id,
    say: { kicker: `The audit: the ${words(songs.length)} biggest songs, and every version there is`, head: `${cap(plural(gaps, 'gap'))} to fill.\n${start ? `Start with ${start}.` : `Most of them are ${sorts[0].name}.`}` },
    data: { cols: [...COLS.map((c, i) => ({ label: c.label, n: count[i] })), { label: 'Shorts', n: A.shorts.length }], rows },
  } };
}

/** The first line says what they asked and what the answer is. */
export function jobCover(job: Job, A: Analysis, ans: Answers, faves: Slide | null, audit: { gaps: number }): [string, string] | null {
  if (job === 'good') { const top = A.formats.filter(f => f.n >= 3 && f.fmt !== 'audio').find(f => f.fmt !== 'omv' && standing(A, f.fmt).is === 'best'), f = top ?? A.formats[0]; return f ? [`${cap(FORMAT_NAME[f.fmt][1])} work here.`, 'Do more of them.'] : null; }
  if (job === 'fans') { const a = (faves?.data?.rows as { song: string }[] | undefined)?.[0].song; return a && a.length <= 30 ? [`They love ${a}${/[.!?…]$/.test(a) ? '' : '.'}`, 'Here’s what to do with that.'] : null; }
  if (job === 'audit') return [`${(A.long.length + A.shorts.length).toLocaleString('en-GB')} uploads checked.`, `${cap(plural(audit.gaps, 'gap'))} to fill.`];
  if (job === 'plan') return [ans.nextName ? `${ans.nextName}.` : ans.next === 'none' ? 'The next few months.' : `The next ${ans.next}.`, 'Here’s the plan.'];
  return null;
}
/** With a record coming, what to add to the plan is one of the three, whatever they came for. */
export const jobMoves = (job: Job, n: Record<string, Next | undefined>): (Next | undefined)[] | null => {
  const own = job === 'good' ? [n.works, n.shorts, n.faves, n.front] : job === 'fans' ? [n.faves, n.fans, n.shorts, n.works] : job === 'audit' ? [n.songs, n.signs ?? n.tune, n.pace, n.works?.fmt && n.works.fmt === n.songs?.makes?.[0]?.fmt ? undefined : n.works, n.front] : null;
  return own && n.mix ? [own.find(Boolean), n.mix, ...own.filter(Boolean).slice(1)] : own;
};
