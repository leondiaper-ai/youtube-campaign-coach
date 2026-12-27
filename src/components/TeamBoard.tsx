import { campaignLook } from '@/lib/coach/campaignLook';
import { sized } from '@/lib/deepdive/youtube';
import { behaviourRoster } from '@/lib/behaviourRoster';
import {
  ARTISTS, mergeArtistLists, deriveFromLive, isVirginOwned,
  type Artist, type ChannelState,
} from '@/lib/artists';
import { listCustomArtists } from '@/lib/artistStore';
import { readLiveSnap, readSyncMeta, readChannelMapping } from '@/lib/kvCache';
import { readHistories, channelDeltaSince } from '@/lib/snapshots';
import { campaignPerformanceFor } from '@/lib/intelligence/campaignWindow';
import {
  normalizeChannelData, rawDelta, computeWoW, toGrowthInput,
} from '@/lib/youtube/normalizeChannelData';
import {
  getYouTubeGrowthState, getCampaignSignal, getChannelHealth,
  type GrowthInput,
} from '@/lib/youtubeGrowthOS';
import { rankByMomentum } from '@/lib/videoMomentum';
import { commentDemand } from '@/lib/commentDemand';
import { bestFormatStack } from '@/lib/formatStack';
import { leadMoves } from '@/lib/channelMove';
import { resolveRowFormatSplit } from '@/lib/formatSplit';
import { readFormatDaysBatch } from '@/lib/formatHistory';
import { checkContentStructure, computeMultiformat } from '@/lib/contentStructure';
import { listEntries, type TeamWatcherEntry } from '@/lib/teamWatcherStore';
import ChannelHealthBoard, { type RowData } from '@/components/ChannelHealthBoard';
import TeamCampaignCards from '@/components/TeamCampaignCards';
import TeamBoardShell from '@/components/TeamBoardShell';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { SnapshotPlans } from '@/components/ShareSnapshot';
import AskBar from '@/components/ask/AskBar';
import { askOn } from '@/lib/coach/ask';
import { CHANNEL_IDEAS } from '@/lib/ask/ideas';
import type { CardData } from '@/components/CampaignDecisionCard';
import type { TeamCardData } from '@/components/TeamCampaignCards';
import { computeWeeklyWindows } from '@/lib/campaignWeeks';
import AddArtistModal, { AddArtistModalInline } from '@/components/AddArtistModal';

import type { Team } from '@/lib/teams';

const PAPER = '#FAF7F2';
const INK = '#0E0E0E';
const SOFT = '#F6F1E7';

function cadenceLine(uploads30d: number): string {
  if (uploads30d >= 10) return `Posting often: ${uploads30d} uploads in 30 days`;
  if (uploads30d >= 3) return `${uploads30d} uploads in 30 days`;
  if (uploads30d >= 1) return `Only ${uploads30d} upload${uploads30d === 1 ? '' : 's'} in 30 days`;
  return 'No recent uploads';
}

/* ── ONE BOARD, MANY TEAMS ──────────────────────────────────────────
   This was the Nordics page. It is now the board itself, and the team is
   an argument — which is the whole difference between adding Australia
   and adding the region after that.

   `linkPrefix` matters more than it looks: the row links have to stay
   inside the team's own space so somebody following one does not land on
   an internal page they were never given. */
