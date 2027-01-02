/**
 * What people come for, asked straight. Each job is the same reading of the channel with only the pages that answer it,
 * so nobody has to find their answer in a deck about something else.
 */
import { cap, DAY, FORMAT_NAME, liveFits, median, plural, short, t, words, type Analysis } from './analyse';
import { next } from './chapters';
import { bigSongs, gapOf, standing } from './direct';
import type { Answers, Clip, Format, Next, Slide } from './types';

export type Job = NonNullable<Answers['job']>;
/** Which pages, in which order. Anything the channel can't support is simply not there. */
export const PAGES: Partial<Record<Job, string[]>> = {
  fix: ['cover', 'today', 'rhythm', 'effort', 'idea1', 'idea2', 'signs', 'songs', 'tune', 'tools', 'home', 'last', 'noshorts', 'plan', 'moves'],
  good: ['cover', 'today', 'rhythm', 'effort', 'works', 'faves', 'tools', 'shorts', 'fans', 'rollout', 'moves'],
  fans: ['cover', 'today', 'fans', 'faves', 'world', 'shorts', 'noshorts', 'moves'],
  audit: ['cover', 'today', 'rhythm', 'effort', 'audit', 'songs', 'tune', 'signs', 'tools', 'home', 'works', 'noshorts', 'moves'],
  plan: ['cover', 'today', 'rhythm', 'versus', 'last', 'lessons', 'compare', 'tools', 'tune', 'home', 'rollout', 'plan', 'check', 'moves'],
};
/** With a record, a single or a tour on the way, or something to build on, the plan comes too, just before the last page. */
export function pagesFor(job: Job, ans: Answers): string[] | undefined {
  const p = PAGES[job]; if (!p) return undefined;
  // What they've got, then what they've planned, then the calendar, then what to do.
  const tail = [...(ans.asset ? ['asset'] : []), ...(ans.next !== 'none' && !p.includes('compare') ? ['compare'] : []), ...(ans.next !== 'none' || p.includes('plan') ? ['plan'] : []), ...(ans.next !== 'none' ? ['check'] : [])];
  return [...p.filter(q => q !== 'moves' && !tail.includes(q)), ...tail, 'moves'];
}

