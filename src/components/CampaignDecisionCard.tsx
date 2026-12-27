'use client';

/* ═══════════════════════════════════════════════════════════════════
   THE CAMPAIGN CARD, AND EVERYTHING THAT READS ONE
   ═══════════════════════════════════════════════════════════════════

   Lifted out of CampaignStatusBoard unchanged. Nothing here is new —
   it is the card the campaigns board has always drawn, moved so that
   the regional team boards can draw the same one instead of a thinner
   copy of it. Two cards describing one campaign drift; one does not.

   The only thing that varies between surfaces is where a note is
   written and whether weekly snapshots exist to show. Those are the
   `api` prop. Everything else — the growth read, the decision label,
   the conversion maths, the Slack and email text — is identical by
   construction, which is the point of the move.
   ═══════════════════════════════════════════════════════════════════ */

import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { fmtNum, subsReadFlat, trustedViewDelta, type ChannelState } from '@/lib/artists';
import { buildQuickUpdate, type ReportProps } from '@/components/WatcherReport';
import type { CampaignNote } from '@/lib/campaignStore';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import './board.css';
import {
  type GrowthInput, type GrowthRead,
  generateYouTubeGrowthRead,
  channelStateToGrowthState,
  DECISION_STYLE, STATE_STYLE as GOS_STATE_STYLE,
  SPARK_STYLE as GOS_SPARK_STYLE,
  CAMPAIGN_SIGNAL_STYLE,
  type DecisionLabel,
  type CampaignSignal,
} from '@/lib/youtubeGrowthOS';
import type { StructureWarning } from '@/lib/contentStructure';
import Sparkline from './Sparkline';

const INK = '#0E0E0E';
const SOFT = '#F6F1E7';
const MUTED = '#E9E2D3';

export type ImpactData = {
  daysSinceTakeover: number;
  subsDelta: number | null;
  viewsDelta: number | null;
  uploadsShipped: number;
  stateAtStart: string;
  stateNow: string;
};

export type CampaignWindowData = {
  campaignName: string;
  campaignDay: number;
  contentViews: number | null;
  channelViewsDelta: number | null;
  subsGained: number | null;
  contentMix: { uploads: number; shorts: number; videos: number };
};

export type CampaignTrendData = {
  currentWeekViews: number | null;
  previousWeekViews: number | null;
  bestWeekViews: number | null;
  bestWeekNumber: number;
  /* CHANNEL scope. Named so after these were rendered as "Campaign views:
     19,043,112" for a campaign whose own assets had earned 1.08M. */
  totalChannelViews: number | null;
  totalChannelSubs: number | null;
  /* The campaign's own figures, from campaignWindow.ts. */
  campaignViews: number | null;
  campaignAssets: number | null;
};

export type WeeklyProgressEntry = {
  week: number;
  views7d: number | null;
  subs7d: number | null;
  channelHealth: string;
  campaignSignal: string;
  status: 'confirmed' | 'missing' | 'partial';
};

/* ── WHAT DIFFERS BETWEEN SURFACES ──────────────────────────────────
   Only this. The campaigns board writes notes to /api/campaign-notes
   and has weekly snapshots to show; a regional team board writes to
   its own entry and has none. Everything else the card draws is the
   same on both, which is why it is one card.

   `weeklySnapshots` absent means the control is not drawn, rather than
   drawn and empty. */
export type CardApi = {
  addNote: (slug: string, text: string) => Promise<CampaignNote[] | null>;
  deleteNote: (slug: string, noteId: string) => Promise<CampaignNote[] | null>;
  weeklySnapshots?: (slug: string) => Promise<unknown[]>;
};

/* The campaigns board's own endpoints, so a caller that does not care
   gets exactly what it had before this was a prop. */
