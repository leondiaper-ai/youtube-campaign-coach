import { generatePlanFromEvents, type ChannelContext, type ContentAction, type GeneratedPlan } from '../planEngine';
import { isAlbumRelease, isSingleRelease, trackName } from './roadmap';
import type { DeepDiveContext } from '../intelligence/types';

type DatedAction = Pick<ContentAction, 'title' | 'format'> & { dateISO: string };

function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function buildAlbumSchedule(plan: GeneratedPlan, rollout: NonNullable<DeepDiveContext['albumRollout']>): DatedAction[] | null {
  const album = plan.events.find(isAlbumRelease);
  const singles = plan.events.filter(event => isSingleRelease(event) && (!album || event.dateISO < album.dateISO));
  if (!album || !singles.length) return null;

  const actions: DatedAction[] = [];
  const add = (dateISO: string, format: DatedAction['format'], title: string) => actions.push({ dateISO, format, title });
  singles.forEach((single, index) => {
    const name = trackName(single.title);
    const next = singles[index + 1]?.dateISO ?? album.dateISO;
    const followUp = addDays(single.dateISO, rollout.singleFollowUpDays);
    add(single.dateISO, 'video', `Release visual for ${name}`);
    if (followUp < next) add(followUp, 'video', `Full-song follow-up for ${name} (confirm format and footage)`);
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
    const focus = week === 0 ? 'album focus track' : release ? trackName(release.title) : 'current focus track';
    const shortIdeas = [`Performance or visual clip from the ${focus}`, 'Band story or behind-the-scenes clip', 'Introduce another album track', 'Fan reactions or a live clip'];
    const shorts = week === 0 ? rollout.albumWeekShorts : rollout.weeklyShorts;
    for (let index = 0; index < shorts; index++) {
      const offset = Math.floor(index * 7 / shorts);
      add(addDays(start, offset), 'short', shortIdeas[index] ?? `Additional clip for the ${focus}`);
    }
    const promotion = plan.events.find(event => event.dateISO >= start && event.dateISO < end && /\b(?:presale|on sale|pre-order|announce)\b/i.test(event.title));
    add(week === 0 ? start : promotion?.dateISO ?? start, 'community', week === 0 ? 'Album out now and official playlist link' : promotion?.title ?? 'Band update, fan question or campaign reminder');
  }
  return actions;
}

export function buildUploadSchedule({
  plan, channelCtx, campaignStartDate, dive,
}: {
  plan: GeneratedPlan;
  channelCtx?: ChannelContext | null;
  campaignStartDate?: string;
  dive?: DeepDiveContext | null;
}) {
  const rollout = dive?.albumRollout;
  const campaignKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const albumSchedule = rollout && campaignKey(rollout.campaignName) === campaignKey(plan.campaignName)
    ? buildAlbumSchedule(plan, rollout)
    : null;
  let actions = plan.weeks.flatMap(week => week.actions);
  // Previously saved plans carry relative offsets, but several milestones can
  // share a week. Regenerate from the original events to recover the anchors.
  if (!actions.length || actions.some(action => !action.dateISO)) {
    actions = generatePlanFromEvents(
      plan.events, plan.artist, channelCtx, campaignStartDate, plan.campaignName,
    )?.weeks.flatMap(week => week.actions) ?? [];
  }

  const dated: DatedAction[] = albumSchedule
    ?? actions.flatMap(action => action.dateISO ? [{ dateISO: action.dateISO, title: action.title, format: action.format }] : []);
  dated.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const days = new Map<string, DatedAction[]>();
  for (const action of dated) {
    const existing = days.get(action.dateISO) ?? [];
    if (!existing.some(item => item.format === action.format && item.title === action.title)) {
      existing.push(action);
      days.set(action.dateISO, existing);
    }
  }
  return {
    days: Array.from(days, ([date, items]) => ({ date, items })),
    recommendations: dive?.recommendedCampaignArchitecture ?? [],
    deckUrl: dive?.deckUrl,
  };
}