/** Ten pages is about as many as anyone reads in one go. The full deep dive gets a couple more. */
export const CAP = 10, FULL = 12;
/** A big idea has already said it, so the page that says it again can wait. */
const SAID: Record<string, string> = { old: 'tune', nolive: 'songs', quiet: 'last', noshorts: 'noshorts' };
/** What goes first when it's still too long. Never the cover, the ideas, the plan, the last page, or an answer to something we asked them. */
const SPARE: Partial<Record<Job, string[]>> = {
  fix: ['tools', 'last', 'tune', 'songs', 'noshorts', 'home'], good: ['tools', 'rollout', 'shorts'], fans: ['noshorts', 'shorts'], audit: ['songs', 'tools', 'noshorts', 'works', 'home'],
  plan: ['tools', 'tune', 'rollout', 'lessons', 'home'], all: ['tools', 'tune', 'songs', 'shorts', 'rollout', 'lessons', 'works', 'last'], after: ['tools', 'works', 'pairs', 'songs', 'moved', 'last'],
};
/** What each one is called on the button that brings it back. */
const NAME: Record<string, string> = { check: 'YouTube’s release checklist', tune: 'The ten biggest videos, checked', songs: 'What the biggest songs are missing', rhythm: 'How often something goes up', tools: 'YouTube’s own tools', last: 'How the last campaign went', compare: 'Your plan against last time', home: 'The channel page, updated', effort: 'Where the views come from', rollout: 'How to roll out a single', shorts: 'The Shorts', noshorts: 'Songs with no Shorts', works: 'What works here', faves: 'Fan favourites', audit: 'Every version of the biggest songs', lessons: 'What to do again', pairs: 'Single against single', moved: 'What’s changed since' };
/** Which card at the end opens each one. The same questions as the first page, answered from pages already made. */
export type Beyond = 'good' | 'fans' | 'audit';
const IN: Record<string, Beyond> = { works: 'good', rollout: 'good', last: 'good', lessons: 'good', effort: 'good', rhythm: 'good', pairs: 'good', moved: 'good', faves: 'fans', shorts: 'fans', noshorts: 'fans', fans: 'fans' };
/** Short enough to finish, with the rest there for anyone who wants it. Someone with a release coming has asked for a plan too, so that's one more. */
export function tighten(order: Slide[], job: Job, coming = false): { slides: Slide[]; more: { name: string; in: Beyond; slide: Slide }[] } {
  // The full one answers the fans and audit questions too, behind their cards, so nobody makes a second deck for one page.
  const cut = new Set<string>([...(order.some(s => s.id === 'check') ? ['check'] : []), ...(job === 'all' ? ['faves', 'audit'] : [])]), left = () => order.filter(s => !cut.has(s.id)).length, cap = (job === 'all' ? FULL : CAP) + Number(coming);
  if (left() > 8 && job !== 'after') for (const s of order) { const twin = s.scene === 'idea' ? SAID[String(s.data?.key)] : undefined; if (twin && order.some(q => q.id === twin)) cut.add(twin); }
  // The audit has the same songs in it, and where the views come from says what works with better numbers.
  if (job === 'audit') for (const [a, b] of [['audit', 'songs'], ['effort', 'works']]) if (left() > 8 && order.some(s => s.id === a) && order.some(s => s.id === b)) cut.add(b);
  for (const id of SPARE[job] ?? []) if (left() > cap && order.some(s => s.id === id)) cut.add(id);
  // The grid has the same songs in it, and more of them. The five biggest on their own only stay when they're the proof of a big idea.
  const twice = cut.has('audit') && order.some(s => s.id === 'audit') && !order.some(s => s.scene === 'idea' && s.data?.key === 'nolive');
  return { slides: order.filter(s => !cut.has(s.id)), more: order.filter(s => cut.has(s.id) && !(s.id === 'songs' && twice)).map(slide => ({ name: NAME[slide.id] ?? slide.say.kicker, in: IN[slide.id] ?? 'audit', slide })) };
}
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);

/** Songs by how hard people react, not by how many watched. */
export function favesSlide(A: Analysis, ans?: Answers): Slide | null {
  const live = liveFits(A, ans) && standing(A, 'live').is !== 'low';
  const floor = median(A.long.filter(c => c.fmt === 'omv').map(c => c.views)) * 0.25;
  const xs = Array.from(A.songs.values()).map(s => ({ name: s.name, key: s.key, c: by(s.versions.filter(v => !v.short && v.fmt !== 'trailer'))[0] })).filter(s => s.c && s.c.views >= Math.max(1000, floor) && s.c.likes > 0 && A.now - t(s.c.at) > 14 * DAY).map(s => ({ ...s, love: s.c.likes / s.c.views * 100 })).sort((p, q) => q.love - p.love).slice(0, 5);
  if (xs.length < 3) return null;
  const [a] = xs, top = bigSongs(A, 1)[0], lone = A.songs.get(a.key)!.versions.filter(v => !v.short && v.fmt !== 'trailer').length === 1;
  return {
    id: 'faves', scene: 'faves', art: a.c.id,
    say: { kicker: 'The fan favourites, by likes for every 100 views', head: top && top.key !== a.key ? `${a.name} is the one they love.\n${top.name} is the one they watch.` : `${a.name} is the favourite.\nIt’s the biggest one too.` },
    data: { rows: xs.map(x => ({ id: x.c.id, song: x.name, love: x.love.toFixed(1), views: short(x.c.views) })) },
    next: next({ key: 'fave', title: lone ? `Give ${a.name} another version` : `Put ${a.name} in front of new people`, do: lone ? `It has one so far. ${!live ? 'A lyric video' : standing(A, 'lyric').is === 'low' ? 'A live take' : 'A live take or a lyric video'}, then two Shorts from it.` : 'Two Shorts from it, linked to the full video. Then add it to the first playlist on the channel.', effort: lone && live ? 'Needs a small shoot' : 'Nothing new to film', practice: 'more', clips: [a.c.id], score: 5, start: '' }),
  };
}

