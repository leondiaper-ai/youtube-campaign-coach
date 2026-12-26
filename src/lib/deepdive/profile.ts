/**
 * The channel page as it could look for what's coming next, and the ten biggest videos checked against YouTube's own
 * advice. Everything marked as a change is one we can see from outside. What we can't see, we say to check.
 */
import { cap, day, DAY, short, t, words, type Analysis } from './analyse';
import { next } from './chapters';
import { bigSongs, standing } from './direct';
import type { Answers, ChannelRead, Clip, Era, Slide } from './types';

const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
const GAP = new RegExp('[^\\p{L}\\p{N}]+', 'gu'), flat = (s: string) => s.toLowerCase().normalize('NFKD').replace(GAP, ' ').trim();
const has = (text: string, name: string) => ` ${flat(text)} `.includes(` ${flat(name)} `);

/* ── The ten biggest videos ──────────────────────────────────────── */

/** What the top of a description shows before it's folded away. YouTube doesn't publish a length, so this is generous. */
const topOf = (c: Clip) => c.desc.split('\n').filter(l => l.trim()).slice(0, 3).join('\n').slice(0, 260);
const KIND = /official|video|visuali[sz]er|audio|lyric|live|session|acoustic|remix|trailer|behind the scenes|documentary|\bfilm\b/i;
export const SEEN = 'The top is the first three lines of the description.';
export type Tune = { cols: { name: string; short: string; gone: string; do: string }[]; rows: { id: string; label: string; views: number; ok: (boolean | null)[] }[]; fixes: number };
export function tuneRows(A: Analysis): Tune {
  // A record announced under two spellings is still announced. The wrong spelling has its own page.
  const latest = A.signs.latest, said = (c: Clip) => has(c.desc, latest!.name) || (!!A.coming?.other && has(c.desc, A.coming.other.name)), top = A.signs.checked.length ? A.signs.checked : A.top.slice(0, 10);
  // Older saved reads kept the first 1,200 characters. If the answer could be further down, we don't call it missing.
  const cut = (c: Clip) => c.desc.length === 1200;
  const all: { name: string; short: string; gone: string; do: string; test: (c: Clip) => boolean | null }[] = [
    ...(latest ? [{ name: `Mentions ${latest.name.length <= 26 ? latest.name : 'the new one'}`, short: 'don’t mention what’s new', gone: latest.name.length <= 26 ? `don’t mention ${latest.name}` : 'don’t mention what’s new', do: `Put ${latest.name} in the first line`, test: (c: Clip) => (c.at >= latest.start || said(c) ? true : cut(c) ? null : false) }] : []),
    { name: 'Link at the top', short: 'have no link at the top', gone: 'have no link at the top', do: 'Put a link at the top', test: c => /https?:\/\/|\b\w+\.(?:lnk\.to|ffm\.to|com|co\.uk)\b/i.test(topOf(c)) },
    { name: 'Links to a playlist', short: 'don’t link to a playlist', gone: 'don’t link to a playlist', do: 'Add the playlist link', test: c => (/[?&]list=|\/playlist\b/i.test(c.desc) ? true : /https?:\/\/(?:youtu\.be|bit\.ly|yt\.be|smarturl|\w+\.lnk\.to|found\.ee|ffm\.to)/i.test(c.desc) || cut(c) ? null : false) },
    { name: 'Title says what it is', short: 'have a title that doesn’t say what it is', gone: 'don’t say “Official Video”, or what they are', do: 'Add “Official Video” or “Live”', test: c => KIND.test(c.title) },
  ];
  // A check we can't make on most of them says nothing, so it isn't there.
  const checks = all.filter(k => top.filter(c => k.test(c) === null).length <= top.length / 2);
  const rows = top.map(c => ({ id: c.id, label: c.label, views: c.views, ok: checks.map(k => k.test(c)) }));
  return { cols: checks.map(({ test: _, ...k }) => k), rows, fixes: rows.reduce((n, r) => n + r.ok.filter(k => k === false).length, 0) };
}
export function tuneSlide(A: Analysis, taken: boolean): Slide | null {
  const T = tuneRows(A); if (T.rows.length < 5 || T.fixes < 4) return null;
  const miss = T.cols.map((c, i) => ({ c, n: T.rows.filter(r => r.ok[i] === false).length })), worst = [...miss].sort((p, q) => q.n - p.n).filter(m => m.n), first = T.rows.find(r => r.ok.includes(false))!;
  return {
    id: 'tune', scene: 'tune', art: first.id, say: { kicker: `The ${words(T.rows.length)} biggest videos, against YouTube’s own advice`, head: `${T.fixes} quick fixes.\nNothing to film.` },
    data: { cols: miss.map(m => ({ name: m.c.gone, n: m.n, of: T.rows.length })), rows: T.rows.map(r => ({ id: r.id, label: r.label, views: short(r.views), ok: r.ok })) },
    next: taken ? undefined : next({ key: 'tune', title: `Update the ${words(T.rows.length)} biggest descriptions`, do: `${worst.slice(0, 2).map(m => m.c.do).join('. ')}. Start with ${first.label}.`, effort: 'This week', practice: 'refresh', clips: [first.id], score: 5.6, start: '' }),
  };
}

