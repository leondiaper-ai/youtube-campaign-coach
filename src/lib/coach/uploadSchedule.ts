import { generatePlanFromEvents, type ChannelContext, type ContentAction, type GeneratedPlan } from '../planEngine';
import { followUpFormatsForChannel, isAlbumRelease, isSingleRelease, trackName, trackNames, type TrackRoadmap } from './roadmap';
import { ASSET_FORMATS, explicitVideoFormat, scheduledAssetFormat, type AssetFormat } from './uploadFormats';
import type { TimelineItem } from './landingModel';
import type { ChannelAudit } from '../channelAudit';
import type { DeepDiveContext } from '../intelligence/types';

type DatedAction = Pick<ContentAction, 'title' | 'format'> & {
  dateISO: string;
  assetFormat: AssetFormat;
  single?: { date: string; title: string };
  purpose?: 'launch' | 'follow-up' | 'teaser' | 'short' | 'trailer';
  /** The plan assumed this launch format; the saved timeline did not name it. */
  assumed?: boolean;
};
export type UploadDay = { date: string; items: DatedAction[] };

export function summarizeUploads(days: UploadDay[]) {
  const counts = new Map<AssetFormat, number>();
  for (const { items } of days) {
    for (const { assetFormat } of items) counts.set(assetFormat, (counts.get(assetFormat) ?? 0) + 1);
  }
  return (Object.keys(ASSET_FORMATS) as AssetFormat[]).flatMap(format => {
    const count = counts.get(format);
    return count ? [{ format, count }] : [];
  });
}

export type TimelineUploadGroup = { totals: ReturnType<typeof summarizeUploads>; weeks: UploadDay[][]; assumedLaunch?: boolean; launchFormat?: AssetFormat };

export function scheduleByTimeline(days: UploadDay[], timeline: TimelineItem[]): Record<string, TimelineUploadGroup> {
  const milestones = timeline.filter(item => ['single', 'album', 'milestone'].includes(item.kind))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!milestones.length) return {};

  const releases = milestones.filter(item => item.kind === 'single' || item.kind === 'album');
  const anchors = releases.length ? releases : milestones;
  const grouped = new Map<string, Map<string, UploadDay>>();
  for (const day of days) {
    const exact = releases.find(item => item.date === day.date) ?? milestones.find(item => item.date === day.date);
    const next = anchors.find(item => item.date > day.date);
    const current = [...anchors].reverse().find(item => item.date <= day.date);
    const warmUp = next && day.date >= addDays(next.date, -7);
    const defaultMilestone = exact ?? (warmUp ? next : current ?? anchors[0]);
    for (const action of day.items) {
      const single = action.single;
      // The album's trailer goes up while a single is still the latest release, but it's the album's.
      const owner = action.purpose === 'trailer' ? releases.find(item => item.kind === 'album' && item.date > day.date) : single && releases.find(item =>
        item.date === single.date && item.title === single.title && item.kind === 'single');
      const afterAlbum = timeline.find(item => item.kind === 'post-album' && item.end
        && day.date >= item.date && day.date <= item.end);
      const milestone = owner ?? exact ?? afterAlbum ?? defaultMilestone;
      const group = grouped.get(milestone.id) ?? new Map<string, UploadDay>();
      const entry = group.get(day.date) ?? { date: day.date, items: [] };
      entry.items.push(action);
      group.set(day.date, entry);
      grouped.set(milestone.id, group);
    }
  }

  return Object.fromEntries(Array.from(grouped, ([id, group]) => {
    const days = Array.from(group.values());
    const weeks = new Map<number, UploadDay[]>();
    const milestone = timeline.find(item => item.id === id);
    const firstDay = Date.parse(milestone?.kind === 'post-album' ? milestone.date : days[0].date);
    for (const day of days) {
      const week = Math.floor((Date.parse(day.date) - firstDay) / (7 * 86_400_000));
      const group = weeks.get(week) ?? [];
      group.push(day);
      weeks.set(week, group);
    }
    const assumedLaunch = days.some(day => day.items.some(item => item.purpose === 'launch' && item.assumed));
    const launchFormat = days.flatMap(day => day.items).find(item => item.purpose === 'launch')?.assetFormat;
    return [id, { totals: summarizeUploads(days), weeks: Array.from(weeks.values()), assumedLaunch, launchFormat }];
  }));
}

const DAY_MS = 86_400_000;
function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

