/**
 * Not every question wants the same answer. Left to itself Ask turned all of them into the page's next move, so each kind of
 * question has its own job here, and the facts that go with it (`intel.ts`). The first one that fits is used.
 */
export type Angle = { key: 'words' | 'missing' | 'release' | 'songs' | 'rhythm' | 'working'; fits: RegExp; job: string };
export const ANGLES: Angle[] = [
  { key: 'words', fits: /^\s*(?:write|draft|word)\b|\b(?:caption|title|message|email|pitch)s?\b/i,
    job: `They want words to paste. "it" means the last thing in "already_told", or the page's next step if there's nothing there. Write it for the artist's own channel, in the way their titles already sound. No steps.` },
  { key: 'missing', fits: /\b(?:missing|gaps?|haven['’]?t (?:we|they)|lacking)\b/i,
    job: `They want the gap, not today's task. Lead with "whats_missing" if it's there. Use "full_videos_by_kind" and "songs" to say how long it's been and which song to fill it with.` },
  { key: 'release', fits: /\b(?:releas\w*|launch\w*|roll(?:ing)? ?out|drop(?:ping)?|premieres?|put(?:ting)? out|next (?:video|single|song|album|ep|track|record))\b/i,
    job: `They want to know how to run a release, start to finish. It isn't a question about today, so don't answer with a Short for an old song.
- The big line is the shape of the release in a few words: what leads, and what follows it.
- The reason says what "last_releases" shows: what went up, how far apart, and the one thing to do differently. That's the part only we can tell them.
- Then four or five steps in order, each labelled with when it happens, such as "Two weeks before", "Release day", "A week after", "Weeks three to six". Each names the kind of video or Short. Pick the follow-ups from "formats" and "full_videos_by_kind": what does well here first, then what they haven't tried.
- If there's a date in "releases", use real dates. If there isn't, count from release day, and don't make the missing date the point.
- For this one you can use up to 130 words and three figures.` },
  { key: 'songs', fits: /\b(?:old(?:er)? (?:song|video|track)s?|back catalogue|catalogue|another go|second life|anniversar\w*)\b/i,
    job: `They want one song worth going back to. Use "songs": weigh how big it is, what it gained this week and what it has never had. Name the song, say why that one in figures, then what to make for it. If the page's next step is already about a song, choose a different one. You can use three figures.` },
  { key: 'rhythm', fits: /\b(?:how often|how many|how much|cadence|schedule|rhythm|which days?|when should)\b/i,
    job: `They want a posting rhythm they can keep to. Use "posting_by_month" and "longest_gap": say what they've really been doing, then set something a bit steadier, such as how many Shorts a week and how often a full video. Give each step a job, not just a number. You can use three figures.` },
  { key: 'working', fits: /\b(?:working|works|best|biggest|doing well|formats?|what(?:['’]s| is) good)\b/i,
    job: `They want to understand the channel, not a to-do list. Compare things using the figures: one kind of video against another, full videos against Shorts, or what's gaining now against what was biggest ever. Say what's surprising. You can use four figures. Each line under the reason is something you've noticed, with a short label, and only the last one says what to do about it.` },
];
export const angleOf = (question: string): Angle | undefined => ANGLES.find(a => a.fits.test(question));
export const withAngle = (brief: string, angle?: Angle) => angle ? `${brief}\n\nTHIS QUESTION\n${angle.job}` : brief;

/** What they've been told since they opened the page, so a second question gets a second answer. */
export const TOLD_MAX = 1200;
export function tidyTold(sent: unknown): string[] | undefined {
  if (!Array.isArray(sent)) return undefined;
  const told = sent.filter((t): t is string => typeof t === 'string').slice(-3).map(t => t.replace(/\s+/g, ' ').trim().slice(0, TOLD_MAX / 3)).filter(Boolean);
  return told.length ? told : undefined;
}
