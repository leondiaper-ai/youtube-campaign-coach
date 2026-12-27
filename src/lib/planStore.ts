/**
 * Plan Store — persistent campaign plan storage in KV.
 *
 * Every generated plan becomes a saved campaign page at /coach/[slug].
 * Over time this builds a proprietary campaign intelligence archive.
 *
 * KV key patterns:
 *   plan:{slug}              → SavedPlan (the full plan + metadata)
 *   plans:index              → PlanIndexEntry[] (lightweight list for archive)
 */

import type { GeneratedPlan, ChannelContext } from './planEngine';
import { repairLpAsSingle, repairPastYearlessSchedule, repairVaccinesSchedule } from './coach/repairVaccinesSchedule';

export class PlanStorageUnavailable extends Error {}

// ── Types ──────────────────────────────────────────────────────────────────

/** Source of a historical activity entry */
export type HistoricalSource = 'youtube_api' | 'kv_cache' | 'coach_archive' | 'manual';

/** Manual or auto-imported historical activity entry */
export type HistoricalActivity = {
  date: string;             // ISO date (yyyy-mm-dd) or partial (yyyy-mm)
  title: string;
  format: 'short' | 'video' | 'premiere' | 'live' | 'community' | 'bts' | 'lyric_video' | 'visualizer' | 'other';
  phase?: string;           // e.g. 'BUILD', 'RELEASE'
  status: 'completed' | 'live' | 'planned' | 'missing' | 'recommended';
  source: HistoricalSource;
  /** YouTube video ID if available */
  videoId?: string;
  /** View count if known */
  viewCount?: number;
};

/** Where the campaign's historical data came from */
export type CampaignDataCoverage = {
  /** Sources that contributed data */
  sources: HistoricalSource[];
  /** How far back the YouTube API data goes (ISO date) */
  apiCoverageFrom?: string;
  /** Whether the full campaign window is covered */
  fullCoverage: boolean;
  /** Human-readable coverage note */
  coverageNote: string;
};

export type SavedPlan = {
  slug: string;
  artist: string;
  campaignName: string;
  plan: GeneratedPlan;
  channelCtx: ChannelContext | null;
  createdAt: string;      // ISO timestamp
  updatedAt: string;      // ISO timestamp
  timelineText: string;   // original input — useful for re-generation
  /** Manually seeded or imported historical activity */
  historicalActivity?: HistoricalActivity[];
  /** Data coverage metadata */
  dataCoverage?: CampaignDataCoverage;
  /**
   * Which market's Content Planner created this. Absent means UK — plans
   * saved before markets existed are UK by definition.
   *
   * Deliberately a field and not part of the slug: the briefing route matches
   * plans to artists by scoring slug shape (exact / prefix / substring), so
   * appending a market to the slug would silently reassign existing UK plans
   * to the wrong artists.
   */
  market?: string;
};

export type PlanIndexEntry = {
  slug: string;
  artist: string;
  campaignName: string;
  createdAt: string;
  updatedAt: string;
  totalWeeks: number;
  eventCount: number;
  /** Channel state at time of generation */
  channelState?: string;
  /** Market that owns this plan. Absent means UK. */
  market?: string;
};

// ── KV client ─────────────────────────────────────────────────────────────

async function kv() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const { Redis } = await import('@upstash/redis');
    return new Redis({ url, token });
  } catch {
    return null;
  }
}

// ── Slug generation ────────────────────────────────────────────────────────

export function generateSlug(artist: string, campaignName: string): string {
  const base = `${artist}-${campaignName}`
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'campaign';
}

// ── CRUD operations ────────────────────────────────────────────────────────

const INDEX_KEY = 'plans:index';
const planKey = (slug: string) => `plan:${slug}`;