export const CAMPAIGN_API: CardApi = {
  addNote: async (slug, text) => {
    const res = await fetch('/api/campaign-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, text }),
    });
    const data = await res.json();
    return data.notes ?? null;
  },
  deleteNote: async (slug, noteId) => {
    const res = await fetch(`/api/campaign-notes?slug=${slug}&noteId=${noteId}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    return data.notes ?? null;
  },
  weeklySnapshots: async (slug) => {
    const res = await fetch(`/api/weekly-snapshots?slug=${slug}&count=4`);
    const data = await res.json();
    return data.snapshots ?? [];
  },
};

export type CardData = {
  slug: string;
  name: string;
  campaign?: string;
  pinnedAt: string;
  priority: 'high' | 'normal';
  subs7Delta: number | null;
  views7Delta: number | null;
  /** The 30-day window the pasteable report leads on. */
  subs30Delta?: number | null;
  views30Delta?: number | null;
  uploads30d: number;
  shorts30d: number;
  boardStatus: ChannelState;
  diagnosis: string;
  actions: string[];
  cadenceLine: string;
  sparkline: { x: number; y: number }[];
  subs: number | null;
  views: number | null;
  lastUploadDaysAgo: number | null;
  notes: CampaignNote[];
  impact: ImpactData | null;
  campaignWindow: CampaignWindowData | null;
  campaignTrend: CampaignTrendData | null;
  weeklyProgress: WeeklyProgressEntry[];
  channelHealth: string;
  campaignSignal: string;
  campaignSignalLabel: string;
  /** YouTube channel thumbnail URL — the round avatar. */
  thumbnail?: string;
  /** The artist's own colour, from that picture. */
  look?: CampaignLook | null;
  /** The channel's uploads, ranked by views added in the last week.
      Shown as a strip at the foot of the card so a campaign is judged
      against the work, not only against its numbers. */
  recentVideos?: { id: string; title: string; views: number; recentGain: number | null; daysAgo: number; isShort: boolean }[];
  /** The channel's Shorts, ranked the same way, shown in their own row. */
  recentShorts?: { id: string; title: string; views: number; recentGain: number | null; daysAgo: number }[];
  /** Plain-English note on how that ranking was decided. */
  recentVideosNote?: string;
  /** Artist relationship type — value model only applies to 'managed' */
  artistType?: 'managed' | 'observed' | 'external';
  /** Revenue ownership — only 'virgin' gets value calculations */
  ownership?: 'virgin' | 'observed';
  /** Content structure warning (only present when a gap exists) */
  structureWarning?: StructureWarning | null;
  /** Data confidence level */
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  /** Human-readable data quality note */
  healthNote?: string;
  /** Clear data status label */
  dataStatus?: 'FRESH' | 'PARTIAL' | 'LIMITED' | 'STALE' | 'UNAVAILABLE';
  /** Short explanation for data status */
  dataStatusNote?: string;
  /** Whether YouTube's view data appears fresh or stale */
  viewDataFreshness?: 'fresh' | 'stale' | 'insufficient_history' | 'unavailable';
  /** Movement data confidence — drives UI tone (cautious vs assertive) */
  movementConfidence?: 'high' | 'medium' | 'limited' | 'stale';
  /** Movement freshness tier */
  movementFreshness?: 'live' | 'recent' | 'delayed' | 'stale';
  /** Last known good views 7d delta (retained from history) */
  lastKnownGoodViews7d?: number | null;
  /** Last known good subs 7d delta (retained from history) */
  lastKnownGoodSubs7d?: number | null;
  /** Days since last known good movement was confirmed */
  lastKnownGoodDaysAgo?: number | null;
};

// ─── Growth OS bridge ──────────────────────────────────────────────────────

function cardToGrowthInput(card: CardData): GrowthInput {
  const daysSince = card.lastUploadDaysAgo ?? (
    card.cadenceLine.startsWith('No recent') ? 31
    : card.boardStatus === 'COLD' ? 60 : 7
  );
  const isStale = card.movementConfidence === 'stale';
  return {
    subscribers: card.subs ?? undefined,
    // When movement is stale, pass null so Growth OS doesn't diagnose
    // "algorithm not amplifying" from stale +0 data
    views7d: isStale ? null : card.views7Delta,
    subscribers7d: isStale ? null : card.subs7Delta,
    uploads30d: card.uploads30d,
    shorts30d: card.shorts30d,
    lastUploadDaysAgo: daysSince,
    hasActiveCampaign: !!card.campaign,
    campaignName: card.campaign,
  };
}

export function getGrowthRead(card: CardData): GrowthRead {
  return generateYouTubeGrowthRead(card.name, cardToGrowthInput(card));
}

export type AvailableArtist = { slug: string; name: string };


export function gsFor(cs: ChannelState) { return channelStateToGrowthState(cs); }

export function deltaColor(v: number | null): string {
  if (v == null) return 'rgba(14,14,14,0.25)';
  if (v > 0) return '#0C6A3F';
  if (v < 0) return '#8A1F0C';
  return 'rgba(14,14,14,0.4)';
}

// ─── Conversion metric ───────────────────────────────────────────────────
export function subsPerKViews(card: CardData): number | null {
  // Both metrics must be present and views must be positive
  if (card.views7Delta == null || card.views7Delta <= 0) return null;
  if (card.subs7Delta == null) return null;
  return (card.subs7Delta / card.views7Delta) * 1000;
}

function conversionColor(spk: number): string {
  if (spk >= 2) return '#0C6A3F';
  if (spk >= 1) return '#7A5A00';
  return '#8A1F0C';
}

function conversionLabel(spk: number | null): { text: string; color: string } {
  if (spk == null) return { text: '—', color: 'rgba(14,14,14,0.25)' };
  if (spk >= 2) return { text: 'strong', color: '#0C6A3F' };
  if (spk >= 1) return { text: 'healthy', color: '#7A5A00' };
  return { text: 'weak', color: '#8A1F0C' };
}

// ─── Simplified card copy ───────────────────────────────────────────────

export function whatHappening(card: CardData): string {
  const isStale = card.movementConfidence === 'stale';

  // STALE MOVEMENT: cautious, not negative
  if (isStale && card.boardStatus !== 'COLD') {
    if (card.uploads30d >= 5) return 'Campaign active — totals updating';
    if (card.uploads30d >= 3) return 'Cadence healthy — totals updating';
    if (card.uploads30d >= 1) return 'Uploads active — totals updating';
    return 'Totals updating';
  }

  const viewsStrong = card.views7Delta != null && card.views7Delta > 5000;
  const viewsUp = card.views7Delta != null && card.views7Delta > 0;
  const subsUp = card.subs7Delta != null && card.subs7Delta > 0;
  const subsFlat = subsReadFlat(card.subs, card.subs7Delta, card.views7Delta);
  const spk = subsPerKViews(card);
  const cadenceLow = card.uploads30d <= 2;

  if (card.boardStatus === 'COLD') return 'Channel silent — no audience signal';
  if (viewsStrong && subsFlat) return 'Reach strong, conversion weak';
  if (viewsUp && subsUp && spk != null && spk >= 2) return 'Healthy growth, demand converting';
  if (viewsUp && subsUp) return 'Early traction, building momentum';
  if (cadenceLow && viewsUp) return 'Underfed channel, growth waiting';
  if (card.boardStatus === 'AT RISK' && card.uploads30d === 0) return 'Channel stalling — no recent output';
  if (card.boardStatus === 'AT RISK') return 'Momentum dropping, cadence falling';
  if (viewsUp && subsFlat) return 'Views up but not converting';
  if (card.uploads30d >= 5) return 'Good cadence — building rhythm';
  return 'Building — not yet at rhythm';
}

function whyCause(read: GrowthRead, card?: CardData): string {
  const isStale = card?.movementConfidence === 'stale';

  // When movement is stale, suppress momentum-based diagnoses
  if (isStale && read.blocker.blocker === 'MOMENTUM_GAP') {
    return 'Totals updating';
  }

  switch (read.blocker.blocker) {
    case 'CADENCE_GAP': return 'Low upload cadence';
    case 'CONVERSION_GAP': return 'No depth content / artist connection';
    case 'FORMAT_GAP': return 'No Shorts or supporting formats';
    case 'MOMENTUM_GAP': return 'View momentum flat — content not being amplified';
    case 'AUDIENCE_CONNECTION_GAP': return 'Content lacks depth and connection';
    case 'ASSET_GAP': return 'Content assets not ready';
    case 'CAMPAIGN_ALIGNMENT_GAP': return 'Uploads not serving campaign';
    case 'NONE': return 'No critical blocker identified';
  }
}

// ─── Section classification ─────────────────────────────────────────────

const ACTIVE_OVERRIDES = ['thesnuts'];

type BoardSection = 'active' | 'building' | 'at-risk' | 'dormant';

export function classifyCard(card: CardData): BoardSection {
  if (card.boardStatus === 'COLD') return 'dormant';
  if (ACTIVE_OVERRIDES.includes(card.slug)) return 'active';
  if (card.campaign) return 'active';

  // Use Growth OS decision to refine — if decision is PUSH with good signals,
  // the channel is building, not at risk, even if boardStatus says AT RISK
  const read = getGrowthRead(card);
  if (read.decision === 'PUSH' && card.boardStatus === 'AT RISK') return 'building';

  if (card.boardStatus === 'WEAK CONVERSION' || card.boardStatus === 'AT RISK') return 'at-risk';
  return 'building';
}

// ─── Momentum one-liner (kept for reports) ──────────────────────────────
/* Weekly movement, CHANNEL scope — computeWeeklyWindows reads the channel
   history, so these are the channel's weeks, not the campaign's.

   The campaign's own total used to be appended here as "· 13M total",
   which put two different scopes in one sentence and made a channel week
   of 17M look larger than a campaign lifetime of 13M. Read as one
   measure that is simply a broken subtraction; read as two it is just
   two true numbers about different things. The campaign total now has
   its own labelled place on the card. */
function momentumLine(ct: CampaignTrendData): string {
  const curr = ct.currentWeekViews != null ? fmtNum(ct.currentWeekViews) : '—';
  const prev = ct.previousWeekViews != null && ct.previousWeekViews > 0 ? fmtNum(ct.previousWeekViews) : null;
  const arrow = (ct.currentWeekViews != null && ct.previousWeekViews != null)
    ? (ct.currentWeekViews > ct.previousWeekViews ? '↑' :
       ct.currentWeekViews < ct.previousWeekViews ? '↓' : '→')
    : '→';
  return prev
    ? `${curr} this week (${arrow} vs ${prev} last week)`
    : `${curr} this week`;
}

/* ═══════════════════════════════════════════════════════════════════════
   THE CARD AS A REPORT

   The card had two buttons, Slack and Email, that looked the same and
   produced near-identical text — the email one was the Slack one with
   "Hi all," on top. Two controls for one job, and neither showed you
   what it had put on your clipboard.

   They are replaced by one Report button, and the text it produces comes
   from WatcherReport — the same generator behind the quick-report box on
   the handover page. That generator already knows how to turn a channel
   into the plain bullets somebody can paste into a message to YouTube,
   and it is maintained in one place, so the board stops carrying a
   second, weaker copy of the same idea.

   What the card holds does not quite match what the generator asks for,
   and the gaps are filled honestly rather than invented: no upload
   history means no lastUpDays, and missedReach belongs to the artist
   page, which has the per-format analysis this card does not.
   ═══════════════════════════════════════════════════════════════════════ */

function cardToReportProps(card: CardData): ReportProps {
  const read = getGrowthRead(card);
  const cw = card.campaignWindow;
  const doNow = read.actions.doNow;
  const recent = card.recentVideos ?? [];

  return {
    artistName: card.name,
    channelState: card.channelHealth,
    stateReason: whyCause(read, card),
    /* 'NONE' is a real finding — nothing is blocking this channel — and
       printing its description as a risk would turn that into a warning. */
    riskLine: read.blocker.blocker !== 'NONE' ? read.blocker.description : null,
    primaryMove: {
      label: read.decision,
      action: doNow[0] ?? read.nextCampaignMove,
    },
    secondaryMove: doNow[1] ? { label: 'Then', action: doNow[1] } : null,
    /* The per-format reach analysis lives on the artist page, which holds
       the uploads to compute it. An empty list is the truthful answer
       here, not a missing one. */
    missedReach: [],
    stats: {
      subs: card.subs ?? null,
      views7d: trustedViewDelta(card.views7Delta),
      subs7d: card.subs7Delta ?? null,
      uploads30d: card.uploads30d,
      lastUpDays: recent.length ? Math.min(...recent.map((v) => v.daysAgo)) : null,
      shorts30d: card.shorts30d,
      views30d: trustedViewDelta(card.views30Delta ?? null),
      subs30d: card.subs30Delta ?? null,
    },
    campaign: card.campaign ?? null,
    campaignContentViews: cw?.contentViews ?? null,
    campaignContentCount: cw?.contentMix.uploads ?? 0,
    campaignShortsCount: cw?.contentMix.shorts ?? 0,
    campaignDaysSinceStart: cw?.campaignDay ?? null,
    campaignSubsDelta: cw?.subsGained ?? null,
    campaignViewsDelta: cw?.channelViewsDelta ?? null,
    recentUploads: recent.map((v) => ({
      title: v.title,
      views: v.views,
      kind: (v.isShort ? 'Short' : 'Video') as 'Short' | 'Video',
      daysAgo: v.daysAgo,
    })),
  };
}

/* The three card-level text generators that used to live here —
   generateSnapshot, generateSlackUpdate and generateEmailUpdate — are
   gone. generateEmailUpdate was generateSlackUpdate with "Hi all," on
   top, and all three were a second implementation of what
   WatcherReport already does for every other surface. The Report button
   now calls cardToReportProps and WatcherReport's own builder, so there
   is one generator to fix when the wording is wrong. */

// ─── Snapshot Modal ─────────────────────────────────────────────────────
function SnapshotModal({ name, text, onClose }: { name: string; text: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <dialog ref={ref} className="sheet slim" aria-label={`Report for ${name}`} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <button type="button" className="shut" onClick={onClose} aria-label="Close">×</button>
      <div className="head"><h2 className="bigtype">{name}</h2><p>The update, ready to paste.</p></div>
      <div className="main">
        <button type="button" className="btn solid" onClick={handleCopy}>{copied ? 'Copied' : 'Copy the update'}</button>
        <pre className="m-0 mt-5 whitespace-pre-wrap text-[15px] leading-[1.55]" style={{ fontFamily: 'inherit' }}>{text}</pre>
      </div>
    </dialog>
  );
}

// ─── Weekly YouTube Read (board-level summary) ──────────────────────────
export function WeeklySummary({ cards }: { cards: CardData[] }) {
  const nonCold = cards.filter((c) => c.boardStatus !== 'COLD');

  const weakConvCount = nonCold.filter((c) => {
    if (c.movementConfidence === 'stale') return false;
    return c.views7Delta != null && c.views7Delta > 5000 &&
      subsReadFlat(c.subs, c.subs7Delta, c.views7Delta);
  }).length;

  const underfedCount = nonCold.filter((c) => {
    if (c.movementConfidence === 'stale') return false;
    return c.uploads30d <= 2 && c.views7Delta != null && c.views7Delta > 0;
  }).length;

  const coldCount = cards.filter((c) => c.boardStatus === 'COLD').length;

  const noShortsCount = nonCold.filter((c) => c.shorts30d === 0).length;

  const atRiskCount = nonCold.filter((c) =>
    c.boardStatus === 'AT RISK' || c.boardStatus === 'WEAK CONVERSION'
  ).length;

  // Detect top blocker pattern
  const blockerMap: Record<string, number> = {};
  for (const c of nonCold) {
    const b = getGrowthRead(c).blocker.blocker;
    if (b !== 'NONE') blockerMap[b] = (blockerMap[b] || 0) + 1;
  }
  const topBlocker = Object.entries(blockerMap).sort((a, b) => b[1] - a[1])[0];

  const insights: string[] = [];
  if (weakConvCount > 0) insights.push(`${weakConvCount} campaign${weakConvCount > 1 ? 's' : ''} with strong reach but weak conversion`);
  if (underfedCount > 0) insights.push(`${underfedCount} channel${underfedCount > 1 ? 's' : ''} underfed — growth waiting on cadence`);
  if (atRiskCount > 0) insights.push(`${atRiskCount} channel${atRiskCount > 1 ? 's' : ''} at risk or underperforming`);
  if (coldCount > 0) insights.push(`${coldCount} channel${coldCount > 1 ? 's' : ''} inactive (60+ days)`);
  if (noShortsCount > 2) insights.push(`Shorts underutilised — ${noShortsCount} active channels with zero Shorts`);
  if (topBlocker && topBlocker[1] >= 2) {
    const label = topBlocker[0] === 'CADENCE_GAP' ? 'upload cadence'
      : topBlocker[0] === 'CONVERSION_GAP' ? 'conversion'
      : topBlocker[0] === 'FORMAT_GAP' ? 'format diversity'
      : topBlocker[0].toLowerCase().replace(/_/g, ' ');
    insights.push(`Key pattern: ${label} is the top blocker across ${topBlocker[1]} channels`);
  }

  if (insights.length === 0) return null;

  return (
    <div className="rounded-2xl p-6 mb-8" style={{ background: '#FFFFFF', border: `1px solid ${MUTED}` }}>
      <div className="text-[10px] font-black uppercase tracking-[0.18em] text-ink/40 mb-3">
        Weekly YouTube Read
      </div>
      <div className="space-y-1.5">
        {insights.map((insight, i) => (
          <div key={i} className="text-[13px] text-ink/65 leading-snug">
            <span className="text-ink/25 mr-2">·</span>{insight}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Dormant / Cold Block (aggregated) ──────────────────────────────────
export function DormantBlock({ cards }: { cards: CardData[] }) {
  const [expanded, setExpanded] = useState(false);
  const totalSubs = cards.reduce((sum, c) => sum + (c.subs ?? 0), 0);
  const sorted = [...cards].sort((a, b) => (b.subs ?? 0) - (a.subs ?? 0));
  const top3 = sorted.slice(0, 3);
  // Conservative estimate: 15K–50K reach/month per dormant channel if reactivated
  const estLow = cards.length * 15_000;
  const estHigh = cards.length * 50_000;

  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink/30 mb-4">
        Dormant / Cold
      </div>
      <div
        className="rounded-2xl p-6"
        style={{ background: '#FFFFFF', border: `1px solid ${MUTED}` }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[15px] font-bold">
              {cards.length} channel{cards.length !== 1 ? 's' : ''} inactive (60+ days)
            </div>
            <div className="text-[12px] text-ink/40 mt-1 leading-snug">
              {totalSubs > 0 && <>{fmtNum(totalSubs)} combined subscribers · </>}
              ~{fmtNum(estLow)}–{fmtNum(estHigh)} estimated missed monthly reach
            </div>
          </div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-[11px] text-ink/30 hover:text-ink/50 shrink-0 mt-1"
          >
            {expanded ? 'Collapse' : 'Show channels'}
          </button>
        </div>

        {/* Action block */}
        <div className="rounded-lg p-4 mt-4" style={{ background: SOFT }}>
          <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink/35 mb-2">Recommended</div>
          <div className="space-y-1">
            <div className="text-[12px] font-medium flex gap-2">
              <span className="text-ink/30 shrink-0">→</span>
              <span>Reactivate top 3 by audience size{top3.length > 0 ? ` (${top3.map((c) => c.name).join(', ')})` : ''}</span>
            </div>
            <div className="text-[12px] font-medium flex gap-2">
              <span className="text-ink/30 shrink-0">→</span>
              <span>Test 2–3 catalogue Shorts per channel to restart the feed</span>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 space-y-1.5">
            {sorted.map((card) => (
              <div
                key={card.slug}
                className="flex items-center gap-3 text-[12px] px-3 py-2 rounded-lg"
                style={{ background: SOFT }}
              >
                <span className="font-bold flex-1 min-w-0 truncate">{card.name}</span>
                <span className="text-ink/40 tabular-nums shrink-0">
                  {card.subs ? fmtNum(card.subs) + ' subs' : '—'}
                </span>
                <span className="text-ink/30 shrink-0">
                  {card.lastUploadDaysAgo ? `${card.lastUploadDaysAgo}d since upload` : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Section-level common issue note ────────────────────────────────────
export function SectionIssueNote({ cards }: { cards: CardData[] }) {
  if (cards.length < 3) return null;
  // Count common blockers
  const blockerMap: Record<string, string[]> = {};
  for (const c of cards) {
    const b = getGrowthRead(c).blocker.blocker;
    if (b !== 'NONE') {
      if (!blockerMap[b]) blockerMap[b] = [];
      blockerMap[b].push(c.name);
    }
  }
  const common = Object.entries(blockerMap).filter(([, names]) => names.length >= 2);
  if (common.length === 0) return null;
  const [blocker, names] = common.sort((a, b) => b[1].length - a[1].length)[0];
  const label = blocker === 'CADENCE_GAP' ? 'Upload cadence'
    : blocker === 'CONVERSION_GAP' ? 'Conversion'
    : blocker === 'FORMAT_GAP' ? 'Different kinds of video'
    : blocker === 'AUDIENCE_CONNECTION_GAP' ? 'Turning views into subscribers'
    : blocker === 'MOMENTUM_GAP' ? 'Views have gone flat'
    : blocker === 'ASSET_GAP' ? 'Videos that aren’t ready'
    : blocker === 'CAMPAIGN_ALIGNMENT_GAP' ? 'Uploads that aren’t about the release'
    : blocker.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  return (
    <div className="text-[15px] font-medium text-secondary mb-5">
      What they have in common: {label.toLowerCase()}. {names.join(', ')}.
    </div>
  );
}

// ─── Snapshot History (collapsed by default, inside Show Detail) ────────
function SnapshotHistory({ slug, load }: {
  slug: string; load: (slug: string) => Promise<unknown[]>;
}) {
  const [history, setHistory] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  async function loadHistory() {
    if (history) { setShowHistory(!showHistory); return; }
    setLoading(true);
    try {
      setHistory(await load(slug));
      setShowHistory(true);
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3 pt-2" style={{ borderTop: '1px solid rgba(14,14,14,0.06)' }}>
      <button
        onClick={loadHistory}
        className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink/25 hover:text-ink/45 transition-colors"
      >
        {loading ? 'Loading…' : showHistory ? 'Hide weekly history' : 'Weekly history'}
      </button>
      {showHistory && history && history.length > 0 && (
        <div className="mt-2 space-y-1">
          {history.map((s: any) => (
            <div
              key={s.weekId}
              className="flex items-center gap-2 text-[10px] rounded-md px-2.5 py-1.5"
              style={{ background: 'rgba(14,14,14,0.03)' }}
            >
              <span className="font-bold text-ink/40 w-[52px] shrink-0">{s.weekId}</span>
              <span className="font-bold tabular-nums" style={{ color: s.views7d != null && s.views7d > 0 ? '#0C6A3F' : s.views7d != null && s.views7d < 0 ? '#8A1F0C' : 'rgba(14,14,14,0.3)' }}>
                {s.views7d != null ? `${s.views7d >= 0 ? '+' : ''}${fmtNum(s.views7d)} views` : '— views'}
              </span>
              <span className="text-ink/15">·</span>
              <span className="font-bold tabular-nums" style={{ color: s.subscribers7d != null && s.subscribers7d > 0 ? '#0C6A3F' : s.subscribers7d != null && s.subscribers7d < 0 ? '#8A1F0C' : 'rgba(14,14,14,0.3)' }}>
                {s.subscribers7d != null ? `${s.subscribers7d >= 0 ? '+' : ''}${fmtNum(s.subscribers7d)} subs` : '— subs'}
              </span>
              <span className="text-ink/15">·</span>
              <span
                className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                style={{
                  background: s.currentClassification === 'GROWING' ? '#E6F8EE'
                    : s.currentClassification === 'WEAK_CONVERSION' ? '#FFEAD6'
                    : s.currentClassification === 'UNDERFED' ? '#FFF5D6'
                    : '#FFE2D8',
                  color: s.currentClassification === 'GROWING' ? '#0C6A3F'
                    : s.currentClassification === 'WEAK_CONVERSION' ? '#8A4A1A'
                    : s.currentClassification === 'UNDERFED' ? '#7A5A00'
                    : '#8A1F0C',
                }}
              >
                {s.currentClassification === 'WEAK_CONVERSION' ? 'Weak Conv' : s.currentClassification?.toLowerCase()}
              </span>
              {s.missedOpportunityType !== 'none' && (
                <>
                  <span className="text-ink/15">·</span>
                  <span className="text-[9px] text-ink/30">{s.missedOpportunityType.replace(/_/g, ' ')}</span>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {showHistory && history && history.length === 0 && (
        <div className="mt-2 text-[10px] text-ink/25">No weekly snapshots yet. Click "Save Weekly Snapshot" to start tracking.</div>
      )}
    </div>
  );
}

// ─── Content Structure Warning (lightweight, only when relevant) ─────────
/* A caveat, not an alarm. The filled yellow panel with its own border
   drew more attention than the decision above it, which is the wrong
   order of importance on a card whose job is to carry a decision. Same
   words, same colour for the headline, no box. */
function StructureWarningLine({ warning }: { warning: StructureWarning }) {
  return (
    <div className="flex items-start gap-1.5 text-micro leading-snug">
      <span className="shrink-0" style={{ color: '#9A6324' }}>⚠</span>
      <div>
        <span className="font-bold" style={{ color: '#9A6324' }}>
          {warning.headline}
        </span>
        <span className="text-muted"> — {warning.detail}</span>
      </div>
    </div>
  );
}

// ─── Decision Card (standardised 4-line format) ─────────────────────────
export function DecisionCard({
  card,
  onUnpin,
  onViewBehaviour,
  api = CAMPAIGN_API,
}: {
  card: CardData;
  onUnpin: (slug: string) => void;
  onNotesChange: (slug: string, notes: CampaignNote[]) => void;
  onViewBehaviour?: (slug: string) => void;
  /** Where notes are written and whether snapshots exist. */
  api?: CardApi;
}) {
  const [showDetail, setShowDetail] = useState(false);
  const [showWeeks, setShowWeeks] = useState(false);
  const [snapshot, setSnapshot] = useState<string | null>(null);

  const gs = gsFor(card.boardStatus);
  const read = getGrowthRead(card);
  const dStyle = DECISION_STYLE[read.decision];
  const spk = subsPerKViews(card);
  const cw = card.campaignWindow;
  const ct = card.campaignTrend;
  const views7d = trustedViewDelta(card.views7Delta);
  const stale = card.movementConfidence === 'stale';
  const longform = card.uploads30d - card.shorts30d;
  const signed = (n: number) => `${n > 0 ? '+' : ''}${fmtNum(n)}`;
  const mix = (videos: number, shorts: number) => `${videos} video${videos === 1 ? '' : 's'}, ${shorts} Short${shorts === 1 ? '' : 's'}`;
  const plain = read.decision === 'PUSH' ? 'Keep building on what works.' : read.decision === 'HOLD' ? 'Worth a look.' : 'Needs attention.';

  return (
    <article className="cmp" data-open={showDetail} style={card.look ? { '--lit': card.look.lit, '--lift': card.look.lift } as CSSProperties : undefined}>
      {/* ── The campaign ── */}
      <div className="theirs night">
        <h3 className="bigtype name">{card.name}</h3>
        <p className="what">
          {card.campaign && <>{card.campaign}{cw ? `, day ${cw.campaignDay}` : ''}<br /></>}
          <span>{plain}{card.campaignSignal !== 'NO_CAMPAIGN' && card.campaignSignalLabel ? ` ${card.campaignSignalLabel[0].toUpperCase()}${card.campaignSignalLabel.slice(1).toLowerCase()}.` : ''}
            {card.confidence === 'LOW' ? ' We only have a little to go on.' : ''}</span>
        </p>
        <dl className="figs" style={{ '--n': 2 } as CSSProperties}>
          {cw ? <>
            <div><dt>Views on campaign videos</dt><dd>{cw.contentViews != null ? fmtNum(cw.contentViews) : '—'}</dd></div>
            <div><dt>Uploads so far<small>{mix(cw.contentMix.videos, cw.contentMix.shorts)}</small></dt><dd>{cw.contentMix.uploads}</dd></div>
          </> : <>
            <div><dt>Uploads in 30 days<small>{mix(longform, card.shorts30d)}</small></dt><dd>{card.uploads30d}</dd></div>
          </>}
        </dl>
        {card.thumbnail && <span className="door" aria-hidden="true">
          <svg viewBox="0 0 200 150" strokeWidth="8">{[60, 76, 92].map(r => <path key={r} d={`M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150`} />)}</svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.thumbnail.replace(/=[^=/]*$/, '=s400')} alt="" loading="lazy" referrerPolicy="no-referrer" />
        </span>}
      </div>

      <div className="rest">
        <div className="min-w-0">
          <h4>The whole channel</h4>
          <dl className="figs sm" style={{ '--n': 4 } as CSSProperties}>
            {card.subs != null && <div><dt>Subscribers</dt><dd>{fmtNum(card.subs)}</dd></div>}
            <div><dt>Views, 7 days</dt><dd className={views7d != null && views7d > 0 && !stale ? 'text-[#0c6a3f]' : ''}>{views7d != null && !(stale && views7d === 0) ? signed(views7d) : '—'}</dd></div>
            {card.subs7Delta != null && !(stale && card.subs7Delta === 0) && <div><dt>Subscribers, 7 days</dt><dd>{signed(card.subs7Delta)}</dd></div>}
            <div><dt>Uploads, 30 days{cw && <small>{mix(longform, card.shorts30d)}</small>}</dt><dd>{card.uploads30d}</dd></div>
          </dl>
          {(stale || card.movementConfidence === 'limited') && <p className="m-0 mt-4 text-[14px] font-medium text-secondary">
            {stale && trustedViewDelta(card.lastKnownGoodViews7d) != null
              ? (card.lastKnownGoodDaysAgo === 0 ? 'Views last confirmed today.' : `YouTube is slow updating views. Last confirmed ${card.lastKnownGoodDaysAgo === 1 ? 'yesterday' : `${card.lastKnownGoodDaysAgo ?? 'a few'} days ago`}.`)
              : stale ? 'YouTube is slow updating views for this channel.' : 'We’ve only just started following this channel, so weekly changes are still filling in.'}
          </p>}

          <div className="btns even mt-7">
            {onViewBehaviour && <button type="button" className="btn solid" onClick={() => onViewBehaviour(card.slug)}>Channel behaviour</button>}
            <button type="button" className="btn" onClick={() => setSnapshot(buildQuickUpdate(cardToReportProps(card)))}>Report</button>
            <button type="button" className="btn" aria-expanded={showDetail} onClick={() => setShowDetail(!showDetail)}>{showDetail ? 'Hide detail' : 'Show detail'}</button>
            <button type="button" className="quiet" onClick={() => onUnpin(card.slug)} aria-label={`Remove ${card.name} from followed campaigns`}>Remove</button>
          </div>

      {showDetail && (
        <div className="mt-7 pt-5 border-t-2 border-ink/10">
      <div className="mb-5">
        <div className="bigtype text-[1.8rem] leading-none text-ink">
          {whatHappening(card)}
        </div>
        <div className="text-[15px] font-medium text-secondary mt-2">
          {whyCause(read, card)}
        </div>
        {read.actions.doNow.length > 0 && (
          <div className="space-y-1 mt-3 pt-3" style={{ borderTop: '1px solid rgba(14,14,14,0.07)' }}>
            {read.actions.doNow.slice(0, 3).map((step, i) => (
              <div key={i} className="text-[15px] font-semibold leading-snug flex gap-2">
                <span style={{ color: dStyle.fg }} className="shrink-0">→</span>
                <span className="text-ink">{step}</span>
              </div>
            ))}
          </div>
        )}
      </div>

          {card.structureWarning && <StructureWarningLine warning={card.structureWarning} />}
          <div className="grid grid-cols-2 gap-2 mt-3 mb-3">
            {spk != null && (
              <StatCell
                value={spk.toFixed(1)}
                label="New subscribers per 1,000 views"
                sub={conversionLabel(spk).text}
                tone={conversionColor(spk)}
              />
            )}
            <TrendCell
              data={card.sparkline}
              stroke={GOS_SPARK_STYLE[gs].stroke}
              fill={GOS_SPARK_STYLE[gs].fill}
            />
          </div>
          {cw && (trustedViewDelta(cw.channelViewsDelta) != null || cw.subsGained != null) && <p className="m-0 mb-2 text-[14px] text-secondary">Whole channel since we started tracking this campaign: {[trustedViewDelta(cw.channelViewsDelta) != null && `${signed(trustedViewDelta(cw.channelViewsDelta)!)} views, older videos included`, cw.subsGained != null && `${signed(cw.subsGained)} subscribers`].filter(Boolean).join(', ')}.</p>}
          {ct && <div className="text-[14px] text-secondary mb-2">Channel tracking weeks: {momentumLine(ct)}. The latest tracking week may be incomplete.</div>}
          {/* Weekly progress (expandable dropdown) */}
          {card.weeklyProgress.length > 0 && (
            <div className="mt-1.5">
              <button
                onClick={() => setShowWeeks(!showWeeks)}
                className="flex items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-ink transition-colors"
              >
                <span
                  className="inline-block transition-transform text-[14px]"
                  style={{ transform: showWeeks ? 'rotate(90deg)' : 'rotate(0deg)' }}
                >
                  ▶
                </span>
                <span>{card.weeklyProgress.length} week{card.weeklyProgress.length !== 1 ? 's' : ''} tracked</span>
                {(() => {
                  const gapCount = card.weeklyProgress.filter(w => w.status === 'missing').length;
                  const confirmedCount = card.weeklyProgress.filter(w => w.status === 'confirmed').length;
                  const partialCount = card.weeklyProgress.filter(w => w.status === 'partial').length;
                  if (gapCount > 0) {
                    return (
                      <span className="font-normal normal-case tracking-normal text-secondary ml-1">
                        · {gapCount === 1 ? '1 monitoring gap' : `${gapCount} monitoring gaps`}
                      </span>
                    );
                  }
                  if (partialCount > 0) {
                    return (
                      <span className="font-normal normal-case tracking-normal text-secondary ml-1">
                        · {confirmedCount}/{card.weeklyProgress.length} confirmed
                      </span>
                    );
                  }
                  // All confirmed — show trend arrows
                  if (card.weeklyProgress.length > 1) {
                    const first = card.weeklyProgress[0];
                    const last = card.weeklyProgress[card.weeklyProgress.length - 1];
                    const viewsTrend = (last.views7d != null && first.views7d != null) ? (last.views7d > first.views7d ? '↑' : last.views7d < first.views7d ? '↓' : '→') : '→';
                    const subsTrend = (last.subs7d != null && first.subs7d != null) ? (last.subs7d > first.subs7d ? '↑' : last.subs7d < first.subs7d ? '↓' : '→') : '→';
                    return (
                      <span className="font-semibold normal-case tracking-normal text-secondary ml-1">
                        — views {viewsTrend} · subs {subsTrend}
                      </span>
                    );
                  }
                  return null;
                })()}
              </button>
              {showWeeks && (
                <div className="mt-1.5 space-y-1">
                  {card.weeklyProgress.map((w) => (
                    <div
                      key={w.week}
                      className="flex items-center gap-3 text-[14px] rounded-md px-2.5 py-1.5"
                      style={{ background: w.status === 'missing' ? 'rgba(14,14,14,0.015)' : 'rgba(14,14,14,0.03)' }}
                    >
                      <span
                        className="font-bold w-[52px] shrink-0"
                        style={{ color: w.status === 'missing' ? '#5d574e' : '#5d574e' }}
                      >
                        Wk {w.week}
                      </span>

                      {w.status === 'missing' ? (
                        <span className="text-secondary font-normal">Monitoring gap</span>
                      ) : w.status === 'partial' ? (
                        <>
                          {w.views7d != null && (
                            <span className="font-bold tabular-nums" style={{ color: w.views7d > 0 ? '#0C6A3F' : w.views7d < 0 ? '#8A1F0C' : '#5d574e' }}>
                              {w.views7d >= 0 ? '+' : ''}{fmtNum(w.views7d)} views
                            </span>
                          )}
                          {w.subs7d != null && (
                            <span className="font-bold tabular-nums" style={{ color: w.subs7d > 0 ? '#0C6A3F' : w.subs7d < 0 ? '#8A1F0C' : '#5d574e' }}>
                              {w.subs7d >= 0 ? '+' : ''}{fmtNum(w.subs7d)} subs
                            </span>
                          )}
                          <span className="text-secondary font-normal">· partial</span>
                        </>
                      ) : (
                        <>
                          <span className="font-bold tabular-nums" style={{ color: w.views7d != null ? (w.views7d > 0 ? '#0C6A3F' : w.views7d < 0 ? '#8A1F0C' : '#5d574e') : '#5d574e' }}>
                            {w.views7d != null ? `${w.views7d >= 0 ? '+' : ''}${fmtNum(w.views7d)} views` : '— views'}
                          </span>
                          <span className="text-secondary">·</span>
                          <span className="font-bold tabular-nums" style={{ color: w.subs7d != null ? (w.subs7d > 0 ? '#0C6A3F' : w.subs7d < 0 ? '#8A1F0C' : '#5d574e') : '#5d574e' }}>
                            {w.subs7d != null ? `${w.subs7d >= 0 ? '+' : ''}${fmtNum(w.subs7d)} subs` : '— subs'}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* Cadence */}
          <div className="text-[14px] text-secondary mb-2">{card.cadenceLine}</div>

          {/* Impact */}
          {card.impact && card.impact.daysSinceTakeover >= 2 && (
            <div className="mt-2 pt-2 text-[14px] text-secondary" style={{ borderTop: `1px solid rgba(14,14,14,0.06)` }}>
              <span className="font-bold">Channel since takeover ({card.impact.daysSinceTakeover}d):</span>{' '}
              <span className="tabular-nums" style={{ color: card.impact.subsDelta != null ? (card.impact.subsDelta > 0 ? '#0C6A3F' : '#8A1F0C') : '#5d574e' }}>
                {card.impact.subsDelta != null ? `${card.impact.subsDelta >= 0 ? '+' : ''}${fmtNum(card.impact.subsDelta)} subs` : '— subs'}
              </span>
              {' · '}
              <span className="tabular-nums" style={{ color: card.impact.viewsDelta != null ? (card.impact.viewsDelta > 0 ? '#0C6A3F' : '#8A1F0C') : '#5d574e' }}>
                {card.impact.viewsDelta != null ? `${card.impact.viewsDelta >= 0 ? '+' : ''}${fmtNum(card.impact.viewsDelta)} views` : '— views'}
              </span>
            </div>
          )}

          {/* Watch */}
          <div className="text-[14px] text-secondary mt-2">
            Watch: {read.watch}
          </div>

          {/* Weekly snapshot history */}
          {api.weeklySnapshots && (
            <SnapshotHistory slug={card.slug} load={api.weeklySnapshots} />
          )}
        </div>
      )}

        </div>

      <aside className="min-w-0">
        {!!card.recentVideos?.length && <>
          <h4>Moving now</h4>
          <div className="vids">
            {card.recentVideos.map(v => <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
              <div className="min-w-0"><b>{v.title}</b><span>{v.recentGain != null ? <><span className="up">+{fmtNum(v.recentGain)} this week</span>, {fmtNum(v.views)} in all</> : `${fmtNum(v.views)} views`}</span></div>
            </a>)}
          </div>
        </>}
        {!!card.recentShorts?.length && <>
          <h4 className={card.recentVideos?.length ? 'mt-7' : ''}>{card.recentVideos?.length ? 'And in Shorts' : 'Moving now in Shorts'}</h4>
          <div className="shorts">
            {card.recentShorts.map(v => <a key={v.id} href={`https://www.youtube.com/shorts/${v.id}`} target="_blank" rel="noopener noreferrer" title={v.title} aria-label={v.title}>
              <ShortThumb id={v.id} />
              {v.recentGain != null ? <strong className="up">+{fmtNum(v.recentGain)}</strong> : <strong>{fmtNum(v.views)}</strong>}
            </a>)}
          </div>
        </>}
        {/* What put them in this order. */}
        {card.recentVideosNote && <p className="m-0 mt-4 text-[13px] text-secondary">{card.recentVideosNote}</p>}
      </aside>
      </div>

      {snapshot && <SnapshotModal name={card.name} text={snapshot} onClose={() => setSnapshot(null)} />}
    </article>
  );
}

