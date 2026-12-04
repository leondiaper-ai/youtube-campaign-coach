import { generatePlanFromEvents, type ChannelContext, type ContentAction, type GeneratedPlan } from '../planEngine';
import { followUpFormatsForChannel, isAlbumRelease, isSingleRelease, trackName } from './roadmap';
import { ASSET_FORMATS, explicitVideoFormat, scheduledAssetFormat, type AssetFormat } from './uploadFormats';
import type { TimelineItem } from './landingModel';
import type { ChannelAudit } from '../channelAudit';
import type { DeepDiveContext } from '../intelligence/types';

type DatedAction = Pick<ContentAction, 'title' | 'format'> & { dateISO: string; assetFormat: AssetFormat };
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

export type TimelineUploadGroup = { totals: ReturnType<typeof summarizeUploads>; weeks: UploadDay[][] };

export function scheduleByTimeline(days: UploadDay[], timeline: TimelineItem[]): Record<string, TimelineUploadGroup> {
  const milestones = timeline.filter(item => ['single', 'album', 'milestone'].includes(item.kind))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!milestones.length) return {};

  const releases = milestones.filter(item => item.kind === 'single' || item.kind === 'album');
  const anchors = releases.length ? releases : milestones;
  const grouped = new Map<string, UploadDay[]>();
  for (const day of days) {
    const exact = releases.find(item => item.date === day.date) ?? milestones.find(item => item.date === day.date);
    const next = anchors.find(item => item.date > day.date);
    const current = [...anchors].reverse().find(item => item.date <= day.date);
    const warmUp = next && day.date >= addDays(next.date, -7);
    const milestone = exact ?? (warmUp ? next : current ?? anchors[0]);
    const group = grouped.get(milestone.id) ?? [];
    group.push(day);
    grouped.set(milestone.id, group);
  }

  return Object.fromEntries(Array.from(grouped, ([id, days]) => {
    const weeks = new Map<number, UploadDay[]>();
    const firstDay = Date.parse(days[0].date);
    for (const day of days) {
      const week = Math.floor((Date.parse(day.date) - firstDay) / (7 * 86_400_000));
      const group = weeks.get(week) ?? [];
      group.push(day);
      weeks.set(week, group);
    }
    return [id, { totals: summarizeUploads(days), weeks: Array.from(weeks.values()) }];
  }));
}

function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function buildAlbumSchedule(plan: GeneratedPlan, rollout: NonNullable<DeepDiveContext['albumRollout']>, followUpFormat?: string): DatedAction[] | null {
  const album = plan.events.find(isAlbumRelease);
  const singles = plan.events.filter(event => isSingleRelease(event) && (!album || event.dateISO < album.dateISO));
  if (!album || !singles.length) return null;

  const actions: DatedAction[] = [];
  const add = (dateISO: string, format: DatedAction['format'], title: string, assetFormat = scheduledAssetFormat({ format, title })) =>
    actions.push({ dateISO, format, title, assetFormat });
  singles.forEach((single, index) => {
    const name = trackName(single.title);
    const next = singles[index + 1]?.dateISO ?? album.dateISO;
    const followUp = addDays(single.dateISO, rollout.singleFollowUpDays);
    const launchFormat = explicitVideoFormat(single.title);
    add(single.dateISO, 'video', `${name} · ${launchFormat ? ASSET_FORMATS[launchFormat].single.toLowerCase() : 'release video'}`, launchFormat ?? 'unconfirmed');
    if (followUp < next) add(followUp, 'video', `${name} · ${followUpFormat ?? 'full-song follow-up'}`, followUpFormat ? explicitVideoFormat(followUpFormat) : 'unconfirmed');
  });
  add(album.dateISO, 'video', 'Album-day focus track visual');
  for (const followUp of rollout.albumFollowUps) {
    add(addDays(album.dateISO, followUp.day), 'video', followUp.title);
  }

  // Align weeks to album day so launch week replaces the regular cadence.
  const warmUpStart = addDays(singles[0].dateISO, -7);
  const weeksBefore = Math.ceil((Date.parse(album.dateISO) - Date.parse(warmUpStart)) / (7 * 86400000));
  const releases = [...singles, album];
  for (let week = -weeksBefore; week < rollout.postAlbumWeeks; week++) {
    const start = addDays(album.dateISO, week * 7);
    const end = addDays(start, 7);
    const release = releases.find(event => event.dateISO >= start && event.dateISO < end)
      ?? releases.find(event => event.dateISO === end);
    const recentSingle = [...singles].reverse().find(event => event.dateISO < start);
    const focus = release && release !== album ? trackName(release.title)
      : week < 0 && recentSingle ? trackName(recentSingle.title) : 'Album focus track';
    const cut = followUpFormat === 'live performance' ? 'performance cut' : 'chorus cut';
    const shortIdeas = [`${focus} · ${cut}`, `${focus} · band story`, 'Album track spotlight', 'Live clip'];
    const shorts = week === 0 ? rollout.albumWeekShorts : rollout.weeklyShorts;
    for (let index = 0; index < shorts; index++) {
      const offset = Math.floor(index * 7 / shorts);
      add(addDays(start, offset), 'short', shortIdeas[index] ?? `Additional clip for the ${focus}`);
    }
    const promotion = plan.events.find(event => event.dateISO >= start && event.dateISO < end && /\b(?:presale|on sale|pre-order|announce)\b/i.test(event.title));
    add(week === 0 ? start : promotion?.dateISO ?? start, 'community', week === 0 ? 'Album out now and official playlist link' : promotion ? (promotion === release ? `${focus} · release announcement` : promotion.title) : `${focus} · fan post`);
  }
  return actions;
}