const supportFormats: Record<string, AssetFormat> = {
  visualiser: 'visualiser', lyric: 'lyric', live: 'performance', acoustic: 'performance',
};

function singleSupport(
  singles: GeneratedPlan['events'],
  releaseDates: string[],
  preferredFormats: AssetFormat[],
  shipped: Record<string, AssetFormat> = {},
): DatedAction[] {
  // Follow-up videos are added once, for every single, after the schedule is built.
  void releaseDates; void preferredFormats;
  return singles.flatMap(single => trackNames(single.title).flatMap((name, index) => {
    const date = single.dateISO;
    const named = explicitVideoFormat(single.title);
    const launch = shipped[name.toLowerCase()] ?? named ?? 'musicVideo';
    const announce = /\b(?:album|lp)\s+announc/i.test(single.title) ? 'release and album announcement' : 'release announcement';
    const actions: DatedAction[] = [
      { dateISO: addDays(date, -3), format: 'short', assetFormat: 'short', purpose: 'teaser', title: `${name} · teaser cut` },
      { dateISO: date, format: 'video', assetFormat: launch, purpose: 'launch', assumed: !named && !shipped[name.toLowerCase()], title: `${name} · ${ASSET_FORMATS[launch].single.toLowerCase()}` },
      { dateISO: date, format: 'short', assetFormat: 'short', purpose: 'short', title: `${name} · release-day chorus cut` },
      // One announcement covers every song on the line.
      ...(index === 0 ? [{ dateISO: date, format: 'community' as const, assetFormat: 'community' as const, title: `${name} · ${announce}` }] : []),
      { dateISO: addDays(date, 3), format: 'short', assetFormat: 'short', purpose: 'short', title: `${name} · behind-the-scenes or performance cut` },
    ];
    return actions.map(action => ({ ...action, single: { date, title: name } }));
  }));
}

function buildAlbumSchedule(plan: GeneratedPlan, rollout: NonNullable<DeepDiveContext['albumRollout']>, preferredFormats: AssetFormat[], shipped: Record<string, AssetFormat> = {}): DatedAction[] | null {
  const album = plan.events.find(isAlbumRelease);
  const singles = plan.events.filter(event => isSingleRelease(event) && (!album || event.dateISO < album.dateISO));
  if (!album || !singles.length) return null;

  const allSingles = plan.events.filter(isSingleRelease);
  const releaseDates = [...allSingles.map(single => single.dateISO), album.dateISO].sort();
  const support = singleSupport(allSingles, releaseDates, preferredFormats, shipped);
  const actions = [...support];
  const add = (dateISO: string, format: DatedAction['format'], title: string, assetFormat = scheduledAssetFormat({ format, title })) =>
    actions.push({ dateISO, format, title, assetFormat });
  const albumFormat = preferredFormats[0] ?? 'visualiser';
  actions.push({ dateISO: album.dateISO, format: 'video', purpose: 'launch', assetFormat: albumFormat,
    title: `Album focus track · ${ASSET_FORMATS[albumFormat].single.toLowerCase()}` });
  for (const followUp of rollout.albumFollowUps) {
    add(addDays(album.dateISO, followUp.day), 'video', followUp.title);
  }

  // Align weeks to album day so launch week replaces the regular cadence.
  const warmUpStart = addDays(singles[0].dateISO, -7);
  const weeksBefore = Math.ceil((Date.parse(album.dateISO) - Date.parse(warmUpStart)) / (7 * 86400000));
  const releases = [...singles, album];
  for (let week = -weeksBefore; week < rollout.postAlbumWeeks; week++) {
    const start = addDays(album.dateISO, week * 7 + (week > 0 ? 1 : 0));
    const end = addDays(start, week === 0 ? 8 : 7);
    const release = releases.find(event => event.dateISO >= start && event.dateISO < end)
      ?? releases.find(event => event.dateISO === end);
    const recentSingle = [...singles].reverse().find(event => event.dateISO < start);
    const focus = release && release !== album ? trackName(release.title)
      : week < 0 && recentSingle ? trackName(recentSingle.title) : 'Album focus track';
    const cut = preferredFormats[0] === 'performance' ? 'performance cut' : 'chorus cut';
    const shortIdeas = [`${focus} · ${cut}`, `${focus} · band story`, 'Album track spotlight', 'Live clip'];
    const shorts = week === 0 ? rollout.albumWeekShorts : rollout.weeklyShorts;
    const weekSupport = support.filter(action => action.dateISO >= start && action.dateISO < end);
    const existingShorts = weekSupport.filter(action => action.format === 'short');
    const shortDates = new Set(existingShorts.map(action => action.dateISO));
    for (let index = 0, added = 0; added + existingShorts.length < shorts && index < 7; index++) {
      const date = addDays(start, index);
      if (shortDates.has(date)) continue;
      add(date, 'short', shortIdeas[added] ?? `Additional clip for the ${focus}`);
      added++;
    }
    const promotion = plan.events.find(event => event.dateISO >= start && event.dateISO < end && /\b(?:presale|on sale|pre-order|announce)\b/i.test(event.title));
    if (week === 0 || !weekSupport.some(action => action.format === 'community')) add(week === 0 ? start : promotion?.dateISO ?? start, 'community', week === 0 ? 'Album out now and official playlist link' : promotion ? (promotion === release ? `${focus} · release announcement` : promotion.title) : `${focus} · fan post`);
  }
  return actions;
}

