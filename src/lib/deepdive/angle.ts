/**
 * The one idea. Every good deep dive has an angle only that artist could have: a world, a live band, big songs standing
 * alone, a channel that's busy with nowhere to land. These are the angles from the decks made by hand, each written as a
 * test on the channel. The strongest one names the deck, opens it, and decides what gets said next.
 */
import { a, cap, DAY, days, daysBetween, dateKey, FORMAT_NAME, list, median, short, t, words, type Analysis } from './analyse';
import type { Extras } from './story';
import type { Clip, Era, Slide } from './types';
import type { World } from './world';

export type Angle = { key: string; score: number; title: [string, string]; slide: Slide; lift: string[]; close?: string };
const mins = (c: Clip) => Math.max(1, Math.round(c.dur / 60));
const caps = (s: string) => (s.length > 6 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase()) : s);

/** Official videos, and how long each waited for the next full-length video of any kind. */
export function followUps(A: Analysis, era: Era) {
  const heroes = era.clips.filter(c => c.fmt === 'omv').sort((p, q) => t(p.at) - t(q.at));
  return heroes.filter(h => A.now - t(h.at) > 14 * DAY).map(h => {
    const next = A.long.find(c => c.id !== h.id && t(c.at) > t(h.at) + DAY / 2 && c.fmt !== 'trailer');
    return { clip: h, gap: next ? daysBetween(h.at, next.at) : null, wait: next ? daysBetween(h.at, next.at) : daysBetween(h.at, A.now) };
  });
}