export function buildUploadSchedule({
  plan, channelCtx, campaignStartDate, dive, audit,
}: {
  plan: GeneratedPlan;
  channelCtx?: ChannelContext | null;
  campaignStartDate?: string;
  dive?: DeepDiveContext | null;
  audit?: ChannelAudit;
}) {
  const rollout = dive?.albumRollout;
  const campaignKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const repeat = audit && followUpFormatsForChannel(audit, dive)
    .find(format => format.key !== 'bts' && format.examples[0]);
  const followUpNames: Record<string, string> = {
    visualiser: 'visualiser follow-up', lyric: 'lyric video', live: 'live performance', acoustic: 'acoustic performance',
  };
  const albumSchedule = rollout && campaignKey(rollout.campaignName) === campaignKey(plan.campaignName)
    ? buildAlbumSchedule(plan, rollout, repeat && followUpNames[repeat.key])
    : null;
  let actions = plan.weeks.flatMap(week => week.actions);
  // Previously saved plans carry relative offsets, but several milestones can
  // share a week. Regenerate from the original events to recover the anchors.
  if (!actions.length || actions.some(action => !action.dateISO)) {
    actions = generatePlanFromEvents(
      plan.events, plan.artist, channelCtx, campaignStartDate, plan.campaignName,
    )?.weeks.flatMap(week => week.actions) ?? [];
  }

  const launchFormats = new Map<string, ReturnType<typeof explicitVideoFormat>>();
  for (const event of plan.events.filter(isSingleRelease)) {
    launchFormats.set(event.dateISO, launchFormats.has(event.dateISO) ? undefined : explicitVideoFormat(event.title));
  }
  const dated: DatedAction[] = albumSchedule ?? actions.flatMap(action => {
    if (!action.dateISO) return [];
    const format = scheduledAssetFormat(action);
    const launchFormat = action.day === 0 && (action.format === 'video' || action.format === 'premiere') && format === 'musicVideo'
      ? launchFormats.get(action.dateISO) : undefined;
    const title = launchFormat && launchFormat !== format
      ? action.title.replace(/^(Official Video|Premiere) — /, `${ASSET_FORMATS[launchFormat].single} — `)
      : action.title;
    return [{ dateISO: action.dateISO, title, format: action.format, assetFormat: launchFormat ?? format }];
  });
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
  return { days: grouped, totals, followUpReference };
}
