import { buildUploadSchedule, upcomingUploadDays, scheduleByTimeline } from '@/lib/coach/uploadSchedule';
import { resolveArtistIdentity } from '@/lib/artistIdentity';
import { palayeLabelUploads } from '@/lib/coach/palayeSources';
import { YOUTUBE_UK_ROSTER } from '@/lib/youtubeUkRoster';
import { listPartnerSlugs } from '@/lib/youtubeUkPartnerStore';
import { getAllArtists } from '@/lib/marketScope';
import { notFound } from 'next/navigation';
import { getLabelWorkspace, normaliseLabelArtist } from '@/lib/labels';
import { loadPlan } from '@/lib/planStore';
import { readLiveSnapByHandle, readChannelMapping } from '@/lib/kvCache';
import { readHistory } from '@/lib/snapshots';
import { ARTISTS, mergeArtistLists } from '@/lib/artists';
import { listCustomArtists } from '@/lib/artistStore';
import { watcherActivity, type WatcherActivity } from '@/lib/publishingActivity';
import { normalizeChannelData, rawDelta } from '@/lib/youtube/normalizeChannelData';
import { loadDriveLibrary } from '@/lib/driveStore';
import { reclassifyFromPlan } from '@/lib/driveAssets';
import { mappingConfigFor, getCampaignConfig } from '@/lib/campaignConfig';
import CampaignWarRoom from '@/components/CampaignWarRoom';
import CoachLanding from '@/components/coach/CoachLanding';
import CoachTimelineEditor from '@/components/coach/CoachTimelineEditor';
import { loadCoachEvidence, readDecisions } from '@/lib/coach/evidence';
import { buildRoadmap } from '@/lib/coach/roadmap';
import { explicitVideoFormat } from '@/lib/coach/uploadFormats';
import { buildCoachStatus } from '@/lib/coach/status';
import { buildLandingModel } from '@/lib/coach/landingSource';
import { campaignLook } from '@/lib/coach/campaignLook';
import { sized } from '@/lib/deepdive/youtube';
import { readVideoSeriesMany } from '@/lib/videoSnapshots';
import type { RecentUpload } from '@/lib/artists';

// Short window while the planner is in active development — drops stale HTML
// fast on each deploy. Move back to 600 (or on-demand revalidation) once stable.
export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const saved = await loadPlan(slug);
  if (!saved) return { title: 'Campaign Not Found' };
  // A shared link says who it's for and what it is, and none of the plan itself.
  if ((await searchParams)?.share === '1') {
    const title = `${saved.artist} on YouTube`, description = 'What’s next, what to make and when.';
    return { title: { absolute: title }, description, robots: { index: false }, openGraph: { title, description }, twitter: { title, description } };
  }
  return {
    title: `${saved.artist} — ${saved.campaignName}`,
    description: saved.plan.strategy.priority,
  };
}