export default async function TeamBoard({ team, linkPrefix, linkSuffix = '' }: {
  team: Team;
  linkPrefix: string;
  /** Carried onto every row link so the key survives a click. */
  linkSuffix?: string;
}) {
  /* The board answers "how are our channels doing". The planner is where a
     campaign actually gets built, and until now there was no route between
     them — a team would watch a channel go quiet with no way to act on it
     from the page telling them so. Resolved from the team rather than passed
     in, so every surface rendering this board gets the link for free. */
  const { MARKETS } = await import('@/lib/market');
  const boardMarket = Object.values(MARKETS).find((m) => m.teamSlug === team.slug) ?? null;
  const plannerHref = boardMarket ? `/coach?market=${boardMarket.id}` : '/coach';
  const weeklyHref = boardMarket
    ? `/weekly-pulse/${boardMarket.id}/campaign-briefing`
    : '/weekly-pulse/campaign-briefing';
  const [entries, syncMeta, custom] = await Promise.all([listEntries(team.slug), readSyncMeta(), listCustomArtists()]);
  const allArtists = mergeArtistLists(ARTISTS, custom);

  // Read each channel once for both tabs. Format history is a single cached
  // batch, matching the UK board without adding any YouTube API requests.
  const [snapEntries, formatDaysByChannel, histories] = await Promise.all([
    Promise.all(entries.map(async (entry) =>
      [entry.channelId, await readLiveSnap(entry.channelId)] as const)),
    readFormatDaysBatch(entries.map((entry) => entry.channelId)),
    readHistories(entries.map((entry) => entry.channelId)),
  ]);
  const snapsByChannel = new Map(snapEntries);

  // ── Build RowData for Channel Health table (ALL entries) ──────────────
  const rows: RowData[] = await Promise.all(
    entries.map(async (entry) => {
      const snap = snapsByChannel.get(entry.channelId) ?? null;
      const history = snap?.channelId ? histories.get(entry.channelId) ?? [] : [];
      const nc = normalizeChannelData(snap, history);

      const subs7Val = rawDelta(nc.subs7d);
      const views7Val = rawDelta(nc.views7d);
      const { deltaOver: deltaOverFn } = await import('@/lib/snapshots');
      const subs14Raw = deltaOverFn(history, 14, 'subs');
      const views14Raw = deltaOverFn(history, 14, 'views');
      const subsWoWResult = computeWoW(nc.subs7d, subs14Raw);
      const viewsWoWResult = computeWoW(nc.views7d, views14Raw);

      const derived = snap ? deriveFromLive(snap, {
        subs7Delta: subs7Val,
        views7Delta: views7Val,
      }) : null;
      const status: ChannelState = derived?.status ?? 'COLD';
      const { classifyArtist } = await import('@/lib/artists');
      const classification = classifyArtist(status, nc.cadence.uploads30d);

      return {
        slug: entry.artistSlug,
        name: entry.displayName,
        channelId: entry.channelId,
        isVirgin: true, // Team watcher shows all in managed view
        subs: nc.subs,
        subs7Delta: subs7Val,
        views7Delta: views7Val,
        subsWoW: subsWoWResult?.value ?? null,
        viewsWoW: viewsWoWResult?.value ?? null,
        uploads30d: nc.cadence.uploads30d,
        shorts30d: nc.cadence.shorts30d,
        status,
        classification,
        reason: derived?.reason ?? 'No cached data yet',
        subsSeries: nc.sparklineSubs30d,
        totalViews: nc.views,
        confidence: nc.confidence,
        healthNote: nc.healthNote,
        dataStatus: nc.dataStatus,
        dataStatusNote: nc.dataStatusNote,
        viewDataFreshness: nc.viewDataFreshness,
        movementConfidence: nc.movementConfidence,
        movementFreshness: nc.movementFreshness,
        lastKnownGoodViews7d: nc.lastKnownGood.views7d,
        lastKnownGoodSubs7d: nc.lastKnownGood.subs7d,
        lastKnownGoodDaysAgo: nc.lastKnownGood.daysAgo,
        bestAvailableSource: nc.bestAvailable.source,
        bestAvailableShouldUseInTopMovers: nc.bestAvailable.shouldUseInTopMovers,
        multiformat: snap?.recentUploads ? computeMultiformat(snap.recentUploads) : undefined,
        /* ── THE SAME THREE FIELDS THE CENTRAL BOARD BUILDS ──────────
           The All tab here IS ChannelHealthBoard, so the behaviour cards
           it renders were already written — they simply had no data on a
           team board, because these were only populated in growth/page.
           Every one reads from the snap that is already in hand, so a
           regional board costs no more than it did. */
        thumbnail: snap?.thumbnail ?? undefined,
        commentDemand: snap?.recentUploads ? commentDemand(snap.recentUploads) ?? undefined : undefined,
        formatStack: snap?.recentUploads
          ? bestFormatStack(snap.recentUploads, entry.displayName) ?? undefined
          : undefined,
        formatSplit: snap?.recentUploads
          ? resolveRowFormatSplit(
              snap.recentUploads,
              formatDaysByChannel.get(entry.channelId) ?? [],
              snap.views ?? null,
            ) ?? undefined
          : undefined,
      };
    }),
  );

  const moves = await leadMoves(rows, undefined, 'regional', row => snapsByChannel.get(row.channelId ?? ''));

  // ── Build rich CardData for pinned entries (Active Campaigns) ─────────
  const pinnedEntries = entries.filter((e) => e.pinnedAt != null);

  /* ── THE SAME CARD, THE SAME FIELDS ──────────────────────────────
     A team's pinned artist used to get a card built here with a
     narrower shape than the one the campaigns board draws. It now
     builds CardData — the real one — so the team reads the same
     figures, in the same order, with the same growth read.

     Two fields stay empty by honest default: `impact` needs a takeover
     date nobody has entered for a regional artist, and `priority` is
     ours. Everything else is computed from the same sources. */

  const campaignCards: TeamCardData[] = await Promise.all(
    pinnedEntries.map(async (entry) => {
      const snap = snapsByChannel.get(entry.channelId) ?? null;
      const history = snap?.channelId ? histories.get(entry.channelId) ?? [] : [];
      // A missing manual date must not remove the campaign panel. As on
      // the UK board, pinning supplies a tracking baseline; the shared
      // resolver can still identify an earlier observable campaign onset.
      const campaignStart = entry.campaignStartDate || entry.pinnedAt || entry.createdAt;
      /* Ranked by views added in the last week, exactly as the campaigns
         board does it, so a team's priority tiles and the central board
         never order the same channel differently. */
      const uploadsForRank = snap?.recentUploads ?? [];
      const shortIds = new Set(
        uploadsForRank.filter((u) => (u.durationSec ?? 0) <= 62).map((u) => u.id),
      );
      /* ── ONE RANKING PASS, THEN SPLIT BY FORMAT ──────────────────────
         This asked for the top THREE of everything and handed all three to
         the long-form row, so on a Shorts-heavy channel the Shorts took the
         slots and rendered as 16:9 centre-crops of a vertical frame — and on
         a long-form-heavy channel the Shorts row never appeared at all,
         which is what Amyl and The Sniffers showed on the Australia board.
         `shortIds` was already computed here and never used.

         The campaigns board solved this; the team board had not caught up.
         Ranking once and partitioning afterwards keeps the order identical
         and costs no extra reads — rankByMomentum applies its limit after
         scoring, so raising it changes how many come back, not the order. */
      const rankedAll = await rankByMomentum(
        uploadsForRank.map((u) => ({
          id: u.id, title: u.title, views: u.viewCount ?? 0, publishedAt: u.publishedAt,
        })),
        { windowDays: 7, limit: 24 },
      );
      const ranked = {
        ...rankedAll,
        items: rankedAll.items.filter((v) => !shortIds.has(v.id)).slice(0, 3),
      };
      const shortsRanked = rankedAll.items.filter((v) => shortIds.has(v.id)).slice(0, 4);
      const nc = normalizeChannelData(snap, history, campaignStart ? {
        campaignName: entry.campaignName || 'Tracking',
        campaignStartDate: campaignStart,
        isActive: true,
      } : null);

      const subs7Val = rawDelta(nc.subs7d);
      const views7Val = rawDelta(nc.views7d);

      const derived = snap ? deriveFromLive(snap, {
        subs7Delta: subs7Val,
        views7Delta: views7Val,
      }) : null;
      const currentStatus = derived?.status ?? 'COLD';

      // Match existing artist for phase/type
      const artist = allArtists.find((a) => a.slug === entry.artistSlug);

      const growthInput: GrowthInput = {
        ...toGrowthInput(nc, artist ?? { slug: entry.artistSlug, name: entry.displayName, phase: 'PRE' as const }),
        hasActiveCampaign: !!entry.campaignName,
        campaignName: entry.campaignName || undefined,
        lastUploadDaysAgo: nc.cadence.lastUploadDaysAgo ?? 60,
      };
      const gsResult = getYouTubeGrowthState(growthInput);
      const chHealth = getChannelHealth(gsResult.state, growthInput);
      const campSig = getCampaignSignal(growthInput);

      // Campaign period deltas
      let campaignDay: number | null = null;
      let campaignViewsDelta: number | null = null;
      let campaignSubsDelta: number | null = null;
      /* This list held `snap` all along and never read `recentUploads`,
         so every card showed a whole-channel delta under a Day-N header.
         The uploads were one property away. */
      const perf = campaignPerformanceFor({
        uploads: (snap?.recentUploads ?? []) as { publishedAt: string; viewCount?: number | null; durationSec?: number | null }[],
        statedAt: entry.campaignStartDate || null,
        statedBy: 'Team Watcher',
        baselineAt: campaignStart,
      });
      let campaignViews: number | null = null;
      let campaignAssets: number | null = null;
      if (campaignStart) {
        campaignDay = perf?.day ?? null;
        campaignViews = perf?.views ?? null;
        campaignAssets = perf?.assets ?? null;
        const cv = channelDeltaSince(history, campaignStart, 'views');
        const cs = channelDeltaSince(history, campaignStart, 'subs');
        campaignViewsDelta = cv?.delta ?? null;
        campaignSubsDelta = cs?.delta ?? null;
      }

      // Conversion metric
      const spk = (views7Val != null && views7Val > 0 && subs7Val != null)
        ? (subs7Val / views7Val) * 1000
        : null;

      /* ── WEEKLY PROGRESS AND TREND ──────────────────────────────
         Same windows the campaigns board uses, from the same helper,
         so a team's week 3 is our week 3. Absent when there is no
         tracking start, keeping channel movement separate from the
         resolved campaign-upload window. */
      const weeklyWindows = campaignStart
        ? computeWeeklyWindows(history, campaignStart)
        : [];

      const weeklyProgress = weeklyWindows.map((w) => ({
        week: w.week,
        views7d: w.views7d,
        subs7d: w.subs7d,
        channelHealth: chHealth,
        campaignSignal: campSig.label,
        status: w.status,
      }));

      let campaignWindow = null as CardData['campaignWindow'];
      let campaignTrend = null as CardData['campaignTrend'];

      if (campaignStart && campaignDay) {
        campaignWindow = {
          campaignName: entry.campaignName || 'Tracking',
          campaignDay,
          contentViews: perf?.views ?? null,
          channelViewsDelta: campaignViewsDelta,
          subsGained: campaignSubsDelta,
          contentMix: {
            uploads: perf?.assets ?? 0,
            shorts: perf?.shorts ?? 0,
            videos: perf?.longForm ?? 0,
          },
        };

        if (weeklyWindows.length >= 1) {
          const currentWeek = weeklyWindows[weeklyWindows.length - 1];
          const previousWeek = weeklyWindows.length >= 2
            ? weeklyWindows[weeklyWindows.length - 2]
            : { views7d: null, subs7d: null, week: 0 };
          const bestWeek = weeklyWindows.reduce((best, w) =>
            (w.views7d ?? 0) > (best.views7d ?? 0) ? w : best, weeklyWindows[0]);

          campaignTrend = {
            currentWeekViews: currentWeek.views7d,
            previousWeekViews: previousWeek.views7d,
            bestWeekViews: bestWeek.views7d,
            bestWeekNumber: bestWeek.week,
            totalChannelViews: campaignViewsDelta,
            totalChannelSubs: campaignSubsDelta,
            campaignViews: perf?.views ?? null,
            campaignAssets: perf?.assets ?? null,
          };
        }
      }

      return {
        slug: entry.artistSlug,
        name: entry.displayName,
        campaign: entry.campaignName || undefined,
        /* Non-null by the filter above; the type wants a string. */
        pinnedAt: entry.pinnedAt ?? new Date().toISOString(),
        priority: 'normal' as const,
        subs7Delta: subs7Val,
        views7Delta: views7Val,
        subs30Delta: rawDelta(nc.subs30d),
        views30Delta: rawDelta(nc.views30d),
        uploads30d: nc.cadence.uploads30d,
        shorts30d: nc.cadence.shorts30d,
        boardStatus: currentStatus,
        diagnosis: derived?.reason ?? 'Awaiting data',
        actions: [derived?.nextAction ?? 'Ship something this week'],
        cadenceLine: nc.cadence.cadenceLine,
        sparkline: nc.sparklineSubs30d,
        subs: nc.subs,
        views: nc.views,
        lastUploadDaysAgo: nc.cadence.lastUploadDaysAgo,
        /* The team's own notes, in the shape the card reads. */
        notes: entry.teamNotes.map((n) => ({
          id: n.id, text: n.text, createdAt: n.createdAt,
        })),
        /* Needs a takeover date nobody enters for a regional artist. */
        impact: null,
        campaignWindow,
        campaignTrend,
        weeklyProgress,
        channelHealth: chHealth,
        campaignSignal: campSig.signal,
        campaignSignalLabel: campSig.label,
        thumbnail: snap?.thumbnail ?? undefined,
        look: snap?.thumbnail ? await campaignLook([sized(snap.thumbnail, 400)]) : null,
        /* Same banner the campaigns board gives its cards — the channel's
           best recent upload, so a team's priority tiles are fronted by
           the work rather than by a stretched avatar. */
        heroImage: (() => {
          const ups = snap?.recentUploads ?? [];
          if (ups.length === 0) return undefined;
          const best = [...ups].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0))[0];
          return best?.id ? `https://i.ytimg.com/vi/${best.id}/hqdefault.jpg` : undefined;
        })(),
    /* Newest first, capped at three: the strip is a reminder of what is
           going out, not a catalogue. */
        /* Ranked by views added in the last week, exactly as the campaigns
           board does it, so a team's priority tiles and the central board
           never order the same channel differently. */
        recentVideos: ranked.items.map((v) => ({
          id: v.id,
          title: v.title,
          views: v.views,
          recentGain: v.recentGain,
          daysAgo: Math.max(0, Math.floor((Date.now() - Date.parse(v.publishedAt)) / 86400000)),
          isShort: shortIds.has(v.id),
        })),
        recentVideosNote: ranked.note,
        recentShorts: shortsRanked.map((v) => ({
          id: v.id,
          title: v.title,
          views: v.views,
          recentGain: v.recentGain,
          daysAgo: Math.max(0, Math.floor((Date.now() - Date.parse(v.publishedAt)) / 86400000)),
        })),
        structureWarning: snap?.recentUploads
          ? checkContentStructure(perf
              ? snap.recentUploads.filter((upload) =>
                  Date.parse(upload.publishedAt) >= Date.parse(perf.start.at))
              : snap.recentUploads)
          : null,
        confidence: nc.confidence,
        healthNote: nc.healthNote,
        dataStatus: nc.dataStatus,
        dataStatusNote: nc.dataStatusNote,
        viewDataFreshness: nc.viewDataFreshness,
        movementConfidence: nc.movementConfidence,
        movementFreshness: nc.movementFreshness,
        lastKnownGoodViews7d: nc.lastKnownGood.views7d,
        lastKnownGoodSubs7d: nc.lastKnownGood.subs7d,
        lastKnownGoodDaysAgo: nc.lastKnownGood.daysAgo,
        /* Carried for the board's own use, not the card's. */
        channelId: entry.channelId,
      };
    }),
  );

  const hasEntries = entries.length > 0;

  const header = (
    <PageTitle title={team.name.replace(/ — Campaign Board$/, '')} lede={team.blurb} aside={<div className="flex flex-col items-start sm:items-end gap-2">
      <span className="act"><AddArtistModal team={team.slug} regionTag={team.regionTag} /></span>
      {syncMeta && <span className="text-[13px] text-[#d6cfc0]">Updated {new Date(syncMeta.lastSyncAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
    </div>} />
  );

  if (!hasEntries) {
    return (
      <main className="min-h-screen bg-paper text-ink">
        <AppHeader workspace={team.name} nav={[
          { href: `/growth?market=${boardMarket?.id ?? 'uk'}`, label: 'Channel Health' },
          { href: `/campaigns?market=${boardMarket?.id ?? 'uk'}`, label: 'Active Campaigns' },
          { href: `/coach?market=${boardMarket?.id ?? 'uk'}`, label: 'Coach' },
          { href: '/teams', label: 'Workspaces' },
          { href: '/labels', label: 'Labels' },
          { href: '/resources', label: 'Resources' },
        ]} />
        <div className="max-w-[1180px] mx-auto px-6 pb-16">
          {header}
          <div className="text-center py-20">
            <h2 className="text-[24px] font-black mb-2">No artists yet</h2>
            <p className="text-[13px] text-[#5d574e] mb-6 max-w-[380px] mx-auto">
              Add your first artist to start monitoring channel health and
              campaign progress across the team.
            </p>
            <AddArtistModalInline team={team.slug} regionTag={team.regionTag} />
          </div>
        </div>
      </main>
    );
  }

  /* ── TWO TABS, AND THE BEHAVIOUR VIEW BEHIND THEM ──────────────────
     The shell owns the page from here down, including the header —
     opening a channel's behaviour replaces the whole board, the way it
     does on ours, rather than hanging a full-width chart underneath a
     board the reader has stopped looking at. */
  return (
    <SnapshotPlans url={linkSuffix.startsWith('?k=') && askOn() ? `/growth/ask?team=${team.slug}&k=${linkSuffix.slice(3)}` : null}>
    <TeamBoardShell
      teamName={team.name}
      marketId={boardMarket?.id ?? "uk"}
      header={header}
      /* ─── TOOLS ──────────────────────────────────────────────────────
         These two were unlabelled buttons in the header, sitting beside
         "+ Add Artist" as if they were the same kind of thing. They are
         not: Add Artist changes this board, while these two build a
         separate document for somebody else to read. Nothing on the
         button said so, and nothing said what either one produces, so
         the only way to find out was to click and leave the board.

         Given a tab of their own they can carry the sentence that makes
         them legible. */
      toolsTab={
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            {
              href: plannerHref,
              title: 'Content Planner',
              line: 'Add your release timeline and get a YouTube plan back — what to publish, and when.',
            },
            {
              href: weeklyHref,
              title: 'Priority Campaigns',
              line: 'A live page for YouTube, kept up to date, covering every campaign this team has pinned as a priority.',
            },
          ].map((t) => (
            <a
              key={t.href}
              href={t.href}
              className="block no-underline rounded-card border border-line bg-white p-5 hover:shadow-card transition-shadow"
            >
              <div className="font-black text-[17px] leading-tight text-ink">{t.title}</div>
              <p className="text-[13px] text-[#5d574e] leading-relaxed mt-2">{t.line}</p>
              <div className="text-[13px] font-bold text-[#5d574e] mt-4">
                Open &rarr;
              </div>
            </a>
          ))}
        </div>
      }
      allCount={rows.length}
      priorityCount={campaignCards.length}
      rail={behaviourRoster(rows).map((c) => ({
        slug: c.slug,
        name: c.name,
        thumbnail: c.thumbnail,
        status: c.status,
      }))}
      allTab={
        <ChannelHealthBoard ask={linkSuffix.startsWith('?k=') && askOn() && <AskBar slim title="Ask about your channels" ideas={CHANNEL_IDEAS} url={`/growth/ask?team=${team.slug}&k=${linkSuffix.slice(3)}`} />} behaviourBase={`${linkPrefix}${linkSuffix}`}
          rows={rows}
          moves={moves}
          linkPrefix={linkPrefix}
          linkSuffix={linkSuffix}
          rosterMode="regional"
          removable
          team={team.slug}
          pinnedChannelIds={pinnedEntries.map((e) => e.channelId)}
        />
      }
      priorityTab={
        <TeamCampaignCards cards={campaignCards} team={team.slug} />
      }
      emptyPriority={
        <div className="text-center py-16">
          <p className="text-[13px] text-[#5d574e]">Nothing pinned yet.</p>
        </div>
      }
    />
    </SnapshotPlans>
  );
}
