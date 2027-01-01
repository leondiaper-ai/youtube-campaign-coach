import { ASSET_FORMATS, explicitVideoFormat, type AssetFormat } from './uploadFormats';
import type { TimelineUploadGroup } from './uploadSchedule';
import type { LandingModel, TimelineItem } from './landingModel';

/* What each release should have by now, and what it has. The page, the rows and the tally all read it from here. */

export type ChecklistEntry = { format: AssetFormat; count: number; got: number; tone: string; label?: string };
export const FOLLOW_UP_FORMATS: AssetFormat[] = ['musicVideo', 'lyric', 'visualiser', 'performance'];

/** One source of truth for a release's expected vs delivered assets. The
 *  expected-assets row, the Missing placeholders and the tally all read it. */
export function assetChecklist(item: TimelineItem, expected: TimelineUploadGroup['totals'] | undefined, launchFormat?: AssetFormat, trackingComplete = true) {
  const allUploads = item.phases.flatMap(phase => phase.uploads);
  const releaseUploads = item.phases.filter(phase => phase.phase === 'release').flatMap(phase => phase.uploads);
  const delivered = new Map<string, number>();
  for (const upload of allUploads) {
    const key = upload.shape === 'short' ? 'short' : explicitVideoFormat(upload.format) ?? explicitVideoFormat(upload.title);
    if (key && (item.kind !== 'single' || !FOLLOW_UP_FORMATS.includes(key))) delivered.set(key, (delivered.get(key) ?? 0) + 1);
  }
  // A Short posted in this release's window counts, whether or not its title names the song.
  const nearby = item.phases.flatMap(phase => phase.channelUploads ?? []).filter(upload => upload.shape === 'short').length;
  if (nearby) delivered.set('short', (delivered.get('short') ?? 0) + nearby);
  // The release video fills the launch slot whatever its format; follow-ups are counted apart from it.
  const mainVideo = item.kind === 'single' ? releaseUploads.find(upload => upload.id === item.releaseVideoId)
    // A team-linked album video can sit in a later stage; it is still the album's main video.
    : (item.releaseVideoId ? allUploads.find(upload => upload.id === item.releaseVideoId) : undefined)
      ?? releaseUploads.find(upload => upload.shape === 'long');
  // A verified main video is the release slot even when the saved plan never named one.
  const plannedLaunch = !!launchFormat && (expected ?? []).some(entry => entry.format === launchFormat);
  const releaseSlot = plannedLaunch || (!!mainVideo && (item.kind === 'single' || item.kind === 'album'));
  const followUpUploads = item.kind === 'single'
    ? item.phases.filter(phase => phase.phase !== 'warm-up').flatMap(phase => phase.uploads).filter(upload => upload.id !== mainVideo?.id) : [];
  for (const upload of followUpUploads) {
    if (upload.shape !== 'long') continue;
    const format = explicitVideoFormat(upload.format) ?? explicitVideoFormat(upload.title);
    if (format && FOLLOW_UP_FORMATS.includes(format)) delivered.set(format, (delivered.get(format) ?? 0) + 1);
  }
  if (item.kind !== 'single' && releaseSlot && mainVideo) {
    const format = explicitVideoFormat(mainVideo.format) ?? explicitVideoFormat(mainVideo.title);
    if (format) delivered.set(format, Math.max(0, (delivered.get(format) ?? 0) - 1));
  }
  const releaseEntry: ChecklistEntry[] = releaseSlot ? [mainVideo
    ? { format: 'musicVideo', count: 1, got: 1, tone: 'done', label: `Release video · ${mainVideo.format}` }
    : item.kind === 'album' && item.unnamedFocus
      ? { format: 'musicVideo', count: 1, got: 0, tone: 'neutral', label: 'No focus-track video specified' }
      : { format: 'musicVideo', count: 1, got: 0, tone: 'missing', label: trackingComplete ? 'Release video' : 'Release video · not found in tracked uploads' }] : [];
  const checklist: ChecklistEntry[] = [...releaseEntry, ...(expected ?? [])
    .filter(({ format }) => format !== 'unconfirmed')
    .map(entry => plannedLaunch && entry.format === launchFormat ? { ...entry, count: entry.count - 1 } : entry)
    .filter(entry => entry.count > 0)
    .map(({ format, count }) => {
      // Posts we can't see, and a trailer is no use once the album's out, so neither is ever called missing.
      const tracked = format !== 'community' && format !== 'trailer';
      const got = Math.min(delivered.get(format) ?? 0, count);
      const tone = got >= count ? 'done' : !tracked ? 'neutral' : got > 0 ? 'part' : 'missing';
      return { format, count, got, tone };
    })];
  const followUps = checklist.filter(entry => !entry.label && FOLLOW_UP_FORMATS.includes(entry.format));
  return {
    checklist,
    followUps: { expected: followUps.reduce((sum, entry) => sum + entry.count, 0), got: followUps.reduce((sum, entry) => sum + entry.got, 0),
      missing: followUps.filter(entry => entry.got < entry.count).map(entry => ASSET_FORMATS[entry.format].single) },
  };
}