function extendAlbumSchedule(actions: DatedAction[], albumDate: string, weeks: number, preferredFormats: AssetFormat[]) {
  const add = (dateISO: string, format: DatedAction['format'], assetFormat: AssetFormat, title: string) =>
    actions.push({ dateISO, format, assetFormat, title });
  const shortIdeas = [
    ['Focus track · chorus cut', 'Focus track · making-of clip'],
    ['Focus track · performance cut', 'Focus track · band story'],
    ['Album track spotlight', 'Fan reaction or live clip'],
    ['Standout lyric · Short', 'Standout track · artist introduction'],
    ['Album track spotlight', 'Rehearsal or studio clip'],
    ['Live session · performance cut', 'Live session · behind the scenes'],
  ];
  // The album launch video uses the artist's best format; after that, vary it.
  const focus = preferredFormats[0] ?? 'visualiser';
  const rest = Array.from(new Set<AssetFormat>([...preferredFormats, 'visualiser', 'lyric', 'performance']))
    .filter(format => format !== focus && (format === 'lyric' || format === 'visualiser' || format === 'performance'));
  const videoIdeas: { week: number; day: number; format: AssetFormat; title: string }[] = [
    { week: 2, day: 10, format: rest[0] ?? 'performance', title: 'Focus track' },
    { week: 4, day: 27, format: rest[2] ? rest[1] : focus, title: 'Standout album track' },
    // YouTube's advice is a full-length video every few weeks after release, so the last weeks get one too.
    { week: 6, day: 42, format: rest[2] ?? rest[1], title: 'Another album track' },
  ];
  for (let week = 1; week <= weeks; week++) {
    const start = addDays(albumDate, (week - 1) * 7 + 1);
    const end = addDays(start, 6);
    const existing = actions.filter(action => !action.single && action.dateISO >= start && action.dateISO <= end);
    const shorts = existing.filter(action => action.assetFormat === 'short');
    const ideas = shortIdeas[week - 1] ?? shortIdeas[shortIdeas.length - 1];
    const offsets = [2, 5, 0, 4];
    const occupied = new Set(shorts.map(action => action.dateISO));
    for (let added = shorts.length, i = 0; added < ideas.length && i < offsets.length; i++) {
      const date = addDays(start, offsets[i]);
      if (occupied.has(date)) continue;
      add(date, 'short', 'short', ideas[added]);
      added++;
    }
    if (!existing.some(action => action.assetFormat === 'community')) {
      add(addDays(start, 4), 'community', 'community', week === 1 ? 'Share the album playlist' : 'Album track spotlight · fan prompt');
    }
    const followUp = videoIdeas.find(idea => idea.week === week);
    if (followUp && !existing.some(action => action.format === 'video' || action.format === 'premiere')) {
      const title = `${followUp.title} · ${ASSET_FORMATS[followUp.format].single.toLowerCase()}`;
      add(addDays(albumDate, followUp.day), 'video', followUp.format, title);
    }
  }
}