/* One figure in the strip. Tone is only set where the colour means a
   direction of travel — a flat total is never green. */
/* ═══════════════════════════════════════════════════════════════════════
   THE READ PANEL

   The figures used to be a loose row inside one tinted strip: five
   numbers at the same size, separated by nothing but whitespace, with
   the sparkline pushed to the far end. Nothing told you where one
   measure ended and the next began, so the eye had to parse the labels
   to find the boundaries — which is the slowest possible way to read a
   number.

   Each measure is now its own cell, and the cell is laid out the way the
   live campaign pages lay theirs out: the figure first and large, the
   label under it in small caps, and a third line carrying whatever
   qualifies the number. /kol has had this shape for months —
   "6,158,580 / CAMPAIGN VIEWS / SINCE 12 AUG" — so adopting it here
   means the board and the campaign pages describe a channel in one
   visual language instead of two.

   That third line is also what lets the panel absorb detail it was
   previously spending whole components on. The long-form / Shorts split
   was a separate row of coloured pills; it is the thing that qualifies
   the upload count, so it sits under the upload count, exactly as /kol
   prints "DAY 60 · 27 SHORTS · 4 LONG-FORM".

   The cells sit on a grid, which is what lets the card take a varying
   number of measures. A channel with no seven-day movement prints four
   cells instead of six and the panel still looks built rather than
   gappy.
   ═══════════════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════════════
   THE VERTICAL THUMBNAIL, AND WHY IT NEEDS A FALLBACK

   oardefault.jpg is the endpoint that returns a Short's full 1080x1920
   frame, and the obvious way to show a Short at the shape it was shot.
   It is also missing far more often than its name suggests. Measured
   across 96 Shorts on the live board, 24 of them — a quarter — came back
   as the 120x90 grey placeholder, and they were unmistakably real
   Shorts: "#newartist #newmusic #bedroompop", "Carry live".

   Worse, the placeholder is served as HTTP 200. onError never fires, so
   a quarter of the row would have sat there as grey boxes with nothing
   in the console to say why.

   So the check is on the pixels, not the status: anything that loads at
   120x90 is the placeholder, and the tile falls back to hqdefault. That
   is a 16:9 frame centre-cropped into a 9:16 box, which is not what the
   Short looked like — but a crop of the real thing beats a grey
   rectangle, and it is what the rest of the board already shows.
   ═══════════════════════════════════════════════════════════════════════ */

