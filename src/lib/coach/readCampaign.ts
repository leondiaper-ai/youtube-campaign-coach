import type { RecentUpload } from '@/lib/artists';
import { ARTISTS, mergeArtistLists } from '@/lib/artists';
import { resolveArtistIdentity } from '@/lib/artistIdentity';
import { listCustomArtists } from '@/lib/artistStore';
import { mappingConfigFor } from '@/lib/campaignConfig';
import { sized } from '@/lib/deepdive/youtube';
import { reclassifyFromPlan } from '@/lib/driveAssets';
import { loadDriveLibrary } from '@/lib/driveStore';
import { readChannelMapping, readLiveSnapByHandle } from '@/lib/kvCache';
import type { SavedPlan } from '@/lib/planStore';
import { watcherActivity, type WatcherActivity } from '@/lib/publishingActivity';
import { readVideoSeriesMany } from '@/lib/videoSnapshots';
import { normalizeChannelData } from '@/lib/youtube/normalizeChannelData';
import { loadCoachEvidence, readDecisions } from './evidence';
import { buildLandingModel } from './landingSource';
import { palayeLabelUploads } from './palayeSources';
import { withPremieres } from './premiere';
import { buildRoadmap } from './roadmap';
import { buildCoachStatus } from './status';
import { explicitVideoFormat } from './uploadFormats';
import { buildUploadSchedule } from './uploadSchedule';

/** Everything a campaign page knows, worked out once. The page draws it and Ask answers from it, so they can't disagree. */
export async function readCampaign(saved: SavedPlan) {
  // Campaign slugs aren't artist slugs, so the artist is matched by name.
  const artistConfig = resolveArtistIdentity(mergeArtistLists(ARTISTS, await listCustomArtists()), saved.artist);
  let channelActivity: WatcherActivity | undefined, recentUploads: RecentUpload[] = [];
  let channelIdForAudit: string | null = null, dataAtForAudit: string | null = null, channelPicture: string | null = null, subs: number | null = null;
  if (artistConfig?.channelHandle) try {
    const snap = await readLiveSnapByHandle(artistConfig.channelHandle);
    if (snap) {
      channelIdForAudit = await readChannelMapping(artistConfig.channelHandle) ?? snap.channelId ?? null;
      dataAtForAudit = snap.cachedAt ?? null;
      subs = snap.subs ?? null;
      channelPicture = snap.thumbnail ? sized(snap.thumbnail, 400) : null;
      channelActivity = watcherActivity(snap, normalizeChannelData(snap, []).cadence);
      recentUploads = snap.recentUploads ?? [];
    }
  } catch { /* the plan still reads without live figures */ }

  // Videos on the label's channel count for this campaign too.
  const palayeLabelVideos = saved.artist.toLowerCase() === 'palaye royale' ? await palayeLabelUploads() : [];
  if (palayeLabelVideos.length) recentUploads = Array.from(new Map([...recentUploads, ...palayeLabelVideos].map(v => [v.id, v])).values());

  const rawDriveLibrary = await loadDriveLibrary(saved.slug).catch(() => null);
  const driveLibrary = rawDriveLibrary ? reclassifyFromPlan(rawDriveLibrary, saved.plan, mappingConfigFor(saved.slug)) : null;

  const [evidence, decisions] = await Promise.all([
    loadCoachEvidence({
      slug: artistConfig?.slug ?? saved.slug,
      name: saved.artist,
      channelId: channelIdForAudit ?? undefined,
      uploads: recentUploads,
      dataAt: dataAtForAudit,
    }),
    readDecisions(saved.slug),
  ]);

  const now = Date.now();
  const tracks = buildRoadmap(saved.plan, evidence, now, driveLibrary);

  /* Only the videos the roadmap matched. Nothing speculative. */
  const matchedIds = tracks.flatMap(t => t.actions.filter(a => a.role === 'launch').map(a => a.video?.id)).filter((x): x is string => !!x);
  const series = matchedIds.length ? Object.fromEntries(await readVideoSeriesMany(Array.from(new Set(matchedIds))).catch(() => new Map())) : {};

  // What each single actually launched with, so targets follow reality.
  const shippedReleases = Object.fromEntries(tracks.flatMap(track => {
    const video = track.actions.find(action => action.role === 'launch' && action.video && !action.scheduled)?.video;
    const format = video ? explicitVideoFormat(video.title) : undefined;
    return format ? [[track.name.toLowerCase(), format] as const] : [];
  }));
  const uploadSchedule = buildUploadSchedule({
    shippedReleases,
    plan: saved.plan, channelCtx: saved.channelCtx, campaignStartDate: artistConfig?.campaignStartDate, dive: evidence.dive, audit: evidence.audit,
    channelWarmUp: channelActivity?.status === 'INACTIVE' ? (() => {
      const today = new Date(now).toISOString().slice(0, 10);
      const started = saved.createdAt?.slice(0, 10);
      return { from: started && started < today ? started : today, today };
    })() : undefined,
  });

  const status = buildCoachStatus({
    plan: saved.plan,
    evidence,
    tracks,
    now,
    campaignStartDate: artistConfig?.campaignStartDate,
    series,
    postAlbumEnd: uploadSchedule.scope.postAlbum?.end,
  });

  const built = buildLandingModel({
    plan: saved.plan, status, tracks, evidence, decisions, now,
    incompleteSources: saved.artist.toLowerCase() === 'palaye royale' && palayeLabelVideos.length === 0,
    artistName: saved.artist,
    projectName: saved.campaignName || saved.plan.campaignName || 'Campaign',
  });

  // Read off the latest channel check only: an older one could miss a Premiere that's been set since.
  const checked = dataAtForAudit?.slice(0, 10) ?? null;
  const model = withPremieres(built, { uploads: recentUploads, now, subs, checked,
    sure: built.trackingComplete && !!checked && now - Date.parse(checked) < 2 * 86_400_000 });

  const postAlbum = uploadSchedule.scope.postAlbum;
  if (postAlbum && !model.completed) {
    model.timeline.push({
      ...postAlbum, title: 'Post-album rollout', kind: 'post-album',
      state: model.today < postAlbum.date ? 'upcoming' : model.today <= postAlbum.end ? 'current' : 'past',
      phases: [],
    });
    model.timeline.sort((a, b) => a.date.localeCompare(b.date));
  }

  return { artistConfig, model, tracks, evidence, uploadSchedule, channelActivity, channelIdForAudit, channelPicture };
}