export function buildUploadSchedule({
  plan, channelCtx, campaignStartDate, dive, audit, channelWarmUp, shippedReleases = {},
}: {
  /** Release-video format that actually went live, by lower-case track name. */
  shippedReleases?: Record<string, AssetFormat>;
  /** Channel was inactive when the coach started: build back with Shorts up to the first single. */
  channelWarmUp?: { from: string; today: string };
  plan: GeneratedPlan;
  channelCtx?: ChannelContext | null;
  campaignStartDate?: string;
  dive?: DeepDiveContext | null;
  audit?: ChannelAudit;
}) {
  const rollout = dive?.albumRollout;
  const campaignKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ranked = audit ? followUpFormatsForChannel(audit, dive)
    .filter(format => supportFormats[format.key] && format.examples[0]) : [];
  const repeat = ranked[0];
  const preferredFormats = ranked.map(format => supportFormats[format.key]);
  const profile = rollout && campaignKey(rollout.campaignName) === campaignKey(plan.campaignName) ? rollout : undefined;
  const album = plan.events.find(isAlbumRelease);
  const albumSchedule = profile ? buildAlbumSchedule(plan, profile, preferredFormats, shippedReleases) : null;
  const postAlbumWeeks = albumSchedule && profile ? profile.postAlbumWeeks : 6;
  const postAlbum = album ? {
    id: `post-album-${album.dateISO}`,
    date: addDays(album.dateISO, 1),
    end: addDays(album.dateISO, postAlbumWeeks * 7),
    weeks: postAlbumWeeks,
  } : undefined;
  let actions = plan.weeks.flatMap(week => week.actions);
  // Recover the originating milestone for plans saved before action sources were stored.
  if (!actions.length || actions.some(action => !action.dateISO || (!action.sourceKind && !action.custom))) {
    const custom = actions.filter(action => action.custom && action.dateISO);
    actions = [
      ...(generatePlanFromEvents(plan.events, plan.artist, channelCtx, campaignStartDate, plan.campaignName)
        ?.weeks.flatMap(week => week.actions) ?? []),
      ...custom,
    ];
  }

  const singles = plan.events.filter(isSingleRelease);
  const releaseDates = plan.events.filter(event => isSingleRelease(event) || isAlbumRelease(event))
    .map(event => event.dateISO).sort();
  const dated: DatedAction[] = albumSchedule ?? [
    ...singleSupport(singles, releaseDates, preferredFormats, shippedReleases),
    ...actions.flatMap(action => {
      if (!action.dateISO || (!action.custom && action.sourceKind === 'singleRelease' && action.format !== 'live')) return [];
      const assetFormat = scheduledAssetFormat(action);
      if (!action.custom && (action.format === 'video' || action.format === 'premiere')) {
        const sourceDate = addDays(action.dateISO, -action.day);
        const events = plan.events.filter(event => event.dateISO === sourceDate && event.kind === action.sourceKind);
        if (album && action.sourceKind === 'albumRelease' && action.day === 0 && sourceDate === album.dateISO) {
          const chosen = explicitVideoFormat(album.title) ?? preferredFormats[0] ?? 'visualiser';
          return [{ dateISO: action.dateISO, title: `Album focus track · ${ASSET_FORMATS[chosen].single.toLowerCase()}`,
            format: 'video' as const, assetFormat: chosen, purpose: 'launch' as const }];
        }
        // After an album, extendAlbumSchedule spaces these out over the six weeks.
        if (album && action.sourceKind === 'albumRelease' && action.day > 0 && Object.values(supportFormats).includes(assetFormat)) return [];
        // Optional video ideas from the old templates become campaign assets
        // only when the dated milestone actually asks for that format.
        const needsExplicitSlot = assetFormat === 'trailer' || assetFormat === 'commentary'
          || assetFormat === 'announcement' || assetFormat === 'recap';
        if (assetFormat === 'unconfirmed' || (needsExplicitSlot && !events.some(event =>
          scheduledAssetFormat({ format: 'video', title: event.title }) === assetFormat))) return [];
      }
      return [{ dateISO: action.dateISO, title: action.title, format: action.format, assetFormat }];
    }),
  ];
  if (album && !albumSchedule) extendAlbumSchedule(dated, album.dateISO, postAlbumWeeks, preferredFormats);
  // Every key single carries the full multi-format set: the release video
  // plus a lyric video and a visualiser, so each song has three ways in.
  for (const [single, name] of singles.flatMap(single => trackNames(single.title).map(name => [single, name] as const))) {
    const mine = (action: DatedAction) => action.single ? action.single.title === name && action.single.date === single.dateISO
      : action.title.toLowerCase().includes(name.toLowerCase());
    const next = releaseDates.find(release => release > single.dateISO);
    const isLaunch = (action: DatedAction) => mine(action) && (action.purpose === 'launch'
      || (!action.purpose && action.format === 'video' && action.dateISO === single.dateISO));
    const launch = dated.find(isLaunch)?.assetFormat;
    if (!launch) {
      dated.push({ dateISO: single.dateISO, format: 'video', assetFormat: 'musicVideo', purpose: 'launch', assumed: true,
        title: `${name} · music video`, single: { date: single.dateISO, title: name } });
    }
    // Top tier: every key single gets a music video, a lyric video and a visualiser.
    // Whichever went out first is the release video; the other two follow, 7 days apart.
    const followUps = (['musicVideo', 'lyric', 'visualiser'] as const).filter(format => (launch ?? 'musicVideo') !== format);
    followUps.forEach((format, index) => {
      if (dated.some(action => mine(action) && action.assetFormat === format && action.purpose !== 'launch')) return;
      // Each follow-up lands 7 days after the previous asset: release → +7 → +14. With another release close behind they sit
      // nearer together, so there are three clear days before it. YouTube's advice is to spread videos out, and the day before an album isn't.
      const room = next && next > addDays(single.dateISO, 2) ? (Date.parse(next) - Date.parse(single.dateISO)) / DAY_MS - 3 : Infinity;
      const step = room < 7 * followUps.length ? Math.max(1, Math.floor(room / followUps.length)) : 7;
      const day = addDays(single.dateISO, step * (index + 1));
      dated.push({ dateISO: day, format: 'video', assetFormat: format, purpose: 'follow-up',
        title: `${name} · ${ASSET_FORMATS[format].single.toLowerCase()}`, single: { date: single.dateISO, title: name } });
    });
  }
  // A trailer about two weeks before the album, which is YouTube's advice (pre-release-strategy). It moves a few days if another video is there.
  if (album && !dated.some(action => action.assetFormat === 'trailer')) {
    const videos = dated.filter(action => action.format === 'video' || action.format === 'premiere').map(action => Date.parse(action.dateISO));
    const clear = [14, 13, 12, 15, 11, 16, 10].map(days => addDays(album.dateISO, -days)).find(day => videos.every(other => Math.abs(other - Date.parse(day)) > DAY_MS));
    dated.push({ dateISO: clear ?? addDays(album.dateISO, -14), format: 'video', assetFormat: 'trailer', purpose: 'trailer', title: 'Album trailer' });
  }
  const firstSingle = [...singles].sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0];
  if (channelWarmUp && firstSingle && firstSingle.dateISO > channelWarmUp.today) {
    const stop = addDays(firstSingle.dateISO, -8);
    const floor = addDays(firstSingle.dateISO, -70);
    let day = channelWarmUp.from < floor ? floor : channelWarmUp.from;
    let step = 3;
    while (day <= stop) {
      dated.push({ dateISO: day, title: `Wake-up Short — rebuild the audience before ${firstSingle.title}`,
        format: 'short', assetFormat: 'short', purpose: 'short', single: { date: firstSingle.dateISO, title: firstSingle.title } });
      day = addDays(day, step);
      step = step === 3 ? 4 : 3;
    }
  }
  // The campaign starts two weeks before the first release (or with the channel
  // warm-up, if one was added). Older template items are not part of the targets.
  const firstRelease = releaseDates[0];
  if (firstRelease) {
    const floorDate = addDays(firstRelease, -14);
    for (let index = dated.length - 1; index >= 0; index--) {
      const action = dated[index];
      if (action.dateISO < floorDate && !action.title.startsWith('Wake-up Short')) dated.splice(index, 1);
    }
  }
  // Cadence: every campaign week carries exactly the weekly aim of Shorts and one
  // community post. Album week carries more: it's the week most people are looking. Release content counts toward the week; gaps are filled.
  const perWeek = profile?.weeklyShorts ?? 2, albumWeek = album ? Math.max(perWeek, profile?.albumWeekShorts ?? 4) : undefined;
  // The post that says the album's out is always there, on top of the week's own one.
  const isOutNow = (action: DatedAction) => !!album && action.assetFormat === 'community' && action.dateISO === album.dateISO;
  if (album && !dated.some(isOutNow)) dated.push({ dateISO: album.dateISO, format: 'community', assetFormat: 'community', title: 'Album out now and official playlist link' });
  if (dated.length) {
    const dates = dated.map(action => action.dateISO).sort();
    const last = dates[dates.length - 1], firstDay = dates[0];
    // Weeks run up to album day and on from the day after, the way the page shows them, so no week after release comes up short.
    const after = album && addDays(album.dateISO, 1);
    const first = after ? addDays(after, -7 * Math.ceil((Date.parse(after) - Date.parse(firstDay)) / (7 * DAY_MS))) : firstDay;
    const windows = Math.ceil((Date.parse(last) - Date.parse(first) + DAY_MS) / (7 * DAY_MS));
    const keepFirst = (action: DatedAction) => action.purpose === 'short' || action.purpose === 'teaser' ? 0 : action.title.startsWith('Wake-up') ? 1 : 2;
    for (let week = 0; week < windows; week++) {
      const start = addDays(first, week * 7);
      const end = addDays(start, 6);
      for (const [format, aim, offsets, title] of [
        ['short', perWeek, [1, 4, 6, 0, 2], 'Weekly Short · keep the channel moving'],
        ['community', 1, [3, 0, 5], 'Weekly community post'],
      ] as const) {
        const inWeek = dated.filter(action => action.assetFormat === format && !isOutNow(action) && action.dateISO >= start && action.dateISO <= end)
          .sort((a, b) => keepFirst(a) - keepFirst(b));
        // Too many: keep the release-linked ones, drop the rest.
        for (const extra of inWeek.slice(aim)) dated.splice(dated.indexOf(extra), 1);
        const taken = new Set(inWeek.slice(0, aim).map(action => action.dateISO));
        let have = Math.min(inWeek.length, aim);
        for (const offset of offsets) {
          if (have >= aim) break;
          const day = addDays(start, offset);
          if (taken.has(day) || day < firstDay || day > last) continue;
          dated.push({ dateISO: day, format: format === 'short' ? 'short' : 'community', assetFormat: format, title });
          taken.add(day);
          have++;
        }
      }
    }
  }
  // Album week is the seven days from release day, wherever the campaign's own weeks fall.
  if (album && albumWeek) {
    const shorts = dated.filter(action => action.assetFormat === 'short' && action.dateISO >= album.dateISO && action.dateISO <= addDays(album.dateISO, 6)).map(action => action.dateISO);
    for (const offset of [0, 2, 4, 6, 1, 3, 5]) {
      const day = addDays(album.dateISO, offset);
      if (shorts.length >= albumWeek) break;
      if (shorts.includes(day)) continue;
      dated.push({ dateISO: day, format: 'short', assetFormat: 'short', title: offset ? 'Album week · a clip from a different track' : 'Album out now' });
      shorts.push(day);
    }
  }
  dated.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const days = new Map<string, DatedAction[]>();
  for (const action of dated) {
    const existing = days.get(action.dateISO) ?? [];
    if (!existing.some(item => item.format === action.format && item.title === action.title)) {
      existing.push(action);
      days.set(action.dateISO, existing);
    }
  }
  const grouped = Array.from(days, ([date, items]) => ({ date, items }));
  const totals = summarizeUploads(grouped);
  const followUpReference = repeat ? {
    format: repeat.name, count: repeat.count, median: repeat.median, example: repeat.examples[0],
  } : undefined;
  return {
    days: grouped, totals, followUpReference,
    scope: { singleCount: singles.length, albumDate: album?.dateISO, postAlbum, shortsPerWeek: perWeek, albumWeekShorts: albumWeek,
      start: grouped[0]?.date, end: grouped[grouped.length - 1]?.date },
  };
}


export function upcomingUploadDays(days: UploadDay[], tracks: TrackRoadmap[], today: string): UploadDay[] {
  return days.flatMap(day => {
    if (day.date < today) return [];
    const items = day.items.filter(item => {
      const single = item.single;
      if (!single || !item.purpose) return true;
      const track = tracks.find(track => track.name === single.title && track.releaseDate === single.date);
      return !track?.actions.some(action => {
        const video = action.video;
        if (!video || action.scheduled || video.date > today) return false;
        if (item.purpose === 'launch' || item.purpose === 'follow-up') return action.role === item.purpose;
        if (item.purpose === 'teaser') return action.role === 'short' && video.date < single.date;
        return action.role === 'short' && video.date === day.date;
      });
    });
    return items.length ? [{ date: day.date, items }] : [];
  });
}
