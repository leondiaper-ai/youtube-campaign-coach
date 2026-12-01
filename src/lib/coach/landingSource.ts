import type { RecentUpload } from '../artists';
import { getFormatMeta } from '../formatClassifier';
import type { GeneratedPlan } from '../planEngine';
import { channelDeltaSince, type ChannelSnapshot } from '../snapshots';
import { rawDelta, type NormalizedChannel } from '../youtube/normalizeChannelData';
import { coachUploadFormat } from './assetFormat';
import { isAlbumRelease, isSingleRelease } from './roadmap';
import type { CoachEvidence, Decisions, RoadmapAction, TrackRoadmap } from './roadmap';
import type { CoachStatus } from './status';
import {
  compact, exact, fullDate, shortDate,
  type CoverageMetric, type LandingAction, type LandingModel, type Phase, type SlotState,
  type TimelineItem, type TimelinePhase, type UploadRef,
} from './landingModel';

const DAY = 86_400_000;
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const windowLabel = (from: string, to: string) => from === to ? fullDate(to)
  : `${from.slice(0, 4) === to.slice(0, 4) ? shortDate(from) : fullDate(from)} – ${fullDate(to)}`;

const GUIDANCE: Record<Phase, { body: string; href: string }> = {
  'warm-up': { body: 'Introduce the song with a short preview when there is a hook and a date worth sharing.', href: 'https://artists.youtube/resources/pre-release-strategy/' },
  release: { body: 'Give the release one clear destination. A music video, lyric video or performance can do that job.', href: 'https://artists.youtube/resources/release-strategy/' },
  'follow-up': { body: 'Use a different format if it adds something to the song and the team has the material.', href: 'https://artists.youtube/resources/post-release-strategy/' },
  between: { body: 'Keep the current song easy to find. Reuse a strong clip or update the playlist while the next release is being prepared.', href: 'https://artists.youtube/resources/post-release-strategy/' },
};

const signed = (value: number) => (value > 0 ? '+' : '') + compact(value);
function movementLabel(delta: NormalizedChannel['views7d'], fallback: string, prefix?: string): string {
  const value = rawDelta(delta);
  if (value == null || !delta) return fallback;
  const movement = `${signed(value)} in ${delta.daysCovered}d`;
  return prefix ? `${prefix} · ${movement}` : movement;
}
const followUpFormats = ['followup', 'lyric', 'visualiser', 'live', 'acoustic', 'bts'];

function refFor(u: RecentUpload): UploadRef {
  const format = coachUploadFormat(u);
  return {
    id: u.id, title: u.title, publishedAt: u.publishedAt, views: u.viewCount ?? null,
    shape: format === 'short' ? 'short' : 'long',
    format: format === 'longform' ? 'Video' : getFormatMeta(format).label,
  };
}

function phase(phase: Phase, uploads: UploadRef[] = [], action?: LandingAction): TimelinePhase {
  return { phase, uploads, action, guidance: GUIDANCE[phase].body };
}