export function findAngles(A: Analysis, era: Era, E: Extras, W: World): Angle[] {
  const out: Angle[] = [];

  /* A world of their own. */
  // A venue they played, or a film they wrote a song for, belongs to somebody else.
  const away = (q: World['things'][number]) => {
    const name = q.name.replace(/[^\w\s]/g, '.'), gig = new RegExp(`\\b(?:live|at|from|in|@)\\s+(?:the\\s+|london.s\\s+)?${name}`, 'i');
    return q.clips.filter(c => gig.test(c.title) || /soundtrack|motion picture/i.test(c.desc.slice(0, 500)) || new RegExp(`\\bfor ${name}`, 'i').test(c.title)).length * 2 >= q.clips.length;
  };
  const named = W.things.filter(q => q.kind !== 'word' && !(q.kind === 'phrase' && away(q))).slice(0, 3), all = [...named, ...W.people].slice(0, 4);
  if (named.length >= 1 && all.length >= 2) {
    const nm = named.map(q => caps(q.name));
    out.push({
      key: 'world', score: 3.9 + named.length * 1.1 + (W.series ? 1.4 : 0) + (W.lines.length >= 4 ? 0.8 : 0),
      title: [`${nm.slice(0, 2).join('. ')}.`, 'It’s already a world.'], lift: ['series', 'fullsongs', 'live'], close: `Keep ${nm[0]} going.`,
      slide: {
        id: 'world', scene: 'world', art: all[0].clips[0].id,
        say: { kicker: 'Worth more than one visit', head: `${nm.slice(0, 2).join('. ')}.\nGive each one a way in.`, body: 'New fans should be able to walk in from any one of them and find the rest.' },
        data: { things: all.map(q => { const yrs = Array.from(new Set(q.clips.map(c => dateKey(c.at).slice(0, 4)))).sort(); return { name: caps(q.name), note: q.kind === 'person' ? cap(q.note) : `In ${words(q.clips.length)} titles${yrs.length > 1 ? `, ${yrs[0]} to ${yrs[yrs.length - 1]}` : `, all ${yrs[0]}`}`, clip: (q.clips.find(c => !c.short) ?? q.clips[0]).id }; }) },
      },
    });
  }

  /* Live is what they do best here. */
  const lives = A.long.filter(c => c.fmt === 'live' && c.dur > 60), L = A.formats.find(f => f.fmt === 'live');
  const rest = A.formats.filter(f => !['omv', 'live'].includes(f.fmt)).sort((p, q) => q.mid - p.mid);
  if (L && lives.length >= 4) {
    const over = rest[0] ? L.mid / rest[0].mid : 1.6;
    const cut = lives.filter(c => c.dur < 480).sort((p, q) => q.views - p.views)[0], set = lives.filter(c => c.dur >= 900).sort((p, q) => q.views - p.views)[0];
    const pair = cut && set && cut.views > set.views * 1.5 ? { cut, set } : null;
    if (over > 1.15) out.push({
      key: 'live', score: 4.2 + Math.min(2, over - 1) + Math.min(1.4, lives.length / 10) + (pair ? 0.8 : 0),
      title: pair ? ['The live videos are the superpower.', 'Give them one song at a time.'] : ['Live is the superpower.', 'Use it on every song.'], lift: ['live', 'fullsongs', 'unsung'],
      slide: {
        id: 'power', scene: 'power', art: L.best.id,
        say: { kicker: 'What this channel does best', head: 'Live.', body: pair ? `One song: ${short(pair.cut.views)}. The whole show: ${short(pair.set.views)}.` : `A typical live video has ${short(L.mid)} views${rest[0] ? `, against ${short(rest[0].mid)} for ${FORMAT_NAME[rest[0].fmt][1]}` : ''}.`, punch: pair ? 'Two different jobs. Full shows for the fans, single songs for everyone else.' : 'It’s already filmed for some songs. It isn’t for most.' },
        data: { clips: pair ? [{ id: pair.cut.id, label: pair.cut.label, note: `One song, ${mins(pair.cut)} minutes, ${dateKey(pair.cut.at).slice(0, 4)}`, views: short(pair.cut.views) }, { id: pair.set.id, label: pair.set.label, note: `Full show, ${mins(pair.set)} minutes, ${dateKey(pair.set.at).slice(0, 4)}`, views: short(pair.set.views) }]
          : [...lives].sort((p, q) => q.views - p.views).slice(0, 3).map(c => ({ id: c.id, label: c.label, note: `Live, ${dateKey(c.at).slice(0, 4)}`, views: short(c.views) })) },
      },
    });
  }

  /* The song people picked for themselves. */
  const u = E.unsung, beaten = u ? E.heroes.filter(h => h.views * 1.5 < u.clip.views && t(h.at) <= t(u.clip.at) + 45 * DAY) : [];
  if (u && beaten.length && u.clip.views >= 50_000) {
    const ratio = u.clip.views / beaten[beaten.length - 1].views;
    out.push({
      key: 'unsung', score: 4.6 + Math.min(2.2, Math.log2(ratio) * 0.8) + (beaten.length >= 2 ? 0.8 : 0),
      title: [`${short(u.clip.views)} views.`, 'No official video.'], lift: ['unsung', 'second', 'live'],
      slide: {
        id: 'picked', scene: 'number', art: u.clip.id,
        say: { kicker: `${cap(era.name)} · the song people picked`, head: `${u.song.name}: ${short(u.clip.views)}.\nNo official video.`, punch: `More than ${list(beaten.slice(-2).map(h => h.label))}, which had one.` },
        data: { big: short(u.clip.views), rows: [u.clip, ...beaten.slice(0, 4)].map(c => ({ id: c.id, label: c.label, value: short(c.views), share: c.views / u.clip.views })) },
      },
    });
  }

  /* Big songs with nothing around them. */
  const songs = Array.from(A.songs.values()).map(s => ({ s, long: s.versions.filter(v => !v.short && v.fmt !== 'trailer'), top: [...s.versions].sort((p, q) => q.views - p.views)[0] })).filter(q => q.top && A.now - t(q.top.at) > 60 * DAY);
  const floor = Math.max(250_000, median(songs.map(q => q.top.views)) * 1.5), big = songs.filter(q => q.top.views >= floor).sort((p, q) => q.top.views - p.top.views).slice(0, 15);
  const alone = big.filter(q => q.long.length === 1 && q.s.shorts.length === 0);
  if (big.length >= 5 && alone.length >= 3 && alone.length / big.length >= 0.34) {
    const sum = alone.reduce((n, q) => n + q.top.views, 0), share = alone.length / big.length;
    out.push({
      key: 'alone', score: 2.6 + share * 3.6 + (sum > 1e8 ? 1.2 : sum > 1e7 ? 0.5 : 0),
      title: ['The big songs are standing alone.', 'Build something around them.'], lift: ['second', 'unsung', 'live'],
      slide: {
        id: 'alone', scene: 'number', art: alone[0].top.id,
        say: { kicker: 'The opportunity, in one number', head: `${short(sum)} views\non songs with only one video.`, punch: `${cap(words(alone.length))} of the ${words(big.length)} biggest songs have nothing else on the channel: no live take, no lyric video, no Short.` },
        data: { big: short(sum), rows: alone.slice(0, 5).map(q => ({ id: q.top.id, label: q.top.label, value: short(q.top.views), share: q.top.views / alone[0].top.views })) },
      },
    });
  }

  /* Great videos, then a wait. */
  const f = followUps(A, era), quick = f.filter(q => q.gap !== null && q.gap <= 14).length;
  if ((f.length >= 3 && quick / f.length <= 0.5) || (f.length === 2 && !quick)) {
    const most = Math.max(...f.map(q => q.wait));
    out.push({
      key: 'gaps', score: 4.4 + (1 - quick / f.length) * 1.6 + Math.min(1.2, most / 100),
      title: ['Strong videos.', 'Quiet in between.'], lift: ['second', 'fill', 'live'],
      slide: {
        id: 'gaps', scene: 'number', art: f.sort((p, q) => q.wait - p.wait)[0].clip.id,
        say: { kicker: `${cap(era.name)} · the two weeks after each big video`, head: `${quick} of ${f.length} had something new behind them\nwhile people were still looking.`, punch: 'That’s the window to fill. The days are how long each one waited for the next full-length video.' },
        data: { big: `${quick}/${f.length}`, rows: [...f].sort((p, q) => t(p.clip.at) - t(q.clip.at)).slice(0, 5).map(q => ({ id: q.clip.id, label: q.clip.label, value: q.gap === null ? `${days(q.wait)}, still waiting` : days(q.gap), share: q.wait / most, good: q.gap !== null && q.gap <= 14 })) },
      },
    });
  }

  /* Busy, with nowhere to land. */
  const yr = A.clips.filter(c => A.now - t(c.at) < 365 * DAY), sh = yr.filter(c => c.short), lg = yr.filter(c => !c.short);
  if (sh.length >= 40 && sh.length / yr.length >= 0.8) {
    const pc = Math.round(sh.length / yr.length * 100), v = (cs: Clip[]) => cs.reduce((n, c) => n + c.views, 0);
    const lv = Math.round(v(lg) / Math.max(1, v(yr)) * 100);
    out.push({
      key: 'busy', score: 3.6 + (pc - 80) / 10 + (lv >= 60 ? 1.6 : 0) + Math.min(1, sh.length / 200),
      title: [`${sh.length} Shorts in a year.`, 'Give them somewhere to land.'], lift: ['fullsongs', 'series', 'live', 'standout'],
      slide: {
        id: 'busy', scene: 'number', art: [...lg].sort((p, q) => q.views - p.views)[0]?.id ?? sh[0].id,
        say: { kicker: 'The last twelve months', head: lv >= 50 ? `${pc}% of uploads are Shorts.\n${lv}% of views aren’t.` : `${sh.length} Shorts.\n${cap(words(lg.length))} full-length ${lg.length === 1 ? 'video' : 'videos'}.`, punch: 'Keep the Shorts. Give each one something longer to lead to.' },
        data: { big: `${pc}%`, rows: [...lg].sort((p, q) => q.views - p.views).slice(0, 4).map((c, _, l) => ({ id: c.id, label: c.label, value: short(c.views), share: c.views / l[0].views })) },
      },
    });
  }

  /* The catalogue does the work. */
  if (E.alive && E.alive.n >= 15) {
    const since = t(era.start), older = A.long.filter(c => t(c.at) < since).reduce((n, c) => n + c.views, 0), every = A.long.reduce((n, c) => n + c.views, 0), pc = Math.round(older / every * 100);
    const yrs = Math.floor((A.now - t(E.alive.clip.at)) / (365.25 * DAY)), top = A.top.filter(c => t(c.at) < since).slice(0, 4);
    if (pc >= 80 && top.length >= 3) out.push({
      key: 'catalogue', score: 3.8 + (yrs >= 10 ? 0.8 : 0) + (E.alive.n >= 100 ? 0.8 : 0) + (pc >= 95 ? 0.4 : 0),
      title: [`${cap(words(yrs))} years on, they still come for ${E.alive.clip.label}.`, `Show them ${era.named ? era.name : 'what’s new'}.`], lift: ['signs', 'birthday'],
      slide: {
        id: 'catalogue', scene: 'number', art: E.alive.clip.id,
        say: { kicker: 'Where the views are', head: `${pc}% of views\nare on videos from before ${era.named ? era.name : 'this campaign'}.`, punch: `They’ve had longer to add up. They’re also still busy: ${E.alive.clip.label} had ${E.alive.n >= 100 ? 'more than 100' : words(E.alive.n)} new comments last month.` },
        data: { big: `${pc}%`, rows: top.map(c => ({ id: c.id, label: c.label, value: short(c.views), share: c.views / top[0].views })) },
      },
    });
  }
  return out.sort((p, q) => q.score - p.score);
}

/** One line in their own words, over the video it came from. */
export function voiceSlide(W: World, n: number): Slide | null {
  const l = W.lines[n];
  return l ? { id: `voice${n + 1}`, scene: 'voice', art: l.clip.id, say: { kicker: `Their words · ${new Date(l.clip.at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Europe/London' })}`, head: l.text } } : null;
}
export const inWords = { a, list };
