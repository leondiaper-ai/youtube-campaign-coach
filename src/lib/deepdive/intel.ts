/**
 * What the past deep dives taught us, as things the tool can use. Two parts.
 *
 * SEEN: the same questions asked of 13 artists' public channels on 25 December 2026, counted by script.
 * It tells a team whether their gap is normal. Channels are never named, and small samples are not used.
 *
 * LESSONS: the thinking that kept coming up across about thirty decks made by hand. Each one is general, belongs to
 * a chapter, and only reaches a deck when that channel shows the same thing. Our experience, not YouTube's advice.
 */
export const SEEN = {
  channels: 13,
  /** After the last record: how many went quiet, by the same test the deck uses, and how many never slowed down. */
  quiet: 7, steady: 1,
  /** Channels with two or more official videos on the last record, and those that followed most of them within two weeks. */
  withVideos: 9, followed: 1,
  /** Channels with both single live songs and full sets, and those where the typical single song has more views. */
  liveBoth: 9, songWins: 6,
  /** Channels with at least five old songs that are only there as audio. */
  bare: 7,
  /** Channels where seven or more of the ten biggest videos point to something old, or to nothing. */
  signs: 9,
} as const;

export type Lesson = { when: string; chapter: string; think: string; /** Other ways to put it, so two decks side by side don't share a sentence. */ also?: string[] };
export const LESSONS: Lesson[] = [
  { when: 'quiet-after', chapter: 'playbook', think: 'The silence that hurts comes after the album, not before it. Book the month after release before release day.', also: ['The album got people through the door. Then there was nothing on. That’s the easiest month to win back, because you know it’s coming.', 'Release day gets all the planning. The six weeks after it are when people decide whether to stay.'] },
  { when: 'late-second', chapter: 'playbook', think: 'The second video is a decision, not a reaction. If it isn’t made before the first one goes out, it arrives after people have moved on.', also: ['People look for more in the first two weeks. After that you’re starting again from cold.', 'A big video buys about a fortnight of attention. The second one is how you spend it.'] },
  { when: 'one-day', chapter: 'playbook', think: 'Everything on one day is a complete record and a very short campaign. Hold one thing back.' },
  { when: 'one-hit', chapter: 'big', think: 'One video carrying the channel is not a weakness. It is the front of the shop. The job is what sits next to it.' },
  { when: 'many-hits', chapter: 'big', think: 'With several big songs, the job is getting someone from one to the next.', also: ['Each of these is somebody’s first visit. What they see next is up to you.', 'Most people know one of these. The channel’s job is to show them it’s the same artist who made the others.'] },
  { when: 'live-song', chapter: 'assets', think: 'Full shows are for fans. Single live songs find new people. Put the song out first, the show a week later.' },
  { when: 'middle', chapter: 'assets', think: 'Between the expensive video and the plain audio there is a middle: one song, performed properly, somewhere with a name.' },
  { when: 'lyric', chapter: 'assets', think: 'It’s the cheapest second chance a song gets, and it can be ready before the shoot is even booked.' },
  { when: 'audio', chapter: 'assets', think: 'People are pressing play without a picture. Give the best ones something to look at.' },
  { when: 'archive', chapter: 'assets', think: 'Check what is already filmed before booking anyone.' },
  { when: 'picked', chapter: 'kit', think: 'Don’t share the support out evenly. Put the next version behind the song people are already choosing.', also: ['A gap is only worth filling where people are already pressing play. Start at the top of the list, not with the album order.', 'One more version of a song people like beats a first version of one they skipped.'] },
  { when: 'bare', chapter: 'bare', think: 'Every new single gets a lyric video. The old songs people still play never did.' },
  { when: 'news', chapter: 'kinds', think: 'A Short that says “out now” tells people something. A Short that shows something gives them a reason to care.' },
  { when: 'people', chapter: 'kinds', think: 'Shorts about the people travel further than Shorts about the release date.' },
  { when: 'spike', chapter: 'shorts', think: 'It is rarely the footage. It is the one moment inside it. Find what that moment was before making ten more.', also: ['Something in the first two seconds did this. Work out what, then try it on another song.', 'Plenty of Shorts came from the same places. This one travelled. The difference is the bit to copy.'] },
  { when: 'busy', chapter: 'shorts', think: 'Lots of Shorts with nothing longer behind them is effort with nowhere to land.' },
  { when: 'ask', chapter: 'fans', think: 'A request with likes on it is free research. Answer it in public.' },
  { when: 'world', chapter: 'world', think: 'Ideas that come back get stronger. An idea used once is just a post.' },
  { when: 'dark', chapter: 'today', think: 'New people arrive every day from the old songs. The top of the channel is what they see next.', also: ['The old songs keep bringing people in. Right now they arrive to a page that isn’t telling them anything new.', 'A quiet channel still has visitors. The first row is doing the talking.'] },
];
/** The seed is the channel, so one artist always reads the same and two artists rarely do. */
export const seedOf = (id: string) => id.split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
export const lesson = (when: string, seed = 0) => { const l = LESSONS.find(q => q.when === when)!, all = [l.think, ...(l.also ?? [])]; return all[seed % all.length]; };
