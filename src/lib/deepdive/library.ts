/**
 * How we do deep dives, written down so the tool doesn't need anyone in the room. The ideas and lines are from decks
 * made by hand and already shared. They show how to think. The writer may not reuse the words, and the checker makes sure.
 */
export type Past = { artist: string; when: string[]; idea: string; lines: string[] };

export const PAST: Past[] = [
  { artist: 'VENUS GRRRLS', when: ['world'], idea: 'The band had already named its fans in its own video descriptions. The deck borrowed their greeting and asked everyone in.', lines: ['Welcome to the Coven', 'The world exists. The channel doesn’t connect it yet.', 'Open the coven'] },
  { artist: 'Steven Wilson', when: ['world'], idea: 'The album is set in a village, so the deck is too: who lives there, what they like, what else happens there.', lines: ['Welcome to the village.', 'Take fans inside the music.', 'More from the village hall.'] },
  { artist: 'Tove Lo', when: ['world', 'gaps'], idea: 'The visual world was finished and paid for. The advice was to use more of it, not make more.', lines: ['The world is already built. Now get more from it.', 'Surface everything. Then back what moves.', 'Check the archive before booking the crew.'] },
  { artist: 'Ezra Collective', when: ['world', 'release'], idea: 'The album worked because the channel became a place that was always on, not because of one hit.', lines: ['The channel stopped going quiet.', '69 uploads. One world.', 'That isn’t Shorts failing. It’s two different jobs.', 'The album didn’t arrive as one video. It arrived as a week.'] },
  { artist: 'IDLES', when: ['live'], idea: 'What works on the channel is what works in the room.', lines: ['The energy. The people. The moment.', 'Keep the IDLES world playing.'] },
  { artist: 'Amyl and The Sniffers', when: ['live', 'gaps'], idea: 'One word on a slide. Then proof that a single live song beats a full set.', lines: ['Live.', 'The footage isn’t the problem. The packaging is the opportunity.', 'Never let a great video become an isolated spike.'] },
  { artist: 'Man/Woman/Chainsaw', when: ['live'], idea: 'One song brought people in. The live show gives them a reason to stay.', lines: ['One song first. The full show a week later. Then decide what’s next.'] },
  { artist: 'D-Block Europe', when: ['alone', 'unsung', 'busy'], idea: 'A huge channel that only wakes up on release day. The size is the compliment, the empty space around each hit is the news.', lines: ['The hits are huge. Most of them are standing alone.', 'On release day, this channel is a machine.', 'Adz already did it. It worked. Then it stopped.'] },
  { artist: 'Palaye Royale', when: ['busy'], idea: 'Praise the work rate, then ask what it is for.', lines: ['The channel isn’t quiet. It’s busy without a job.', 'The effort is already going in. It needs somewhere to land.'] },
  { artist: 'Elyanna', when: ['moment', 'ready', 'fans'], idea: 'Fans had already made the song theirs. The advice was to get the channel ready first, then make the thing they were asking for.', lines: ['Now give them somewhere to go next.', 'Give each upload a job.', 'The channel isn’t ready for the traffic yet.'] },
  { artist: 'CHVRCHES', when: ['gaps'], idea: 'Every single landed. Weeks passed before the next thing.', lines: ['Strong moments. Quiet in between.', 'Before the video, the band showed up.'] },
  { artist: 'Blondshell', when: ['gaps', 'busy'], idea: 'The album was complete on day one, so the next chapter is second versions of songs people already chose.', lines: ['Violins arrived complete. The second chapter hasn’t started.', 'Back one song. Give it another reason to watch.', 'Start with Stone Fruit. Give fans another way in.'] },
  { artist: 'Kings of Leon', when: ['catalogue', 'unsung'], idea: 'The audience is already here for the old songs. Introduce them to the new ones.', lines: ['Someone arrives for Sex on Fire. They leave having met the new record.'] },
  { artist: 'Bleachers', when: ['catalogue', 'live'], idea: 'Old videos do nearly all the work, and nobody had said it out loud.', lines: ['The catalogue is doing the work. Quietly.', 'Live doesn’t beat the video. It reopens the song.'] },
  { artist: 'Beth McCarthy', when: ['album'], idea: 'The album is a story in three acts, so the plan is too.', lines: ['The album has three acts. YouTube should too.', 'The audience shouldn’t just watch the story. They can enter it.'] },
];

/** The past decks most like this one, closest first, so the example fits the problem. */
export function pastFor(slides: string[], album: boolean, artist: string): Past[] {
  const at = (p: Past) => { const n = p.when.map(w => (w === 'album' ? (album ? 1 : -1) : slides.indexOf(w))).filter(i => i >= 0); return n.length ? Math.min(...n) : 99; };
  return PAST.filter(p => p.artist.toLowerCase() !== artist.toLowerCase()).map(p => ({ p, n: at(p) })).sort((a, b) => a.n - b.n).slice(0, 5).map(q => q.p);
}
