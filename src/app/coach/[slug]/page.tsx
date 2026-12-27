import { readCampaign } from '@/lib/coach/readCampaign';
import { upcomingUploadDays, scheduleByTimeline } from '@/lib/coach/uploadSchedule';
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
import { normalizeChannelData, rawDelta } from '@/lib/youtube/normalizeChannelData';
import { loadDriveLibrary } from '@/lib/driveStore';
import { reclassifyFromPlan } from '@/lib/driveAssets';
import { mappingConfigFor, getCampaignConfig } from '@/lib/campaignConfig';
import CampaignWarRoom from '@/components/CampaignWarRoom';
import CoachLanding from '@/components/coach/CoachLanding';
import CoachTimelineEditor from '@/components/coach/CoachTimelineEditor';
import { askOn } from '@/lib/coach/ask';
import { forYouTube } from '@/lib/coach/forYouTube';
import { campaignLook } from '@/lib/coach/campaignLook';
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
  const sent = await searchParams;
  if (sent?.share === '1' || sent?.share === 'youtube' || sent?.partner === 'youtube-uk') {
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
  const classic = !partner && sp.share === undefined && (Array.isArray(sp.view) ? sp.view[0] : sp.view) === 'classic';
  // What people are sent: the same plan without our menus or anything that changes it.
  const share = Array.isArray(sp.share) ? sp.share[0] : sp.share;
  const shared = share === '1' || share === 'youtube';
  // Opened from a page we send to YouTube: the plan and how it's doing, without our notes.
  const outside = partner || share === 'youtube';
  const saved = await loadPlan(slug);
  if (!saved) notFound();
  const requestedMarket = Array.isArray(sp.market) ? sp.market[0] : sp.market;
  const labelWorkspace = getLabelWorkspace(requestedMarket);
  // A label campaign must never silently fall back to an internal workspace.
  if (slug.includes('--label-') && (!labelWorkspace || !slug.endsWith(`--${labelWorkspace.workspaceId}`))) notFound();
  if (!labelWorkspace && getLabelWorkspace(saved.market)) notFound();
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

  if (!classic) {
    const { artistConfig, model: ours, tracks, uploadSchedule, channelActivity, channelIdForAudit, channelPicture } = await readCampaign(saved);
    const model = outside ? forYouTube(ours) : ours;
    const upcomingDays = upcomingUploadDays(uploadSchedule.days, tracks, model.today);
    const look = await campaignLook([channelPicture, model.leading && `https://i.ytimg.com/vi/${model.leading.id}/mqdefault.jpg`].filter((url): url is string => !!url));

    return (
      <CoachLanding channelActivity={channelActivity} channel={{ handle: artistConfig?.channelHandle, id: channelIdForAudit }} scheduleScope={uploadSchedule.scope} scheduleTotals={uploadSchedule.days.length ? uploadSchedule.totals : undefined} followUpReference={outside ? undefined : uploadSchedule.followUpReference} timelineUploads={model.completed ? undefined : scheduleByTimeline(upcomingDays, model.timeline)} expectedAssets={outside ? undefined : scheduleByTimeline(uploadSchedule.days, model.timeline)} model={model} slug={saved.slug} readOnly={partner || shared} shared={shared} outside={outside} look={look} picture={channelPicture} ask={!partner && !shared && askOn()} market={labelWorkspace?.workspaceId ?? saved.market} timelineEditor={partner || shared ? undefined :
      <CoachTimelineEditor slug={saved.slug} artist={saved.artist} campaignName={saved.campaignName}
        timeline={saved.plan.events.map(e => `${e.dateISO} - ${e.title}`).join('\n') || saved.timelineText}
        channelCtx={saved.channelCtx} campaignStartDate={artistConfig?.campaignStartDate} market={saved.market} />
    } />
    );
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

  let recentUploads: RecentUpload[] = [];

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
      if (!snap && process.env.YOUTUBE_API_KEY) {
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
        const history = channelId ? await readHistory(channelId) : [];
        const nc = normalizeChannelData(snap, history);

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
