/**
 * What about thirty deep dives made by hand taught us: the thinking that kept coming up. Each one is general, and the
 * writer gets them as reasoning, never as lines. Our experience, not YouTube's advice, which lives in practice.ts.
 */
export type Lesson = { when: string; think: string };
export const LESSONS: Lesson[] = [
  { when: 'quiet-after', think: 'The silence that hurts comes after the album, not before it. Book the month after release before release day.' },
  { when: 'late-second', think: 'The second video is a decision, not a reaction. If it isn’t made before the first one goes out, it arrives after people have moved on.' },
  { when: 'one-day', think: 'Everything on one day is a complete record and a very short campaign. Hold one thing back.' },
  { when: 'one-hit', think: 'One video carrying the channel is not a weakness. It is the front of the shop. The job is what sits next to it.' },
  { when: 'many-hits', think: 'With several big songs, the job is getting someone from one to the next.' },
  { when: 'live-song', think: 'Full shows are for fans. Single live songs find new people. Put the song out first, the show a week later.' },
  { when: 'middle', think: 'Between the expensive video and the plain audio there is a middle: one song, performed properly, somewhere with a name.' },
  { when: 'lyric', think: 'It’s the cheapest second chance a song gets, and it can be ready before the shoot is even booked.' },
  { when: 'audio', think: 'People are pressing play without a picture. Give the best ones something to look at.' },
  { when: 'archive', think: 'Check what is already filmed before booking anyone.' },
  { when: 'picked', think: 'Don’t share the support out evenly. Put the next version behind the song people are already choosing.' },
  { when: 'bare', think: 'Every new single gets a lyric video. The old songs people still play never did.' },
  { when: 'news', think: 'A Short that says “out now” tells people something. A Short that shows something gives them a reason to care.' },
  { when: 'people', think: 'Shorts about the people travel further than Shorts about the release date.' },
  { when: 'spike', think: 'Before making ten more like it, watch it back and pick out the one moment worth repeating.' },
  { when: 'busy', think: 'Lots of Shorts with nothing longer behind them is effort with nowhere to land.' },
  { when: 'ask', think: 'A request with likes on it is free research. Answer it in public.' },
  { when: 'world', think: 'Ideas that come back get stronger. An idea used once is just a post.' },
  { when: 'dark', think: 'New people arrive every day from the old songs. The top of the channel is what they see next.' },
];
/** The seed is the channel, so one artist always reads the same and two artists rarely do. */
export const seedOf = (id: string) => id.split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