export default async function CampaignPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  /* ── rollback without a redeploy ──────────────────────────────────
     The previous war-room view stays reachable at ?view=classic. If the
     new layout misbehaves on a live campaign, the fix is a URL, not a
     revert — and the old view keeps working from the same data. */
  const sp = (await searchParams) ?? {};
  const partner = sp.partner === 'youtube-uk';
  const classic = !partner && (Array.isArray(sp.view) ? sp.view[0] : sp.view) === 'classic';
  // What people are sent: the same plan without our menus or anything that changes it.
  const shared = (Array.isArray(sp.share) ? sp.share[0] : sp.share) === '1';
  const saved = await loadPlan(slug);
  if (!saved) notFound();
  const requestedMarket = Array.isArray(sp.market) ? sp.market[0] : sp.market;
  const labelWorkspace = getLabelWorkspace(requestedMarket);
  // A label campaign must never silently fall back to an internal workspace.
  if (slug.includes('--label-') && (!labelWorkspace || !slug.endsWith(`--${labelWorkspace.workspaceId}`))) notFound();
  if (labelWorkspace && !labelWorkspace.roster.some(name => normaliseLabelArtist(name) === normaliseLabelArtist(saved.artist))) {
    // Dynamic label roster membership is handled separately; never treat an unknown campaign as public.
    const { getAllArtists } = await import('@/lib/marketScope');
    const artists = await getAllArtists();
    if (!artists.some(a => normaliseLabelArtist(a.name) === normaliseLabelArtist(saved.artist) && a.markets?.includes(labelWorkspace.workspaceId))) notFound();
  }
  if (partner) {
    const [artists, extras] = await Promise.all([getAllArtists(), listPartnerSlugs().catch(() => [] as string[])]);
    const norm = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const allowed = new Set([...YOUTUBE_UK_ROSTER.map(r => norm(r.name)), ...artists.filter(a => extras.includes(a.slug)).map(a => norm(a.name))]);
    if (!allowed.has(norm(saved.artist))) notFound();
  }

  // Try to fetch live channel data
  let liveChannel: {
    subs?: number;
    views?: number;
    uploads30d?: number;
    shorts30d?: number;
    lastUploadDaysAgo?: number;
    views7Delta?: number | null;
    subs7Delta?: number | null;
  } | null = null;

  let channelActivity: WatcherActivity | undefined;
  let recentUploads: RecentUpload[] = [];
  /* Hoisted so the channel audit can use the same reading the war room
     does, rather than taking a second, possibly different one. */
  let channelIdForAudit: string | null = null;
  let dataAtForAudit: string | null = null;
  let channelPicture: string | null = null;

  // Find the artist's channel handle
  const custom = await listCustomArtists();
  const allArtists = mergeArtistLists(ARTISTS, custom);
  // Campaign slugs are not artist slugs (e.g. tom-a-smith-the-golden-gates).
  // Resolve punctuation and spacing consistently with the Watcher roster.
  const artistConfig = resolveArtistIdentity(allArtists, saved.artist);

  if (artistConfig?.channelHandle) {
    try {
      let snap = await readLiveSnapByHandle(artistConfig.channelHandle);

      // ── Channel auto-heal ────────────────────────────────────────────
      // If no cached snap exists, the channel mapping may be broken or
      // missing. Attempt a one-time resolve + cache so the page self-heals
      // without manual intervention. This costs one YouTube API call per
      // broken channel, per ISR window (60s), and writes the correct
      // mapping so future loads are free.
      if (classic && !snap && process.env.YOUTUBE_API_KEY) {
        try {
          const { fetchChannelSnapLite } = await import('@/lib/youtube');
          const { writeChannelMapping, writeLiveSnap } = await import('@/lib/kvCache');
          const { safeMergeSnap } = await import('@/lib/youtube/normalizeChannelData');
          const fresh = await fetchChannelSnapLite(artistConfig.channelHandle);
          if (fresh && !fresh.error && fresh.channelId) {
            const existing = await (await import('@/lib/kvCache')).readLiveSnap(fresh.channelId);
            const merged = safeMergeSnap(existing, fresh);
            await writeLiveSnap(fresh.channelId, merged);
            await writeChannelMapping(artistConfig.channelHandle, fresh.channelId);
            // Re-read through the normal path so channelId is available below
            snap = await readLiveSnapByHandle(artistConfig.channelHandle);
          }
        } catch {
          // Auto-heal is best-effort — page still works without it
        }
      }

      if (snap) {
        const channelId = await readChannelMapping(artistConfig.channelHandle);
        channelIdForAudit = channelId ?? snap.channelId ?? null;
        dataAtForAudit = snap.cachedAt ?? null;
        channelPicture = snap.thumbnail ? sized(snap.thumbnail, 400) : null;
        const history = classic && channelId ? await readHistory(channelId) : [];
        const nc = normalizeChannelData(snap, history);
        channelActivity = watcherActivity(snap, nc.cadence);

        liveChannel = {
          subs: nc.subs ?? undefined,
          views: nc.views ?? undefined,
          uploads30d: nc.cadence.uploads30d || undefined,
          shorts30d: nc.cadence.shorts30d || undefined,
          lastUploadDaysAgo: nc.cadence.lastUploadDaysAgo ?? undefined,
          views7Delta: rawDelta(nc.views7d),
          subs7Delta: rawDelta(nc.subs7d),
        };

        // Pass recent uploads for execution matching
        recentUploads = snap.recentUploads ?? [];
      }
    } catch {
      // Live data is optional — page works without it
    }
  }

  // Combine artist-channel evidence with verified Sumerian uploads by video ID.
  const palayeLabelVideos = saved.artist.toLowerCase() === 'palaye royale'
    ? await palayeLabelUploads() : [];
  if (palayeLabelVideos.length) {
    const byId = new Map(recentUploads.map(v => [v.id, v]));
    for (const v of palayeLabelVideos) byId.set(v.id, v);
    recentUploads = Array.from(byId.values());
  }

  // Load scanned Google Drive asset library + per-campaign tuning (optional —
  // page works without either). Both are looked up by slug, no hardcoding.
  const rawDriveLibrary = await loadDriveLibrary(saved.slug).catch(() => null);
  const driveConfig = mappingConfigFor(saved.slug);
  // Plan-aware reclassification: upgrade "other" assets when their name matches
  // a plan milestone. Bridges the gap between files named by song title and the
  // production-keyword classifier. Safe when library or plan is null.
  const driveLibrary = rawDriveLibrary
    ? reclassifyFromPlan(rawDriveLibrary, saved.plan, driveConfig)
    : null;
  // A folder URL attached at runtime (saved to KV via the in-app control) wins
  // over the baked-in config, so any campaign can connect its own folder.
  const driveFolderUrl = driveLibrary?.folderUrl || getCampaignConfig(saved.slug)?.driveFolderUrl;

  if (!classic) {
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

    const model = buildLandingModel({
      plan: saved.plan, status, tracks, evidence, decisions, now,
      incompleteSources: saved.artist.toLowerCase() === 'palaye royale' && palayeLabelVideos.length === 0,
      artistName: saved.artist,
      projectName: saved.campaignName || saved.plan.campaignName || 'Campaign',
    });

    const upcomingDays = upcomingUploadDays(uploadSchedule.days, tracks, model.today);
    const postAlbum = uploadSchedule.scope.postAlbum;
    if (postAlbum && !model.completed) {
      model.timeline.push({
        ...postAlbum, title: 'Post-album rollout', kind: 'post-album',
        state: model.today < postAlbum.date ? 'upcoming' : model.today <= postAlbum.end ? 'current' : 'past',
        phases: [],
      });
      model.timeline.sort((a, b) => a.date.localeCompare(b.date));
    }

    const look = await campaignLook([channelPicture, model.leading && `https://i.ytimg.com/vi/${model.leading.id}/mqdefault.jpg`].filter((url): url is string => !!url));

    return (
      <CoachLanding channelActivity={channelActivity} channel={{ handle: artistConfig?.channelHandle, id: channelIdForAudit }} scheduleScope={uploadSchedule.scope} scheduleTotals={uploadSchedule.days.length ? uploadSchedule.totals : undefined} followUpReference={uploadSchedule.followUpReference} timelineUploads={model.completed ? undefined : scheduleByTimeline(upcomingDays, model.timeline)} expectedAssets={scheduleByTimeline(uploadSchedule.days, model.timeline)} model={model} slug={saved.slug} readOnly={partner || shared} shared={shared} look={look} picture={channelPicture} market={labelWorkspace?.workspaceId ?? saved.market} timelineEditor={
      <CoachTimelineEditor slug={saved.slug} artist={saved.artist} campaignName={saved.campaignName}
        timeline={saved.plan.events.map(e => `${e.dateISO} - ${e.title}`).join('\n') || saved.timelineText}
        channelCtx={saved.channelCtx} campaignStartDate={artistConfig?.campaignStartDate} market={saved.market} />
    } />
    );
  }

  return (
    <CampaignWarRoom
      plan={saved.plan}
      slug={saved.slug}
      artistName={saved.artist}
      timelineText={saved.timelineText}
      channelCtx={saved.channelCtx}
      campaignStartDate={artistConfig?.campaignStartDate}
      driveLibrary={driveLibrary}
      driveConfig={driveConfig}
      driveFolderUrl={driveFolderUrl}
      recentUploads={recentUploads}
      liveChannel={liveChannel}
    />
  );
}
