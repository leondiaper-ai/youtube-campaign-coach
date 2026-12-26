/**
 * YouTube's own tools, but only the ones this channel has given us a reason to raise. Each comes with the evidence:
 * what they've used, what those videos have done next to the rest, or the exact thing that's missing.
 * A Premiere usually goes to the biggest song, so a gap in views is a reason to keep the habit and not proof it worked.
 */
import { cap, DAY, daysBetween, median, plural, short, t, words, type Analysis } from './analyse';
import { fanThemes } from './chapters';
import { standing } from './direct';
import { guideLink, type PracticeKey } from './practice';
import type { Answers, ChannelRead, Clip, Era, Slide } from './types';

type Tool = { tool: string; big: string; says: string; do: string; tag: 'Keep doing it' | 'Bring it back' | 'Try it' | 'Quick win' | 'Save it for the big one'; clip: string; practice: PracticeKey; score: number; head: string };
const by = (cs: Clip[]) => [...cs].sort((p, q) => q.views - p.views);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The title without the artist's name in front or the brackets behind. */
const tidy = (c: Clip, artist: string) => { const x = c.title.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').replace(new RegExp(`^${artist.replace(/[^\w\s]/g, '\\$&')}\\b[\\s:,&+–—|/-]*`, 'i'), '').replace(/\s+/g, ' ').replace(/[\s.…-]+$/, '').trim(); return cap(x || c.label); };
const monthYear = (d: string) => new Date(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const times = (k: number) => (k >= 1.9 && k < 2.15 ? 'twice' : `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')} times`);

export function toolsFound(read: ChannelRead, A: Analysis, era: Era, ans: Answers): Tool[] {
  const out: Tool[] = [], five = A.long.filter(c => A.now - t(c.at) < 5 * 365 * DAY), vids = five.filter(c => c.fmt === 'omv'), P = vids.filter(c => c.premiere), rest = vids.filter(c => !c.premiere);
  const lately = era.clips.filter(c => c.fmt === 'omv'), late = lately.filter(c => c.premiere);

  /* Premieres */
  if (P.length >= 3 && rest.length >= 3) {
    const a = median(P.map(c => c.views)), b = Math.max(1, median(rest.map(c => c.views))), k = a / b, missed = lately.length - late.length;
    if (k >= 1.3) out.push({ tool: 'Premieres', big: `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}×`, says: `Videos that premiered sit at ${short(a)}. The others, ${short(b)}. The big songs tend to get the Premiere, so it’s a habit to keep, not a guarantee.`, do: missed > late.length ? `${late.length ? `Only ${words(late.length)} of the last ${words(lately.length)} official videos premiered` : lately.length === 1 ? 'The last official video didn’t premiere' : `None of the last ${words(lately.length)} official videos premiered`}. Bring it back for the next one, with the artist in the chat.` : 'Premiere the next one too, with the artist in the chat.', tag: missed > late.length ? 'Bring it back' : 'Keep doing it', clip: by(P)[0].id, practice: 'premiere', score: 6 + Math.min(2, k / 3), head: `Videos that premiered here have\n${times(k)} the views of the rest.` });
    else out.push({ tool: 'Premieres', big: `${P.length}/${vids.length}`, says: `Premiered videos sit at ${short(a)}, the others at ${short(b)}. Not much in it.`, do: 'Keep it for the song that matters most, and make a night of it.', tag: 'Save it for the big one', clip: by(P)[0].id, practice: 'premiere', score: 2.5, head: 'Premieres haven’t made\nmuch difference here.' });
  } else if (vids.length >= 3 && !P.length) out.push({ tool: 'Premieres', big: `0/${vids.length}`, says: `None of the ${words(vids.length)} official videos in the last five years was a Premiere.`, do: 'Try one on the next big single. Set it a few days ahead and put a Short out that links to it.', tag: 'Try it', clip: by(vids)[0].id, practice: 'premiere', score: 5.2, head: 'Nothing here has\nbeen a Premiere.' });
  else if (vids.length >= 4 && P.length === vids.length) out.push({ tool: 'Premieres', big: `${P.length}/${P.length}`, says: `Every official video in the last five years was a Premiere.`, do: 'Keep it. Add a Short that links straight to each one the day before.', tag: 'Keep doing it', clip: by(P)[0].id, practice: 'premiere', score: 3, head: 'Every video premieres.\nKeep that.' });

  /* Trailers, for a record */
  // Plenty of trailers go up as Shorts, so the title is what we go by and not the format.
  const trailers = by(A.clips.filter(c => c.fmt === 'trailer' || /\b(trailer|teaser)\b/i.test(c.title))), recent = trailers.filter(c => A.now - t(c.at) < 6 * 365 * DAY), mine = era.drop ? trailers.find(c => t(c.at) > t(era.drop!) - 180 * DAY && t(c.at) <= t(era.drop!)) : undefined, name = era.named ? era.name : 'the last record';
  if (mine) out.push({ tool: 'A trailer', big: short(mine.views), says: `${cap(name)} had a trailer, ${daysBetween(mine.at, era.drop!)} days before it came out.`, do: 'Do it again. Two weeks out, 30 to 60 seconds, first thing new visitors see.', tag: 'Keep doing it', clip: mine.id, practice: 'tease', score: 3.4, head: 'The trailer did its job.\nDo it again.' });
  else if (recent[0] && recent[0].views >= 20_000 && era.kind !== 'singles') out.push({ tool: 'A trailer', big: short(recent[0].views), says: `That’s the views on their ${recent[0].at.slice(0, 4)} trailer. ${cap(name)} doesn’t seem to have had one.`, do: 'Make one for the next record. 30 to 60 seconds, two weeks out, first thing new visitors see.', tag: 'Bring it back', clip: recent[0].id, practice: 'tease', score: 4.8, head: `People watched the ${recent[0].at.slice(0, 4)} trailer.\nMake one for the next record.` });
  else if (!trailers.length && ans.next === 'album' && A.eras.filter(e => e.kind !== 'singles').length >= 2) out.push({ tool: 'A trailer', big: '0', says: `${cap(plural(A.eras.filter(e => e.kind !== 'singles').length, 'record'))} on this channel, and no video called a trailer or a teaser.`, do: '30 to 60 seconds, two weeks out. Cut it from the videos you already have.', tag: 'Try it', clip: era.cover.id, practice: 'tease', score: 4.4, head: 'There’s no album trailer\non this channel.' });

  /* Going live: streams, and long films premiered */
  // YouTube marks a stream and a long film that premiered the same way, so the words cover both.
  const known = read.uploads.some(u => u.stream !== undefined), // A tour vlog that premiered isn't a show.
    streams = by(A.long.filter(c => c.stream && !['bts', 'documentary', 'interview'].includes(c.fmt) && (!A.dj || c.fmt === 'live'))), themes = fanThemes(read), wants = themes.slice(0, 2).some(h => h.key === 'live'), L = standing(A, 'live');
  if (streams.length >= 3) {
    const m = Math.max(1, median(streams.map(c => c.views))), s = streams[0], lastOne = streams.map(c => c.at).sort().pop()!, gone = daysBetween(lastOne, A.now) > 540, far = s.views >= m * 5, title = tidy(s, read.channel.name);
    const name = title.length <= 48 ? title : `The top one, from ${monthYear(s.at)},`;
    out.push({ tool: 'Going live', big: String(streams.length), says: `${cap(plural(streams.length, 'long live event'))}${gone ? `, the last in ${monthYear(lastOne)}` : ''}. ${far ? `${name} has ${short(s.views)} views. A typical one has ${short(m)}.` : `A typical one has ${short(m)} views.`}`,
      do: far && s.fmt === 'live' ? `${gone ? 'Go live again, and make it a show.' : 'Do more shows.'} That’s the kind people came for. Then put its best songs up as their own videos.` : gone ? 'Try one again around the next release. Afterwards, put the best parts up as their own videos.' : 'Keep going live. Afterwards, put the best parts up as their own videos.',
      tag: gone ? 'Bring it back' : 'Keep doing it', clip: s.id, practice: 'formats', score: gone || far ? 6.5 : 4.6, head: far && s.fmt === 'live' ? `Of ${streams.length} live events, one show\ntook off. Do that again.` : gone ? `They used to go live.\nNot since ${lastOne.slice(0, 4)}.` : 'The live events are there.\nNow cut them up.' });
  }
  else if (streams.length) { const s = streams[0], mins = Math.round(s.dur / 60); out.push({ tool: 'Going live', big: `${mins} min`, says: `${tidy(s, read.channel.name).length <= 48 ? tidy(s, read.channel.name) : 'The long one'} first went out as a live event. It has ${short(s.views)} views, all as one long video.`, do: 'Cut it into songs. Each one gets its own title, its own thumbnail and its own chance to be found.', tag: 'Quick win', clip: s.id, practice: 'formats', score: 4.7, head: `${words(mins) === String(mins) ? mins : cap(words(mins))} minutes, one video.\nCut it into songs.` }); }
  else if (known && wants && (L.is === 'best' || L.is === 'good')) out.push({ tool: 'Going live', big: '0', says: `Live videos do well here and fans bring up the shows in ${themes.find(h => h.key === 'live')!.n} comments, but nothing long has gone out live on this channel.`, do: 'Stream three songs from the next show, or a rehearsal. Tell people the day before with a Short.', tag: 'Try it', clip: (L.best ?? era.cover).id, practice: 'tour', score: 4.2, head: 'Fans want the live shows.\nNothing’s been streamed.' });

  /* A playlist for the record */
  if (read.playlists?.length && era.named && era.kind !== 'singles') { const n = plain(era.name), has = read.playlists.find(p => plain(p.title).includes(n)); if (!has) out.push({ tool: 'Playlists', big: String(read.playlists.length), says: `${cap(plural(read.playlists.length, 'playlist'))} on the channel. We didn’t find one named after ${era.name}.`, do: `Make it today: official videos first, then lyric and live. Put it at the top of the channel.`, tag: 'Quick win', clip: era.cover.id, practice: 'playlists', score: 5, head: `${era.name} has no\nplaylist of its own.` }); }

  /* Chapters. Only where we've seen the whole description. */
  const longOnes = by(A.long.filter(c => c.dur >= 900 && c.views >= 1000 && c.desc.length < 1190 && !/\b\d{1,2}:\d{2}\b/.test(c.desc)));
  if (longOnes.length) { const s = longOnes[0]; out.push({ tool: 'Chapters', big: `${Math.round(s.dur / 60)} min`, says: `${tidy(s, read.channel.name).length <= 48 ? tidy(s, read.channel.name) : `The ${Math.round(s.dur / 60)}-minute one`} has no chapters listed in its description${longOnes.length > 1 ? `, and neither ${longOnes.length === 2 ? 'does one other' : `do ${words(longOnes.length - 1)} others`}` : ''}.`, do: 'Add the time and a title for each song or part to the description, so people can jump straight to it.', tag: 'Quick win', clip: s.id, practice: 'refresh', score: 3.8, head: 'The long videos\nneed chapters.' }); }

  // One thing to say about any one video. The live page and the chapters page would otherwise be the same film twice.
  const used = new Set<string>(); return out.sort((p, q) => q.score - p.score).filter(x => { if (x.tool === 'Chapters' && used.has(x.clip)) return false; used.add(x.clip); return true; }).slice(0, 4);
}

export function toolsSlide(read: ChannelRead, A: Analysis, era: Era, ans: Answers): Slide | null {
  const xs = toolsFound(read, A, era, ans); if (xs.length < 2) return null;
  return {
    id: 'tools', scene: 'tools', art: xs[0].clip, say: { kicker: 'YouTube’s own tools, and what this channel says about them', head: xs[0].head },
    data: { rows: xs.map(x => ({ tool: x.tool, big: x.big, says: x.says, do: x.do, tag: x.tag, clip: x.clip, link: guideLink(x.practice) })) },
  };
}