export function buildLandingModel({ plan, status, tracks, evidence, decisions, artistName, projectName, channel, incompleteSources = false, now = Date.now() }: {
  plan: GeneratedPlan;
  status: CoachStatus;
  tracks: TrackRoadmap[];
  evidence: CoachEvidence;
  decisions: Decisions;
  artistName: string;
  projectName: string;
  channel?: { stats: Pick<NormalizedChannel, 'subs' | 'views' | 'subs7d' | 'views7d' | 'cadence' | 'dataFetchedAt'>; history: ChannelSnapshot[] };
  incompleteSources?: boolean;
  now?: number;
}): LandingModel {
  const today = new Date(now).toISOString().slice(0, 10);
  const start = status.metrics?.start.slice(0, 10);
  const complete = evidence.audit.catalogue?.complete && !incompleteSources;
  const catalogueThrough = evidence.audit.catalogue?.fetchedAt.slice(0, 10);
  const verifiedThrough = (date: string) => Boolean(status.fresh && complete && catalogueThrough && catalogueThrough >= date && catalogueThrough <= today);
  const published = Array.from(new Map(evidence.uploads.filter(u =>
    !u.isCollab && u.live !== 'upcoming' && Date.parse(u.publishedAt) <= now
  ).map(u => [u.id, u])).values()).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const campaignUploads = start ? published.filter(u => u.publishedAt.slice(0, 10) >= start).map(refFor) : [];
  // Keep channel context available before a campaign has published anything.
  const historical = start && start > today ? published.slice(0, 6).map(refFor) : [];
  const refs = new Map(campaignUploads.map(u => [u.id, u]));
  const assigned = new Set<string>();
  const milestoneIds = new Set<string>();
  const timeline: TimelineItem[] = [];
  const opportunities: { action: LandingAction; rank: number }[] = [];
  const metrics: CoverageMetric[] = [
    { id: 'release-videos', label: 'Release videos', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
    { id: 'follow-up-videos', label: 'Follow-up videos', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
    { id: 'release-shorts', label: 'Singles with Shorts', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
  ];
  const [releases, followUps, shortsMetric] = metrics;
  let shortCount = 0;

  function suggest({ id, slotId, title, context, kind, from, to, related, source, legacy = [], reason, rank, linked = false, check, verifyFrom = from }: {
    id: string; slotId: string; title: string; context: string; kind: Phase; from: string; to: string;
    source?: RoadmapAction; reason: string; related?: UploadRef; legacy?: string[]; rank: number; linked?: boolean; check?: string; verifyFrom?: string;
  }): LandingAction {
    const decisionId = [id, ...legacy].find(key => decisions[key]) ?? id;
    const decision = decisions[decisionId];
    const inPlan = decision?.status === 'planned' || decision?.status === 'ready';
    const fromFuture = from > today;
    const needCheck = today >= verifyFrom && !verifiedThrough(to < today ? to : today) && !linked;
    const unplannedState: SlotState = linked ? 'unverified' : fromFuture ? 'future'
      : needCheck ? 'unverified' : today > to ? 'overdue' : 'due';
    const state: SlotState = decision?.status === 'dismissed' ? 'not-applicable'
      : decision?.status === 'done' ? 'done' : inPlan ? 'planned' : unplannedState;
    const explanation = linked
      ? 'A video is linked in the saved plan. Confirm its publication or scheduled visibility in Studio.'
      : needCheck ? 'Check the artist and label channels, plus team files, for an existing asset. If there is an opening, ' + reason.charAt(0).toLowerCase() + reason.slice(1)
      : reason;
    const preferredDate = decision?.targetDate ?? (today > to ? today : to);
    const action: LandingAction = {
      id: decisionId, slotId, label: linked ? 'Check the linked release video' : needCheck ? check ?? title : title,
      context, reason: explanation, state, unplannedState, window: windowLabel(from, to),
      targetDate: preferredDate, inPlan, canPlan: !linked && !['done', 'not-applicable'].includes(state),
      related, file: source?.available, videoId: linked ? source?.video?.id : undefined,
      evidence: [
        { heading: 'Campaign reading', body: related ? `${related.format} published ${fullDate(related.publishedAt)}${related.views == null ? '' : ` · ${exact(related.views)} lifetime views`}.`
          : fromFuture ? `Saved campaign date ${fullDate(to)}.` : 'This slot is based on the saved timeline and the YouTube uploads Coach could check.' },
        ...(source?.basis && !linked ? [{ heading: 'Format choice', body: `${source.reason} ${source.basis}` }] : []),
        { heading: 'Timing', body: 'This is a flexible planning window. The team can adjust it to the release and the material available.' },
        { heading: 'YouTube guidance', ...GUIDANCE[kind] },
      ],
    };
    if (rank > 0 && !['done', 'not-applicable'].includes(state)) opportunities.push({ action, rank });
    return action;
  }

  function count(metric: CoverageMetric, observed: boolean, due: boolean, action?: LandingAction, applicable = true) {
    if (!applicable || action?.state === 'not-applicable') return;
    metric.full.target++;
    if (observed) metric.full.observed++;
    if (due) {
      metric.due.target++;
      if (observed) metric.due.observed++;
      if (action) {
        if (action.state === 'unverified') metric.unverified++;
        if (action.state === 'planned' || action.state === 'done') metric.pending++;
        if (['due', 'overdue', 'unverified'].includes(action.state)) metric.review.push(action);
      }
    }
  }

  for (const track of tracks) {
    const slot = 'release-' + track.id;
    const found = track.actions.filter(a => a.video && !a.scheduled && refs.has(a.video.id));
    const launchAction = found.find(a => a.role === 'launch');
    const launch = launchAction?.video ? refs.get(launchAction.video.id) : undefined;
    const actual = launch?.publishedAt.slice(0, 10) ?? track.releaseDate;
    const upcoming = track.releaseDate > today;
    const daysSince = (Date.parse(today) - Date.parse(actual)) / DAY;
    const warmUp = shift(track.releaseDate, -7);
    const nextRelease = tracks.find(t => t.releaseDate > track.releaseDate)?.releaseDate;
    const followFrom = shift(actual, 7);
    const followTo = nextRelease && nextRelease <= shift(actual, 14) ? shift(nextRelease, -1) : shift(actual, 14);
    const hasFollowWindow = followTo >= followFrom;
    const actions = track.actions.filter(a => !a.video || a.scheduled);
    const heroSource = actions.find(a => a.format === 'hero' || a.scheduled);
    const followSource = actions.find(a => followUpFormats.includes(a.format));
    const shortSource = actions.find(a => a.format === 'short');
    const groups = { pre: [] as UploadRef[], release: [] as UploadRef[], follow: [] as UploadRef[], extra: [] as UploadRef[] };
    const trackShorts = found.filter(a => a.role === 'short');
    shortCount += trackShorts.length;
    for (const a of found) {
      const upload = refs.get(a.video!.id)!;
      assigned.add(upload.id);
      const at = upload.publishedAt.slice(0, 10);
      if (a.role === 'short') {
        const group = at < actual ? groups.pre : at < followFrom ? groups.release : groups.follow;
        group.push(upload);
      } else if (a.role === 'launch') groups.release.unshift(upload);
      else if (a.role === 'follow-up') groups.follow.unshift(upload);
      else groups.extra.push(upload);
    }
    const hasFollow = found.some(a => a.role === 'follow-up');
    const presentFormats = new Set(found.map(a => a.format.split(':')[0]));
    const examples = [
      !presentFormats.has('live') && !presentFormats.has('acoustic') ? 'a performance' : null,
      !presentFormats.has('bts') ? 'a making-of video' : null,
      !presentFormats.has('visualiser') ? 'a visualiser' : null,
    ].filter(Boolean).slice(0, 2);
    const knownFollowFormat = followSource && followSource.format !== 'followup';
    const followFormat = knownFollowFormat ? getFormatMeta(followSource.format as Parameters<typeof getFormatMeta>[0]).label.toLowerCase() : null;
    const followReason = followFormat
      ? `Review existing material for a ${followFormat} that gives fans another way into the song.`
      : `Look for one distinct version the team can make from available material${examples.length ? `, such as ${examples.join(' or ')}` : ''}.`;
    const hero = !status.completed && !launch && heroSource ? suggest({
      id: heroSource.id, slotId: slot + '-video', title: 'Confirm the release video', check: 'Check whether the release video went live',
      context: track.name, kind: 'release', from: warmUp, to: track.releaseDate, verifyFrom: track.releaseDate, source: heroSource,
      linked: heroSource.scheduled, reason: upcoming ? 'Confirm the main video and its upload date with the team. If a music video is unavailable, consider a lyric video or performance.'
        : 'Confirm what went live. If the song still needs a destination, agree the most practical video with the team.',
      rank: daysSince >= 0 && daysSince <= 7 ? 94 : upcoming && daysSince >= -42 ? (daysSince >= -14 ? 90 : 42) : 0,
    }) : undefined;
    const follow = !status.completed && launch && !hasFollow && hasFollowWindow ? suggest({
      id: track.id + ':followup', legacy: followUpFormats.map(format => track.id + ':' + format),
      slotId: slot + '-follow-up', title: today < followFrom || today > followTo ? 'Follow-up video' : 'Choose one follow-up video', check: 'Check for a follow-up video',
      context: track.name, kind: 'follow-up', from: followFrom, to: followTo, source: followSource, related: launch,
      reason: today > followTo ? 'The suggested window has passed. Revisit this only if the song is still a priority.' : followReason,
      rank: daysSince >= 7 && daysSince <= 14 ? 100 : daysSince > 14 && daysSince <= 28 ? 65 : 0,
    }) : undefined;
    // One supporting Short is a useful starting point if no song-specific
    // Shorts are visible. A matched Short already gives the team material.
    const short = !status.completed && !trackShorts.length && shortSource && launch ? suggest({
      id: shortSource.id, slotId: slot + '-short', title: 'Shorts support', check: 'Check for Shorts that support the song',
      context: track.name, kind: 'release', from: actual, to: shift(actual, 6), source: shortSource, related: launch,
      reason: 'Pick one strong moment from the release video and check the related-video setting in Studio.',
      rank: daysSince >= 0 && daysSince <= 6 ? 78 : 0,
    }) : undefined;

    count(releases, Boolean(launch), track.releaseDate <= today, hero);
    count(followUps, hasFollow, Boolean(launch) && followFrom <= today, follow, hasFollow || hasFollowWindow);
    count(shortsMetric, Boolean(trackShorts.length), track.releaseDate <= today && Boolean(launch || trackShorts.length), short);

    const phases: TimelinePhase[] = [];
    if (groups.pre.length || (upcoming && daysSince >= -7)) phases.push(phase('warm-up', groups.pre));
    phases.push(phase('release', groups.release, hero ?? short));
    if (groups.follow.length || follow) phases.push(phase('follow-up', groups.follow, follow));
    if (launch && !hasFollowWindow && !hasFollow && !status.completed) phases.push({
      ...phase('follow-up'), note: { state: 'not-applicable', label: 'The next release arrives before this suggested window.' },
    });
    if (groups.extra.length) phases.push({
      ...phase('between', groups.extra), label: 'Other release coverage',
      guidance: 'Editorial coverage can add context around the release.',
    });
    timeline.push({
      id: slot, title: track.name, date: track.releaseDate, state: upcoming ? 'upcoming' : track.releaseDate === today ? 'today' : 'past',
      kind: 'single', phases,
      note: launch && actual !== track.releaseDate ? `Release video published ${fullDate(actual)}.` : undefined,
    });
  }
  shortsMetric.observedNote = `${shortCount} song-associated Short${shortCount === 1 ? '' : 's'} observed`;

  for (const event of plan.events) {
    if (isSingleRelease(event)) continue;
    const album = isAlbumRelease(event);
    const linked = event.videoId ? refs.get(event.videoId) : undefined;
    const key = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const id = `${album ? 'album' : 'milestone'}-${event.dateISO}-${key}`;
    if (milestoneIds.has(id)) continue;
    milestoneIds.add(id);
    const age = (Date.parse(today) - Date.parse(event.dateISO)) / DAY;
    const hasLinked = linked && !assigned.has(linked.id);
    if (hasLinked) assigned.add(linked.id);
    const releaseKind = age >= 7 ? 'follow-up' : 'release';
    const albumAction = album && !status.completed && age >= -14 && age <= 14 ? suggest({
      id: `album:${event.dateISO}:${age < 0 ? 'prepare' : 'connect'}`, slotId: id + '-plan',
      title: age < 0 ? 'Prepare the album-week playlist' : 'Connect the album rollout',
      context: event.title, kind: releaseKind, from: shift(event.dateISO, -7), to: shift(event.dateISO, 14), verifyFrom: shift(event.dateISO, 15),
      related: linked, rank: 91,
      reason: 'Put the campaign videos in one playlist and confirm the featured video and related-video links with the team.',
    }) : undefined;
    timeline.push({
      id, title: event.title, date: event.dateISO, kind: album ? 'album' : 'milestone',
      state: age < 0 ? 'upcoming' : age === 0 ? 'today' : 'past',
      phases: hasLinked || albumAction ? [phase(album ? releaseKind : 'between', hasLinked ? [linked] : [], albumAction)] : [],
      note: event.videoId && !linked ? 'Team-linked video · publication unverified' : undefined,
    });
  }

  const nextItem = timeline.filter(item => item.state === 'upcoming' && (item.kind === 'single' || item.kind === 'album'))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const newest = tracks.map(t => t.actions.find(a => a.role === 'launch')?.video?.date)
    .filter((d): d is string => !!d).sort().pop();
  const albumDate = timeline.filter(item => item.kind === 'album' && item.date <= today).map(item => item.date).sort().pop();
  const reachedDate = timeline.filter(item => (item.kind === 'single' || item.kind === 'album') && item.date <= today).map(item => item.date).sort().pop();
  const lastLaunch = [newest, albumDate].filter((d): d is string => !!d).sort().pop();
  const launchAge = lastLaunch ? (Date.parse(today) - Date.parse(lastLaunch)) / DAY : null;
  const preRelease = Boolean(nextItem && !reachedDate && !lastLaunch && !campaignUploads.length);
  const nextAge = nextItem ? (Date.parse(nextItem.date) - Date.parse(today)) / DAY : null;
  const currentPhase: Phase | null = status.completed ? null
    : (reachedDate && today <= shift(reachedDate, 6)) || (launchAge != null && launchAge <= 6) ? 'release'
    : nextAge != null && nextAge <= 7 ? 'warm-up'
    : launchAge != null && launchAge <= 14 ? 'follow-up' : 'between';
  const currentRelease = newest ? tracks.find(t => t.actions.some(a => a.role === 'launch' && a.video?.date === newest)) : undefined;
  const nowNote = status.completed ? 'The rollout dates have passed. Published results continue to update.'
    : currentPhase === 'warm-up' && nextItem ? `Prepare for ${nextItem.title} on ${fullDate(nextItem.date)}.`
    : currentPhase === 'follow-up' && currentRelease ? `${currentRelease.name} is in its follow-up window.`
    : currentPhase === 'release' && currentRelease ? `${currentRelease.name} is in its release week.`
    : currentPhase === 'release' ? 'The scheduled release week is here. Check the main video in the timeline.'
    : nextItem && campaignUploads.length ? `${campaignUploads.length} ${campaignUploads.length === 1 ? 'upload' : 'uploads'} in the campaign window. Next release is ${nextItem.title} on ${fullDate(nextItem.date)}.`
    : nextItem ? `${nextItem.title} is the next release. Its warm-up window is still ahead.` : 'Use the latest confirmed uploads to decide what needs support.';
  const nowPhase = currentPhase === 'between' && preRelease
    ? { ...phase('between'), label: 'Pre-release planning', guidance: 'Confirm the main video and release dates with the team before scheduling warm-up content.' }
    : currentPhase ? phase(currentPhase) : undefined;
  timeline.push({ id: 'campaign-now', title: 'You are here', date: today, kind: 'now', state: 'current',
    phases: nowPhase ? [nowPhase] : [], note: nowNote });

  // Leave ambiguous uploads in the period where they happened.
  const boundaries = [...timeline].sort((a, b) => a.date.localeCompare(b.date));
  const unmatched = new Map<string, UploadRef[]>();
  for (const upload of campaignUploads) {
    if (assigned.has(upload.id)) continue;
    const day = upload.publishedAt.slice(0, 10);
    const next = boundaries.find(item => item.date > day)?.id ?? 'latest';
    unmatched.set(next, [...(unmatched.get(next) ?? []), upload]);
  }
  for (const group of Array.from(unmatched.values())) {
    group.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
    const first = group[0].publishedAt.slice(0, 10);
    const last = group[group.length - 1].publishedAt.slice(0, 10);
    timeline.push({
      id: 'channel-uploads-' + first, title: 'Other campaign-window uploads', date: first, end: last, kind: 'uploads', state: 'past',
      phases: [phase('between', group)],
      note: 'The release association is unverified.',
    });
  }
  timeline.sort((a, b) => a.date.localeCompare(b.date) || Number(a.kind === 'now') - Number(b.kind === 'now'));

  const metricsStart = status.metrics?.start ? fullDate(status.metrics.start) : 'Start date pending';
  const figures: LandingModel['figures'] = [];
  if (status.metrics) {
    figures.push({ value: status.metrics.views == null ? '—' : exact(status.metrics.views), label: 'Campaign views',
      period: start && start > today ? `Campaign starts ${metricsStart}` : `Upload lifetime views · since ${metricsStart}` });
    figures.push({ value: exact(status.metrics.assets), label: 'Campaign assets', period: `${status.metrics.shorts} Shorts · ${status.metrics.longform} long-form` });
  }
  const snapshot: LandingModel['channel'] = channel ? {
    observedAt: channel.stats.dataFetchedAt,
    figures: [
      { label: 'Subscribers', value: channel.stats.subs == null ? '—' : compact(channel.stats.subs),
        period: movementLabel(channel.stats.subs7d, 'Channel total') },
      { label: 'Channel views', value: channel.stats.views == null ? '—' : compact(channel.stats.views),
        period: movementLabel(channel.stats.views7d, 'Lifetime views', 'Lifetime') },
      { label: 'Uploads · last 30 days', value: exact(channel.stats.cadence.uploads30d),
        period: `${exact(channel.stats.cadence.shorts30d)} Shorts · ${exact(channel.stats.cadence.videos30d)} long-form` },
    ],
    growth: [],
  } : null;
  if (snapshot && channel && start && start <= today) {
    const history = channel.history.filter(item => item.ts <= today);
    for (const [field, label] of [['views', 'channel views'], ['subs', 'subscribers']] as const) {
      const change = channelDeltaSince(history, start, field);
      if (!change || change.daysCovered < 1 || change.baselineDate < start) continue;
      snapshot.growth.push(`${signed(change.delta)} ${label} · ${windowLabel(change.baselineDate, change.last.ts)}`);
    }
  }
  const weeklyTarget = decisions['campaign:shorts-target']?.shortsWeeklyTarget;
  if (!status.completed && (!start || start <= today) && (!snapshot || weeklyTarget)) {
    figures.push({ value: evidence.audit.dataAt || status.shortsRead.count ? exact(status.shortsRead.count) : '—', label: 'Channel Shorts · last 28 days',
      period: weeklyTarget ? `Saved team target · ${weeklyTarget * 4} in 28 days` : evidence.audit.dataAt || status.shortsRead.count ? `${status.shortsRead.weekly}/week observed` : 'Channel reading unavailable' });
  }
  const activeMetrics = status.completed ? [] : metrics.filter(metric => metric.full.target > 0);
  const hasReviews = activeMetrics.some(metric => metric.review.length);
  const actions = opportunities.sort((a, b) => b.rank - a.rank).slice(0, 2).map(o => o.action);
  const leading = [...campaignUploads].filter(u => u.views != null)
    .sort((a, b) => b.views! - a.views!)[0] ?? null;
  const launch = status.launchComparison && status.launchVideoId && refs.get(status.launchVideoId);
  return {
    completed: Boolean(status.completed), artist: artistName, project: projectName, today, phase: currentPhase,
    health: status.completed ? 'Rollout complete' : hasReviews ? 'Support to review' : preRelease ? 'Pre-release' : !status.fresh ? 'Coverage to verify' : 'Rollout in progress',
    healthDetail: nowNote,
    nextMoment: nextItem ? { name: nextItem.title, date: nextItem.date, kind: nextItem.kind === 'album' ? 'album' : 'single', id: nextItem.id } : null,
    actions, metrics: activeMetrics, figures, timeline, assets: campaignUploads, historical, leading,
    channel: snapshot, campaignStartsOn: start && start > today ? start : null,
    launch: launch && status.launchComparison ? { upload: launch, comparison: status.launchComparison } : null,
    fan: status.audience,
    coverage: !status.fresh ? 'Channel reading is unavailable or older than three days. Published cards show the last available evidence.'
      : !complete ? 'Partial channel coverage. Other artist or label uploads may exist.' : `Artist uploads reviewed through ${fullDate(catalogueThrough!)}. Check other channels and team files before commissioning.`,
    deepDive: evidence.dive?.deckUrl ?? undefined,
  };
}