function ShortThumb({ id }: { id: string }) {
  const [src, setSrc] = useState(`https://i.ytimg.com/vi/${id}/oardefault.jpg`);
  const fallback = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  return (
    <div className="relative rounded-lg overflow-hidden bg-sunken" style={{ aspectRatio: '9 / 16' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover transition-transform duration-300 group-hover/sh:scale-[1.03]"
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth <= 120 && img.naturalHeight <= 90) setSrc(fallback);
        }}
        onError={() => setSrc(fallback)}
      />
    </div>
  );
}

function StatCell({
  value, label, sub, tone,
}: {
  value: string;
  label: string;
  sub?: string | null;
  tone?: string;
}) {
  return (
    <div>
      <div
        className="bigtype text-[2.1rem] leading-none tabular-nums"
        style={{ color: tone ?? INK }}
      >
        {value}
      </div>
      <div className="text-[14px] font-semibold mt-1.5">
        {label}
      </div>
      {sub && (
        <div className="text-[14px] text-secondary mt-0.5">
          {sub}
        </div>
      )}
    </div>
  );
}

function TrendCell({
  data, stroke, fill,
}: { data: React.ComponentProps<typeof Sparkline>['data']; stroke: string; fill: string }) {
  return (
    <div className="col-span-2 sm:col-span-3 flex flex-col">
      <div className="flex-1 flex items-end min-h-[38px] w-full">
        <Sparkline data={data} width={320} height={38} stroke={stroke} fill={fill} stretch />
      </div>
      <div className="text-[14px] font-semibold mt-1.5">
        Subscribers, last 30 days
      </div>
    </div>
  );
}

// ─── Decision section header ────────────────────────────────────────────
export function DecisionSectionHeader({
  decision,
  subtitle,
  count,
}: {
  decision: DecisionLabel | 'BUILD' | 'HOLD';
  subtitle: string;
  count: number;
}) {
  const name = decision === 'PUSH' ? 'Build on this' : decision === 'FIX' ? 'Needs attention' : decision === 'BUILD' ? 'Getting going' : 'Worth a look';
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pb-3 mb-6 rule">
      <h2 className="bigtype m-0 text-[clamp(2rem,4.6vw,3rem)] leading-[.92]">{name}</h2>
      <p className="m-0 text-[15px] font-medium">{subtitle} <span className="text-secondary">{count} campaign{count === 1 ? '' : 's'}</span></p>
    </div>
  );
}