const dueBy = (group: TimelineUploadGroup | undefined, today: string) =>
  (group?.weeks.flat() ?? []).flatMap(day => day.date < today ? day.items : []);

export type Shortfall = { /** Follow-up formats that are due and aren't there. */ videos: AssetFormat[]; videosDue: number; shorts: number; shortsDue: number };
/** What a release that's out is missing today. Anything dated today or later isn't late. */
export function shortfall(item: TimelineItem, group: TimelineUploadGroup | undefined, today: string): Shortfall {
  const due = dueBy(group, today);
  const { checklist } = assetChecklist(item, group?.totals, group?.launchFormat);
  const got = (format: AssetFormat) => checklist.find(entry => !entry.label && entry.format === format)?.got ?? 0;
  const wanted = (format: AssetFormat) => due.filter(asset => asset.assetFormat === format && asset.purpose !== 'launch').length;
  const videos = FOLLOW_UP_FORMATS.flatMap(format => Array<AssetFormat>(Math.max(0, wanted(format) - got(format))).fill(format));
  return { videos, videosDue: FOLLOW_UP_FORMATS.reduce((sum, format) => sum + wanted(format), 0),
    shorts: Math.max(0, wanted('short') - got('short')), shortsDue: wanted('short') };
}

const list = (words: string[]) => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "music video, visualiser and 6 Shorts" */
export const missingWords = ({ videos, shorts }: Shortfall) =>
  list([...videos.map(format => ASSET_FORMATS[format].single.toLowerCase()), ...(shorts ? [plural(shorts, 'Short')] : [])]);

export type Tally = {
  releases: { got: number; due: number; missing: { id: string; title: string }[] };
  followUps: { got: number; due: number; missing: { id: string; title: string; formats: AssetFormat[] }[] };
  shorts: { got: number; due: number; /** Songs whose own weeks came up short. */ missing: { id: string; title: string; count: number }[] };
  /** In the plan by now, and nothing YouTube gives us can say whether they went up. */ posts: number;
};
/** The whole campaign so far: what the plan expected by today against what's up. */
export function tally(model: Pick<LandingModel, 'timeline' | 'assets' | 'today'>, expected: Record<string, TimelineUploadGroup> | undefined): Tally | null {
  if (!expected) return null;
  const all = Object.values(expected).flatMap(group => dueBy(group, model.today));
  const out = model.timeline.filter(item => (item.kind === 'single' || item.kind === 'album') && item.state === 'past' && expected[item.id]);
  const main = out.filter(item => !item.unnamedFocus).map(item => ({ item, slot: assetChecklist(item, expected[item.id].totals, expected[item.id].launchFormat).checklist.find(entry => entry.label) }))
    .filter(row => row.slot);
  const rows = out.map(item => ({ item, short: shortfall(item, expected[item.id], model.today) }));
  const due = rows.reduce((sum, row) => sum + row.short.videosDue, 0), missing = rows.reduce((sum, row) => sum + row.short.videos.length, 0);
  return {
    releases: { due: main.length, got: main.filter(row => row.slot!.got > 0).length, missing: main.filter(row => !row.slot!.got).map(({ item }) => ({ id: item.id, title: item.title })) },
    followUps: { due, got: due - missing, missing: rows.filter(row => row.short.videos.length).map(({ item, short }) => ({ id: item.id, title: item.title, formats: short.videos })) },
    shorts: { due: all.filter(asset => asset.assetFormat === 'short').length, got: model.assets.filter(upload => upload.shape === 'short').length,
      missing: rows.filter(row => row.short.shorts > 0).map(({ item, short }) => ({ id: item.id, title: item.title, count: short.shorts })) },
    posts: all.filter(asset => asset.assetFormat === 'community').length,
  };
}