/* ── The channel page ────────────────────────────────────────────── */

type Release = { name: string; line: string; when: string | null; out: boolean };
const date = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** What the page should be about: the release they told us, the one the channel's trailing, or the newest thing out. */
export function releaseOf(A: Analysis, era: Era, ans: Answers): Release | null {
  if (ans.next !== 'none' && ans.nextName) { const w = ans.nextDate ? `${ans.next === 'tour' ? 'From' : 'Out'} ${date(ans.nextDate)}` : null; return { name: ans.nextName, line: `${ans.nextName}. ${{ album: 'The new album', single: 'The new single', tour: 'The tour' }[ans.next]}${w ? `, ${w.toLowerCase().replace(/ (january|february|march|april|may|june|july|august|september|october|november|december)/, m => ` ${cap(m.trim())}`)}` : ', coming soon'}.`, when: w ?? 'Coming soon', out: false }; }
  if (A.coming) { const on = A.coming.date ? new Date(A.coming.date).toISOString() : null, w = on ? `Out ${date(on)}` : null; return { name: A.coming.name, line: `${A.coming.name}. The new ${A.coming.kind}${w ? `, out ${date(on!)}` : ', coming soon'}.`, when: w ?? 'Coming soon', out: false }; }
  const fresh = A.now - t(era.drop ?? era.start) < 540 * DAY;
  if (era.named && fresh) return { name: era.name, line: `${era.name}. ${era.kind === 'singles' ? '' : `The new ${era.kind}. `}Out now.`, when: 'Out now', out: true };
  const song = fresh ? by(era.clips.filter(c => c.song && ['omv', 'visualiser', 'lyric', 'live'].includes(c.fmt)))[0] : null;
  return song ? { name: song.label, line: `${song.label}. Out now.`, when: 'Out now', out: true } : null;
}
export function homeSlide(read: ChannelRead, A: Analysis, era: Era, ans: Answers, taken: boolean): Slide | null {
  const R = releaseOf(A, era, ans), ch = read.channel; if (!R) return null;
  const mine = era.clips.filter(c => !c.short && c.fmt !== 'trailer'), pool = mine.filter(c => A.now - t(c.at) < 540 * DAY);
  // The newest official video, or the best of what's recent. What YouTube says: lead with recent work.
  const vids = pool.filter(c => c.fmt === 'omv' && c.song), most = by(vids)[0], lead = vids.filter(c => c.views >= most.views * 0.2).sort((p, q) => t(q.at) - t(p.at))[0] ?? by(pool.filter(c => c.song))[0] ?? by(pool)[0] ?? A.top[0]; if (!lead) return null;
  const songs = bigSongs(A, 5).map(s => A.clips.find(c => c.id === s.id)!), one = (cs: Clip[]) => { const seen = new Set<string>(); return cs.filter(c => { const k = c.song ?? c.id; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const kind = (['live', 'lyric', 'acoustic', 'visualiser'] as const).map(f => ({ f, s: standing(A, f), xs: one(by(A.long.filter(c => c.fmt === f))) })).filter(k => k.xs.length >= 4).sort((p, q) => q.s.mid - p.s.mid)[0];
  const lists = read.playlists, listed = (n: string) => (lists === null || lists.length >= 50 ? null : lists.some(p => has(p.title, n))), KINDS = { live: 'Live', lyric: 'Lyric videos', acoustic: 'Acoustic', visualiser: 'Visualisers' };
  const onNew = one(by(pool)).slice(0, 5), about = R.name.length <= 40 ? R.name : 'The new one';
  const shelf = (title: string, xs: Clip[], ok: boolean | null) => ({ title, ids: xs.slice(0, 5).map(c => c.id), tag: ok ? null : ok === false ? 'New shelf' : 'Proposed' });
  const shelves = [
    ...(onNew.length >= 2 ? [shelf(R.out ? about : has(era.name, R.name) || A.coming ? about : era.named ? era.name : about, onNew, listed(R.out || !era.named ? R.name : era.name))] : []),
    shelf('Start here', songs, listed('start here') || listed('best of') || listed('essentials') || null),
    ...(kind ? [shelf(KINDS[kind.f], kind.xs, listed(kind.f))] : []),
  ].slice(0, 3);
  const bio = ch.about.split('\n').map(l => l.trim()).find(Boolean) ?? '', bioOk = !!bio && has(bio, R.name), known = read.channel.featured !== undefined, now = known && ch.featured ? A.clips.find(c => c.id === ch.featured) : undefined;
  const changes = [
    { what: 'Banner', now: null as string | null, to: `${R.name}${R.when ? `. ${R.when}` : ''}`, state: ch.banner ? 'check' : 'todo' },
    { what: 'First line of the bio', now: bio ? `“${bio.length > 64 ? `${bio.slice(0, 62).trim()}…` : bio}”` : 'Empty', to: R.line, state: bioOk ? 'done' : 'todo' },
    { what: 'Top video', now: now ? now.label : known && ch.trailer ? 'An older pick' : null, to: lead.label, state: now?.id === lead.id ? 'done' : now ? 'todo' : 'check' },
    { what: 'First shelf', now: lists ? `${lists.length >= 50 ? '50 or more' : lists.length} ${lists.length === 1 ? 'playlist' : 'playlists'}${ch.shelves ? `, ${ch.shelves} ${ch.shelves === 1 ? 'shelf' : 'shelves'}` : ''}` : null, to: shelves[0].title, state: shelves[0].tag === null ? 'done' : listed(shelves[0].title) === false ? 'todo' : 'check' },
  ];
  const n = changes.filter(c => c.state !== 'done').length;
  return {
    id: 'home', scene: 'home', art: lead.id,
    say: { kicker: 'The channel page, updated. A mock-up', head: n ? `${cap(words(n))} ${n === 1 ? 'thing' : 'things'} to set\non the front page.` : `The front page is right.\nKeep it that way.` },
    data: { release: R.name, when: R.when, line: R.line, bioOk, subs: ch.subs ? short(ch.subs) : null, lead: { id: lead.id, label: lead.label, when: day(lead.at, true), views: short(lead.views), ok: now?.id === lead.id }, shelves, changes, banner: lead.id },
    next: taken ? undefined : next({ key: 'front', title: 'Update the front page', do: `Banner, bio, top video, first shelf. All about ${R.name}.`, effort: 'This week', practice: 'spotlight', clips: [lead.id], score: 3.4, start: '' }),
  };
}