export async function savePlan(
  slug: string,
  artist: string,
  plan: GeneratedPlan,
  channelCtx: ChannelContext | null,
  timelineText: string,
  /** Market whose Content Planner saved this. Defaults to UK. */
  market?: string,
): Promise<SavedPlan> {
  const store = await kv();
  const now = new Date().toISOString();

  const saved: SavedPlan = {
    slug,
    artist,
    campaignName: plan.campaignName,
    plan,
    channelCtx,
    createdAt: now,
    updatedAt: now,
    timelineText,
    ...(market ? { market } : {}),
  };

  if (!store) throw new PlanStorageUnavailable('Campaign storage is unavailable. Try saving again in a moment.');

  // Check if updating existing
  const existing = await store.get(planKey(slug)) as SavedPlan | null;
  if (existing) {
    saved.createdAt = existing.createdAt;
    // A plan does not change hands on edit. If the caller did not name a
    // market, keep whatever the plan already had rather than silently
    // re-homing an Australian campaign to the UK default.
    if (!market && existing.market) saved.market = existing.market;
    if (existing.historicalActivity) saved.historicalActivity = existing.historicalActivity;
    if (existing.dataCoverage) saved.dataCoverage = existing.dataCoverage;
    const previousEvents = repairPastYearlessSchedule(repairVaccinesSchedule(existing)).plan.events;
    for (const event of plan.events) {
      const previous = previousEvents.find(e => e.videoId && e.dateISO === event.dateISO && e.title === event.title);
      if (previous && !event.videoId) event.videoId = previous.videoId;
    }
  }

  // Write the campaign and its index entry together.
  const index = ((await store.get(INDEX_KEY)) as PlanIndexEntry[] | null) ?? [];
  const entry: PlanIndexEntry = {
    slug,
    artist,
    campaignName: plan.campaignName,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
    totalWeeks: plan.totalWeeks,
    eventCount: plan.events.length,
    channelState: channelCtx?.state,
    ...(saved.market ? { market: saved.market } : {}),
  };

  const next = [
    entry,
    ...index.filter((e) => e.slug !== slug),
  ];
  await store.multi().set(planKey(slug), saved).set(INDEX_KEY, next).exec();

  return saved;
}

export async function loadPlan(slug: string): Promise<SavedPlan | null> {
  const store = await kv();
  if (!store) return null;
  const saved = await store.get<SavedPlan>(planKey(slug));
  return saved ? repairLpAsSingle(repairPastYearlessSchedule(repairVaccinesSchedule(saved))) : null;
}

const isLabelPlan = (p: Pick<PlanIndexEntry, 'slug' | 'market'>) => !!p.market?.toLowerCase().startsWith('label-') || p.slug.includes('--label-');

/**
 * Every saved plan except the labels' own, which only their pages may show. Ask for those with `labels: true`,
 * and only where the address has already been checked for that label's login.
 */
export async function listPlans({ labels = false }: { labels?: boolean } = {}): Promise<PlanIndexEntry[]> {
  const store = await kv();
  if (!store) return [];
  const index = ((await store.get(INDEX_KEY)) as PlanIndexEntry[] | null) ?? [];
  // Most recent first
  return index.filter(p => labels || !isLabelPlan(p)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function updateSavedPlan(
  slug: string,
  updates: Partial<Pick<SavedPlan, 'plan' | 'campaignName' | 'timelineText'>>,
): Promise<SavedPlan | null> {
  const store = await kv();
  if (!store) return null;

  const existing = (await store.get(planKey(slug))) as SavedPlan | null;
  if (!existing) return null;

  const updated: SavedPlan = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  // Renaming the campaign keeps the slug/URL stable but updates every place the
  // name surfaces: the SavedPlan, the embedded plan, and the archive index.
  const rename = typeof updates.campaignName === 'string' && updates.campaignName.trim();
  if (rename) {
    const name = updates.campaignName!.trim();
    updated.campaignName = name;
    updated.plan = { ...updated.plan, campaignName: name };
  }
  await store.set(planKey(slug), updated);

  // Update index timestamp (and name, if renamed)
  const index = ((await store.get(INDEX_KEY)) as PlanIndexEntry[] | null) ?? [];
  const idx = index.findIndex((e) => e.slug === slug);
  if (idx >= 0) {
    index[idx].updatedAt = updated.updatedAt;
    if (rename) index[idx].campaignName = updated.campaignName;
    await store.set(INDEX_KEY, index);
  }

  return updated;
}

export async function deletePlan(slug: string): Promise<void> {
  const store = await kv();
  if (!store) throw new Error('Campaign storage is unavailable');
  await store.del(planKey(slug));
  const index = ((await store.get(INDEX_KEY)) as PlanIndexEntry[] | null) ?? [];
  await store.set(INDEX_KEY, index.filter((e) => e.slug !== slug));
}
