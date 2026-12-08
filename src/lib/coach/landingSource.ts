import type { RecentUpload } from '../artists';
import { getFormatMeta } from '../formatClassifier';
import type { GeneratedPlan } from '../planEngine';
import { normaliseName } from '../intelligence/deepDives/index';
import { coachUploadFormat, isReleaseVideo } from './assetFormat';
import { focusTrackName, isAlbumRelease, isPlaceholderName, isSingleRelease, key as trackKey, trackMention, trackNames, uploadTrack } from './roadmap';
import type { CoachEvidence, Decisions, RoadmapAction, TrackRoadmap } from './roadmap';
import type { CoachStatus } from './status';
import {
  exact, fullDate, releasePhase, shortDate,
  type CoverageMetric, type LandingAction, type LandingModel, type Phase, type SlotState,
  type TimelineItem, type TimelinePhase, type UploadRef,
} from './landingModel';

// Published decks that do not have a structured intelligence record yet.
const PUBLISHED_ARTIST_DECKS: Record<string, string> = {
  everythingbutthegirl: '/ebtg',
  flightfacilities: '/flightfacilities',
  manwomanchainsaw: '/mwc',
  nickelback: '/nickelback',
  odenfatzo: '/odenfatzo',
  sidepiece: '/sidepiece-can-i-ride',
  stevenwilson: '/stevenwilson',
  tomasmith: '/tomasmith',
};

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