const COLS: { label: string; fmts: Format[] }[] = [{ label: 'Official video', fmts: ['omv'] }, { label: 'Lyric video', fmts: ['lyric'] }, { label: 'Visualiser', fmts: ['visualiser'] }, { label: 'Live or acoustic', fmts: ['live', 'acoustic'] }, { label: 'Making of, remix', fmts: ['bts', 'remix'] }];
/** Nobody's waiting for a DJ's lyric video. */
const DJ: typeof COLS = [COLS[0], COLS[2], { label: 'From a set', fmts: ['live'] }, { label: 'Remix, making of', fmts: ['remix', 'bts'] }];
/** Everything they have, song by song, and every hole in it. */
export function auditSlide(A: Analysis, ans?: Answers): { slide: Slide | null; gaps: number; have: number } {
  const cols = A.dj ? DJ : COLS, songs = bigSongs(A, 8), rows = songs.map(s => { const v = A.songs.get(s.key)!.versions.filter(q => !q.short); return { song: s.name, slots: cols.map(c => { const m = by(v.filter(q => c.fmts.includes(q.fmt)))[0]; return m ? { id: m.id, views: short(m.views) } : null; }), shorts: s.shorts }; });
  if (songs.length < 3) return { slide: null, gaps: 0, have: 0 };
  // Nobody needs every version of every song. A gap is a song with no words on screen, no other take, or no Shorts.
  const wordless = (r: typeof rows[number]) => (A.dj ? !r.slots[1] : !r.slots[1] && !r.slots[2]), live = liveFits(A, ans), lone = (r: typeof rows[number]) => (A.dj ? !r.slots[2] && !r.slots[3] : !r.slots[3] && !r.slots[4]);
  const gaps = rows.reduce((n, r) => n + Number(!A.dj && wordless(r)) + Number(lone(r)) + Number(!r.shorts), 0), count = cols.map(c => A.long.filter(q => c.fmts.includes(q.fmt)).length);
  const sorts = [{ name: A.dj ? 'visualisers' : 'lyric videos', n: A.dj ? 0 : rows.filter(wordless).length }, { name: live ? 'live versions' : 'other versions', n: rows.filter(lone).length }, { name: 'Shorts', n: rows.filter(r => !r.shorts).length }].sort((p, q) => q.n - p.n);
  // With nothing pointing to live, an empty column for it reads as a job to do.
  const show = cols.map((c, i) => i).filter(i => live || count[i] || cols[i].fmts[0] !== 'live');
  // The same place to start as every other page.
  const g = ans && gapOf(A, bigSongs(A, 5), ans), start = g && g.n >= 2 ? g.i === 2 ? (A.dj ? 'clips from the sets' : 'live versions') : g.i === 3 ? 'Shorts' : g.fmt === 'visualiser' ? 'visualisers' : 'lyric videos' : '';
  return { gaps, have: A.long.length + A.shorts.length, slide: {
    id: 'audit', scene: 'audit', art: songs[0].id,
    say: { kicker: `The audit: the ${words(songs.length)} biggest songs, and every version there is`, head: `${cap(plural(gaps, 'gap'))} to fill.\n${start ? `Start with ${start}.` : `Most of them are ${sorts[0].name}.`}` },
    data: { cols: [...show.map(i => ({ label: cols[i].label, n: count[i] })), { label: 'Shorts', n: A.shorts.length }], rows: rows.map(r => ({ ...r, slots: show.map(i => r.slots[i]) })) },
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
  const own = job === 'good' ? [n.works, n.effort ?? n.shorts, n.faves, n.front] : job === 'fans' ? [n.faves, n.fans, n.shorts, n.works] : job === 'audit' ? [n.songs, n.effort, n.signs ?? n.tune, n.pace, n.works?.fmt && n.works.fmt === n.songs?.makes?.[0]?.fmt ? undefined : n.works, n.front] : null;
  return own && n.mix ? [own.find(Boolean), n.mix, ...own.filter(Boolean).slice(1)] : own;
};
