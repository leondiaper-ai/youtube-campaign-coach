/** YouTube's own release checklist, with a tick beside what this artist did last time. Read from its guides on 25 December 2026. */
import { t, type Analysis } from './analyse';
import { guideLink } from './practice';
import type { Extras } from './story';
import type { ChannelRead, Era, Slide } from './types';

export function checkSlide(read: ChannelRead, A: Analysis, era: Era, E: Extras): Slide {
  const last = [...A.eras].reverse().find(e => e.kind !== 'singles') ?? era;
  const prem = E.heroes.some(c => c.premiere), trailer = last.clips.some(c => c.fmt === 'trailer') || era.clips.some(c => c.fmt === 'trailer');
  const lists = read.playlists, had = lists?.some(p => p.title.toLowerCase().includes(last.name.toLowerCase())) ?? null;
  const it = (text: string, seen?: boolean | null) => ({ text, seen: seen ?? null });
  return {
    id: 'check', scene: 'check', art: (E.heroes[2] ?? A.top[1])?.id,
    say: { kicker: 'YouTube’s release checklist', head: `Before. On the day.\nAfter.` },
    data: { cols: [
      { name: 'Before', link: guideLink('tease'), items: [it('Trailer up two weeks out, set as the featured video', trailer), it('Same song clip on every teaser Short, so fans can use it early'), it('Pre-save link and new banner on the channel'), it('Featured artists added as collaborators. YouTube says similar-sized channels saw about 25% more views in the first weeks')] },
      { name: 'On the day', link: guideLink('premiere'), items: [it(`Premiere the main video, with ${A.artist} in the chat`, prem), it('Album playlist at the top of the channel', had), it('One Short that links straight to the Premiere'), it('Everything else goes up later. Don’t post it all at once')] },
      { name: 'After', link: guideLink('formats'), items: [it('A full-length video every few weeks: live, lyric, demo, remix'), it('Every Short linked to a full video, using Related video'), it('Save the best fan Shorts into a playlist'), it('Reply to comments and pin one that says where to go next')] },
    ] },
  };
}