export function buildLandingModel({ plan, status, tracks, evidence, decisions, artistName, projectName, incompleteSources = false, now = Date.now() }: {
  plan: GeneratedPlan;
  status: CoachStatus;
  tracks: TrackRoadmap[];
  evidence: CoachEvidence;
  decisions: Decisions;
  artistName: string;
  projectName: string;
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
  const sources = new Map(published.map(u => [u.id, u]));
  const assigned = new Set<string>();
  const milestoneIds = new Set<string>();
  const timeline: TimelineItem[] = [];
  const opportunities: { action: LandingAction; rank: number }[] = [];
  const metrics: CoverageMetric[] = [
    { id: 'release-videos', label: 'Release videos', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
    { id: 'follow-up-videos', label: 'Follow-up assets', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
    { id: 'release-shorts', label: 'Singles with Shorts', full: { observed: 0, target: 0 }, due: { observed: 0, target: 0 }, review: [], pending: 0, unverified: 0 },
  ];
  const [releases, followUps, shortsMetric] = metrics;
  let shortCount = 0;
  const latestSingle = tracks.flatMap(track => track.actions.flatMap(action =>
    action.role === 'launch' && action.video && !action.scheduled && refs.has(action.video.id)
      ? [{ id: track.id, date: refs.get(action.video.id)!.publishedAt }] : [],
  )).sort((a, b) => b.date.localeCompare(a.date))[0]?.id;
  const nextSingle = tracks.find(track => track.releaseDate > today)?.id;

  function suggest({ id, slotId, title, context, kind, from, to, related, source, legacy = [], reason, rank, linked = false, contextLabel, followUpWindow, verifyFrom = from }: {
    id: string; slotId: string; title: string; context: string; kind: Phase; from: string; to: string;
    source?: RoadmapAction; reason: string; related?: UploadRef; legacy?: string[]; rank: number; linked?: boolean; contextLabel?: string; followUpWindow?: string; verifyFrom?: string;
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
    const windowPassed = today > to;
    const timingLabel = followUpWindow
      ? fromFuture ? 'Coming up' : windowPassed ? 'Still worth doing' : 'Best time: now'
      : undefined;
    const spot = followUpWindow?.startsWith('7–14') ? 'days 7–14' : 'the first two weeks';
    const timing = followUpWindow
      ? windowPassed ? `Add another format so more fans discover the song. Best in ${spot} after release, and still worth doing now.`
        : fromFuture ? `Add another format so more fans discover the song. Best in ${spot} after release, from ${shortDate(from)}.`
          : `Add another format so more fans discover the song. Best in ${spot} after release, so post by ${shortDate(to)}.`
      : undefined;
    const coverageNote = needCheck ? 'No follow-up posted yet.' : undefined;
    const windowName = followUpWindow?.startsWith('7–14') ? 'The 7–14 day window' : 'The follow-up window';
    const timingLine = followUpWindow
      ? windowPassed ? `${windowName} closed on ${shortDate(to)}.${needCheck ? ' No follow-up found in tracked uploads.' : ''}`
        : fromFuture ? `${windowName} opens on ${shortDate(from)}.`
          : `${windowName} is open until ${shortDate(to)}.${needCheck ? ' No follow-up found in tracked uploads yet.' : ''}`
      : undefined;
    const explanation = linked
      ? 'A release video is linked. Publication is unverified.'
      : followUpWindow ? [timing, coverageNote].filter(Boolean).join(' ')
        : coverageNote ?? reason;
    const preferredDate = decision?.targetDate ?? (today > to ? today : to);
    const action: LandingAction = {
      id: decisionId, slotId, label: linked ? 'Linked release video' : title,
      context, contextLabel, timingLabel, timingLine, reason: explanation, state, unplannedState, window: windowLabel(from, to),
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

  // Allow a unique song-title match for editorial uploads outside the stricter
  // roadmap matcher. Timing alone does not identify which single a Short supports.
  const linkedIds = new Set(tracks.flatMap(track => track.actions.flatMap(action =>
    action.video && !action.scheduled ? [action.video.id] : [],
  )));
  const claimed = new Map<string, UploadRef[]>();
  for (const upload of campaignUploads) {
    if (linkedIds.has(upload.id)) continue;
    const day = upload.publishedAt.slice(0, 10);
    const matches = tracks.filter(track => track.name.trim().length >= 3 && !isPlaceholderName(track.name)
      && day >= shift(track.releaseDate, -21) && day <= shift(track.releaseDate, 120)
      && trackMention(upload.title, track.name));
    if (matches.length !== 1) continue;
    const track = matches[0];
    claimed.set(track.id, [...(claimed.get(track.id) ?? []), upload]);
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
    const groups = { 'warm-up': [] as UploadRef[], release: [] as UploadRef[], 'follow-up': [] as UploadRef[] };
    const matched = found.map(action => refs.get(action.video!.id)!);
    const uploads = [...matched, ...(claimed.get(track.id) ?? [])];
    for (const upload of uploads) {
      assigned.add(upload.id);
      groups[releasePhase(upload.publishedAt.slice(0, 10), actual)].push(upload);
    }
    for (const group of Object.values(groups)) {
      group.sort((a, b) => Number(b.id === launch?.id) - Number(a.id === launch?.id) || a.publishedAt.localeCompare(b.publishedAt));
    }
    const shorts = uploads.filter(upload => upload.shape === 'short').length;
    shortCount += shorts;
    const hasShorts = shorts > 0;
    const hasFollow = found.some(action => action.role === 'follow-up' && action.video!.date > actual);
    const followFormat = followSource && followSource.format !== 'followup'
      ? getFormatMeta(followSource.format as Parameters<typeof getFormatMeta>[0]).label.toLowerCase() : null;
    const followTitle = followFormat
      ? `Follow up with ${/^[aeiou]/i.test(followFormat) ? 'an' : 'a'} ${followFormat}`
      : 'Plan a follow-up video';
    const contextLabel = track.id === latestSingle ? 'Latest single' : track.id === nextSingle ? 'Next single' : undefined;
    const hero = !status.completed && !launch && heroSource ? suggest({
      id: heroSource.id, slotId: slot + '-video', title: 'Confirm the release video',
      context: track.name, contextLabel, kind: 'release', from: warmUp, to: track.releaseDate, verifyFrom: track.releaseDate, source: heroSource,
      linked: heroSource.scheduled, reason: upcoming ? 'Lock the main video and upload date.'
        : 'Confirm what went live and add the video if it is missing.',
      rank: daysSince >= 0 && daysSince <= 7 ? 94 : upcoming && daysSince >= -42 ? (daysSince >= -14 ? 90 : 42) : 0,
    }) : undefined;
    const follow = !status.completed && launch && !hasFollow && hasFollowWindow ? suggest({
      id: track.id + ':followup', legacy: followUpFormats.map(format => track.id + ':' + format),
      slotId: slot + '-follow-up', title: followTitle,
      context: track.name, contextLabel, kind: 'follow-up', from: followFrom, to: followTo, source: followSource, related: launch,
      followUpWindow: followTo === shift(actual, 14) ? '7–14 day follow-up window' : 'Follow-up window',
      reason: 'Give the single a second video to bring viewers back.',
      rank: daysSince >= 7 && daysSince <= 14 ? 100 : daysSince > 14 && daysSince <= 28 ? 65 : 0,
    }) : undefined;
    // One supporting Short is a useful starting point if no song-specific
    // Shorts are visible. A matched Short already gives the team material.
    const short = !status.completed && !hasShorts && shortSource && launch ? suggest({
      id: shortSource.id, slotId: slot + '-short', title: 'Cut a Short from the release video',
      context: track.name, contextLabel, kind: 'release', from: actual, to: shift(actual, 6), source: shortSource, related: launch,
      reason: 'Pick one strong moment from the release video and check the related-video setting in Studio.',
      rank: daysSince >= 0 && daysSince <= 6 ? 78 : 0,
    }) : undefined;

    count(releases, Boolean(launch), track.releaseDate <= today, hero);
    count(followUps, hasFollow, Boolean(launch) && followFrom <= today, follow, hasFollow || hasFollowWindow);
    count(shortsMetric, hasShorts, track.releaseDate <= today && Boolean(launch || hasShorts), short);

    const phases = [
      phase('warm-up', groups['warm-up']),
      phase('release', groups.release, hero ?? short),
      phase('follow-up', groups['follow-up'], follow),
    ];
    if (launch && !hasFollowWindow && !hasFollow && !status.completed) {
      phases[2].note = { state: 'not-applicable', label: 'The next release arrives before this suggested window.' };
    }
    timeline.push({
      id: slot, title: track.name, date: track.releaseDate, state: upcoming ? 'upcoming' : track.releaseDate === today ? 'today' : 'past',
      kind: 'single', phases, releaseAnchor: actual, releaseVideoId: launch?.id,
      note: launch && actual !== track.releaseDate ? `Release video published ${fullDate(actual)}.` : undefined,
    });
  }
  shortsMetric.observedNote = `${shortCount} song-associated Short${shortCount === 1 ? '' : 's'} observed`;

  for (const event of plan.events) {
    // A saved line for a song that already has its card (e.g. "Music Video Release") stays visible as a milestone.
    if (isSingleRelease(event) && trackNames(event.title).some(name =>
      tracks.some(track => track.name === name && track.releaseDate === event.dateISO))) continue;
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
    // The named focus track's official, lyric or visualiser uploads, unless the team linked one.
    const focus = album ? focusTrackName(event.title) : undefined;
    const focusUploads = focus ? campaignUploads.filter(upload => {
      const source = sources.get(upload.id);
      const day = upload.publishedAt.slice(0, 10);
      return source && !assigned.has(upload.id) && upload.shape === 'long'
        && ['omv', 'lyric', 'visualiser'].includes(coachUploadFormat(source)) && isReleaseVideo(source)
        && day >= shift(event.dateISO, -21) && day <= shift(event.dateISO, 28)
        && (uploadTrack(upload.title, plan.artist) === trackKey(focus) || trackMention(upload.title, focus));
    }).sort((a, b) => a.publishedAt.slice(0, 10).localeCompare(b.publishedAt.slice(0, 10))
      || Number(/music video/i.test(b.format)) - Number(/music video/i.test(a.format))
      || a.publishedAt.localeCompare(b.publishedAt)) : [];
    focusUploads.forEach(upload => assigned.add(upload.id));
    const lead = hasLinked ? linked : focusUploads[0];
    const albumAction = album && !status.completed && age >= -14 && age <= 14 ? suggest({
      id: `album:${event.dateISO}:${age < 0 ? 'prepare' : 'connect'}`, slotId: id + '-plan',
      title: age < 0 ? 'Prepare the album-week playlist' : 'Connect the album rollout',
      context: event.title, kind: releaseKind, from: shift(event.dateISO, -7), to: shift(event.dateISO, 14), verifyFrom: shift(event.dateISO, 15),
      related: lead, rank: 91,
      reason: 'Put the campaign videos in one playlist and confirm the featured video and related-video links with the team.',
    }) : undefined;
    let phases: TimelinePhase[] = hasLinked || albumAction ? [phase(album ? releaseKind : 'between', hasLinked ? [linked] : [], albumAction)] : [];
    let releaseAnchor: string | undefined;
    if (album && lead) {
      releaseAnchor = lead.publishedAt.slice(0, 10);
      const groups = { 'warm-up': [] as UploadRef[], release: [] as UploadRef[], 'follow-up': [] as UploadRef[] };
      for (const upload of [lead, ...focusUploads.filter(upload => upload.id !== lead.id)]) {
        groups[upload.id === lead.id ? 'release' : releasePhase(upload.publishedAt.slice(0, 10), releaseAnchor)].push(upload);
      }
      phases = (['warm-up', 'release', 'follow-up'] as const)
        .filter(stage => groups[stage].length || stage === 'release' || albumAction && stage === releaseKind)
        .map(stage => phase(stage, groups[stage], stage === releaseKind ? albumAction : undefined));
    }
    timeline.push({
      id, title: event.title, date: event.dateISO, kind: album ? 'album' : 'milestone',
      state: age < 0 ? 'upcoming' : age === 0 ? 'today' : 'past',
      phases, releaseAnchor, releaseVideoId: album ? lead?.id : undefined,
      unnamedFocus: album && !focus && !event.videoId ? true : undefined,
      note: event.videoId && !linked ? 'Team-linked video · publication unverified'
        : focus && lead && !hasLinked ? `Focus track “${focus}” · ${lead.format} published ${fullDate(lead.publishedAt)}.` : undefined,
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
  const preRelease = Boolean(nextItem && !reachedDate && !lastLaunch);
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
    : nextItem ? `${nextItem.title} is the next release. Its warm-up window is still ahead.` : 'Use the latest confirmed uploads to decide what needs support.';
  const nowPhase = currentPhase === 'between' && preRelease
    ? { ...phase('between'), label: 'Pre-release planning', guidance: 'Confirm the main video and release dates with the team before scheduling warm-up content.' }
    : currentPhase ? phase(currentPhase) : undefined;
  timeline.push({ id: 'campaign-now', title: 'You are here', date: today, kind: 'now', state: 'current',
    phases: nowPhase ? [nowPhase] : [], note: nowNote });

  // Place unmatched uploads by date for display only. Track coverage uses matched uploads.
  const anchors = timeline.filter(item => item.kind === 'single' || item.kind === 'album')
    .map(item => ({ item, date: item.releaseAnchor ?? item.date }))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(Boolean(b.item.releaseVideoId)) - Number(Boolean(a.item.releaseVideoId)));
  for (const upload of [...campaignUploads].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))) {
    if (assigned.has(upload.id) || !anchors.length) continue;
    const day = upload.publishedAt.slice(0, 10);
    const distance = (date: string) => Math.abs(Date.parse(day) - Date.parse(date));
    const nearest = anchors.reduce((best, candidate) =>
      distance(candidate.date) < distance(best.date) ? candidate : best);
    const { item, date } = nearest;
    const stage = releasePhase(day, date);
    const stages = ['warm-up', 'release', 'follow-up'] as const;
    if (item.phases.length < stages.length) {
      item.phases = stages.map(name => item.phases.find(part => part.phase === name) ?? phase(name));
    }
    const section = item.phases.find(part => part.phase === stage)!;
    (section.channelUploads ??= []).push(upload);
    assigned.add(upload.id);
  }

  // A campaign can have uploads before any release is added to the timeline.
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
      id: 'channel-uploads-' + first, title: 'Other uploads', date: first, end: last, kind: 'uploads', state: 'past',
      phases: [phase('between', group)],
      note: 'Add a release date to see these uploads in the rollout.',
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
  const weeklyTarget = decisions['campaign:shorts-target']?.shortsWeeklyTarget;
  if (!status.completed && (!start || start <= today)) {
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
    launch: launch && status.launchComparison ? { upload: launch, comparison: status.launchComparison } : null,
    fan: status.audience,
    coverage: !status.fresh ? 'Channel reading is unavailable or older than three days. Published cards show the last available evidence.'
      : !complete ? 'Partial channel coverage. Other artist or label uploads may exist.' : `Artist uploads reviewed through ${fullDate(catalogueThrough!)}. Check other channels and team files before commissioning.`,
    trackingComplete: Boolean(status.fresh && complete),
    channelHome: evidence.dive?.channelHomeUrl,
    deepDive: evidence.dive?.deckUrl ?? PUBLISHED_ARTIST_DECKS[normaliseName(artistName)],
  };
}
