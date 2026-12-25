/**
 * YouTube best practice, as the advice layer under every deep dive.
 *
 * From YouTube's own guides for artists at artists.youtube/resources, read 25 December 2026, in our words.
 * A practice only reaches a slide when the channel gives us a reason to raise it.
 */
const GUIDE = 'https://artists.youtube/resources/';

export const PRACTICE = {
  tease: { page: 'pre-release-strategy', line: 'Tease the song with several kinds of Short, and put a trailer up about two weeks before release.' },
  premiere: { page: 'release-day-strategy', line: 'Premiere the official video so fans watch it together, on release day or around a big moment.' },
  spread: { page: 'release-day-strategy', line: 'Don’t put everything up at the same moment as the main video. Spread it out.' },
  formats: { page: 'post-release-strategy', line: 'Keep a song going with other versions: live, lyric video, remix, behind the scenes, demo.' },
  longform: { page: 'post-release-strategy', line: 'Put up a full-length video every few weeks.' },
  shorts: { page: 'shorts-for-artists', line: 'Post a Short a week, then adjust to what works.' },
  related: { page: 'shorts-for-artists', line: 'Link each Short to the full video, using Related video in YouTube Studio.' },
  tour: { page: 'shorts-for-artists', line: 'Post Shorts for the length of the tour: performance and backstage.' },
  refresh: { page: 'channel-optimization', line: 'Update the descriptions on popular older videos with what’s happening now.' },
  playlists: { page: 'channel-optimization', line: 'Group videos into playlists, such as the album or live, and keep them up to date.' },
  spotlight: { page: 'channel-optimization', line: 'Pick a spotlight video for new visitors, and a different one for subscribers.' },
  covers: { page: 'post-release-strategy', line: 'Covers are one of the Shorts formats YouTube suggests for artists.' },
  anniversary: { page: 'growing-your-fanbase', line: 'Mark catalogue anniversaries with something new around the old song.' },
  more: { page: 'post-release-strategy', line: 'Do more of what fans respond to most, and keep testing when nothing stands out.' },
  comments: { page: 'post-release-strategy', line: 'Reply to comments, and pin one that says where to go next.' },
  collab: { page: 'pre-release-strategy', line: 'Add featured artists as collaborators when you upload, so the video reaches both audiences.' },
} as const;

export type PracticeKey = keyof typeof PRACTICE;
export const guideLink = (key: string) => (key in PRACTICE ? `${GUIDE}${PRACTICE[key as PracticeKey].page}/` : GUIDE);
