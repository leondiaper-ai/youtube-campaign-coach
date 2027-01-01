import type { RecentUpload } from './artists';
import { classifyUploadFormat, type UploadFormat } from './formatClassifier';
import { ONSTAGE } from './missing';
import { songKey, type FormatStack } from './formatStack';

/**
 * The one thing to do next on a channel, and why, from what's on it now. It looks at what's already out for a song before
 * it suggests making something, so nobody is told to make what they've made. "We can't find" is all we can say about a gap.
 */
export type Mover = { id: string; title: string; gain: number; publishedAt: string };
/** `studio` is the one thing worth checking in YouTube Studio first. We can't see in there, the team can. */
export type NextMove = { title: string; why: string; studio?: string; video?: { id: string; title: string; short: boolean } };
export type NextMoveInput = {
  artist: string; uploads: RecentUpload[]; movers: Mover[]; stack?: FormatStack | null;
  views7?: number | null; viewsWoW?: number | null; uploads30: number; lastUploadDays?: number | null;
  /** The kind of video that does best here after the main one, when there are enough to say. */
  best?: 'lyric' | 'visualiser' | 'live' | 'acoustic' | null;
  now?: number;
};

const DAY = 86_400_000;
const SONG: UploadFormat[] = ['omv', 'lyric', 'visualiser', 'audio'];
const num = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M` : n >= 1_000 ? `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K` : String(n);
/** What each kind of move turns on. Where to look is from YouTube's own help pages, read 27 December 2026. */
const STUDIO = {
  replay: (song: string) => `Under Engagement, see which part of ${song} people replay. Start the Short there.`,
  search: (song: string) => `Under Reach, see what people type to find ${song}. Use those words in the title.`,
  countries: (song: string) => `Under Audience, see which countries watch ${song} most. Add those languages to the lyric video.`,
  ends: (song: string) => `Under Engagement, see how many people click the end screen on ${song}, then look again in two weeks.`,
  found: 'Under Reach, see how people found it: search, the home page or another video. Set the next one up the same way.',
  stayed: 'See how many people stayed to watch and how many swiped past. If most stayed, open the next one the same way.',
  when: 'Under Audience, see when your viewers are on YouTube. Put it up just before.',
};
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), ' ').trim();

/** "Artist - Song ft. Guest (Official Video)" is Song. Null when what's left is a sentence, not a name. */
export function shortName(title: string, artist: string): string | null {
  let s = songKey(title, artist).replace(/\s*[([][^)\]]*[)\]]?/g, ' ').replace(/#\S+/g, ' ').replace(/\s(?:ft|feat|featuring)\b\.?.*$/i, '');
  const parts = s.split(/\s[-–—|]\s/);
  if (parts.length > 1) {
    // Some channels put the song first: "Song - Artist, Guest". Once the artist is off the front, what's left starts with the song.
    const names = [plain(artist), plain(artist.replace(/[^\x00-\u024f]+/g, ' '))].filter(name => name.length > 1);
    const credits = (part: string) => names.some(name => ` ${plain(part)} `.includes(` ${name} `));
    const stripped = !plain(title).startsWith(plain(parts[0]));
    s = stripped || (credits(parts[1]) && !credits(parts[0])) ? parts[0] : parts[1];
  }
  s = s.replace(/["“”‘’]/g, '').replace(/^'|'$/g, '').replace(/\s+/g, ' ').trim();
  return s.length >= 2 && s.length <= 34 ? s : null;
}

export function nextMove({ artist, uploads, movers, stack, views7, viewsWoW, uploads30, lastUploadDays, best, now = Date.now() }: NextMoveInput): NextMove | null {
  const out = uploads.filter(u => u.live !== 'upcoming');
  const formatOf = (id: string) => { const u = out.find(x => x.id === id); return u ? classifyUploadFormat(u) : null; };
  const about = (song: string) => { const name = plain(song); return name.length < 3 ? [] : out.filter(u => ` ${plain(u.title)} `.includes(` ${name} `)); };
  // What that kind of video usually gets here, so the advice comes with its reason.
  const usually = (kind: UploadFormat) => {
    const all = out.filter(u => classifyUploadFormat(u) === kind && u.viewCount > 0).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    if (!all.length) return '';
    const views = all.map(u => u.viewCount).sort((a, b) => a - b), typical = all.length < 3 ? all[0].viewCount : views[Math.floor(views.length / 2)];
    return typical >= 1000 ? `. ${all.length < 3 ? 'The last one here got' : 'A typical one here gets'} ${num(typical)} views` : '';
  };
  const quiet = uploads30 === 0 && lastUploadDays ? `There’s been nothing new for ${lastUploadDays} days.` : '';

  // A new release with no Short yet comes before anything else: it's the one with a clock on it.
  const age = stack ? (now - Date.parse(stack.firstAt)) / DAY : NaN;
  if (stack && stack.shorts === 0 && stack.formats.length >= 2 && age >= 7 && age <= 30) {
    const song = shortName(stack.song, artist) ?? stack.song, all = about(song);
    if (!all.some(u => classifyUploadFormat(u) === 'short')) {
      const main = all.sort((a, b) => b.viewCount - a.viewCount)[0];
      return { title: `Make a Short from “${song}”`, why: `It came out ${Math.round(age)} days ago and we can’t find a Short for it yet.`, studio: STUDIO.replay(`“${song}”`), video: main && { id: main.id, title: main.title, short: false } };
    }
  }

  const ranked = [...movers].filter(m => m.gain >= 500).sort((a, b) => b.gain - a.gain), first = ranked[0];
  if (first) {
    // A full video that's nearly as busy as the top Short is the better thing to build on.
    const top = formatOf(first.id) === 'short' ? ranked.find(m => formatOf(m.id) !== 'short' && m.gain >= first.gain / 3) ?? first : first;
    const format = formatOf(top.id), song = shortName(top.title, artist), named = song ? `“${song}”` : 'this video';
    const video = { id: top.id, title: top.title, short: format === 'short' }, gained = `It gained ${num(top.gain)} views this week`;
    const drop = viewsWoW != null && viewsWoW <= -30 ? `Views are down ${Math.round(-viewsWoW)}% on last week. ` : '';
    const say = (title: string, why: string, studio: string): NextMove => ({ title, why: [drop ? drop + why.replace(/^It gained/, `${named[0].toUpperCase()}${named.slice(1)} gained`) : why, quiet].filter(Boolean).join(' '), studio, video });
    if (video.short) {
      // Shorts with nowhere to go. Once it's been nothing but Shorts for a season, another one isn't the answer.
      const newest = [...out].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)), full = newest.findIndex(u => u.durationSec > 62 && classifyUploadFormat(u) !== 'short');
      const run = full < 0 ? newest.length : full, since = full < 0 ? Infinity : (now - Date.parse(newest[full].publishedAt)) / DAY;
      if (run >= 5 && since > 90) return ONSTAGE.test(top.title)
        ? say('Put up a full live song', `The last ${run} uploads are all Shorts, and the one people are watching most is live. ${gained}.`, STUDIO.when)
        : say('Put up a full-length video', `The last ${run} uploads are all Shorts. This one ${gained.slice(3)}, so give people somewhere to go next.`, STUDIO.when);
      return say('Make another Short like this one', `${gained}. Link the next one to the full video.`, STUDIO.stayed);
    }

    if (song && now - Date.parse(top.publishedAt) > 365 * DAY) {
      const latest = out.filter(u => SONG.includes(classifyUploadFormat(u)) && now - Date.parse(u.publishedAt) < 365 * DAY).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
      const newer = latest && shortName(latest.title, artist);
      if (newer && plain(newer) !== plain(song)) return say(`Point viewers to “${newer}”`, `“${song}” gained ${num(top.gain)} views this week. Add “${newer}” to its end screen and pin it in the comments.`, STUDIO.ends(`“${song}”`));
    }

    const made = new Set((song ? about(song) : []).map(classifyUploadFormat));
    if (!made.has('short')) return say(`Make a Short from ${named}`, `${gained}, and we can’t find a Short for it.`, STUDIO.replay(named));
    if (format && SONG.includes(format)) {
      const lyric = made.has('lyric');
      // Only for a channel that makes them. Plenty of music has no words.
      const already = `${lyric ? 'The lyric video and Shorts are' : 'Shorts for it are'} already out`;
      // The kind that does best here goes first. A visualiser only stands in for a main video, so never beside one.
      if (best === 'live' && !made.has('live')) return say(`Film a live version of ${named}`, `${gained}. ${already}, but we can’t find a live version${usually('live')}.`, STUDIO.search(named));
      if (best === 'acoustic' && !made.has('acoustic')) return say(`Film an acoustic version of ${named}`, `${gained}. ${already}, but we can’t find an acoustic version${usually('acoustic')}.`, STUDIO.search(named));
      if (best === 'visualiser' && !made.has('visualiser') && !made.has('omv')) return say(`Make a visualiser for ${named}`, `${gained}. ${already}, but we can’t find a video for it${usually('visualiser').replace('one here', 'visualiser here')}.`, STUDIO.search(named));
      if (!lyric && out.some(u => classifyUploadFormat(u) === 'lyric')) return say(`Make a lyric video for ${named}`, `${gained}. There are Shorts for it already, but we can’t find a lyric video${usually('lyric')}.`, STUDIO.countries(named));
      if (!made.has('live') && !made.has('acoustic')) return say(`Film a live version of ${named}`, `${gained}. ${already}, but we can’t find a live version${usually('live')}.`, STUDIO.search(named));
      return say(`Keep ${named} going with a new Short`, `${gained}, and the main versions are all out.`, STUDIO.replay(named));
    }
    return say(`Make more like ${named}`, `${gained}, more than any other video we track here.`, STUDIO.found);
  }

  if (!quiet) return null;
  return { title: 'Post a Short this week', studio: STUDIO.when, why: [quiet, views7 && views7 >= 3000 ? `The channel still had ${num(views7)} views this week.` : ''].filter(Boolean).join(' ') };
}

/** Whether a video was read in the last three days. A week that ended a month ago isn't this week. */
export const readLately = (series: { observations?: { ts: string }[] } | null | undefined, now = Date.now()) =>
  (series?.observations ?? []).some(o => now - Date.parse(o.ts + 'T12:00:00Z') <= 3 * DAY);
