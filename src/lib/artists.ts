// ─────────────────────────────────────────────────────────────────────────────
// 5-STATE CHANNEL SYSTEM — one state, one reason, one action. No ambiguity.
// Conversion-aware: WEAK CONVERSION catches views-up-but-subs-flat.
// ─────────────────────────────────────────────────────────────────────────────
export type ChannelState = 'HEALTHY' | 'WEAK CONVERSION' | 'BUILDING' | 'AT RISK' | 'COLD';

/** @deprecated Use ChannelState instead. Kept only for type compatibility during migration. */
export type Status = ChannelState;

/**
 * Core Artist record.
 *
 * IMPORTANT: this is intentionally minimal. Everything about the channel
 * (subs, views, uploads, cadence, status, watcher reads, next actions) comes
 * from the live YouTube Data API via fetchChannelSnap(). Campaign info
 * (nextMomentLabel/Date, campaign name) comes from a live Coach plan. No
 * fake strings are stored here.
 */
/** Artist relationship type — controls which features apply */
export type ArtistType = 'managed' | 'observed' | 'external';

/** Revenue ownership — only "virgin" artists get value/revenue calculations */
export type ArtistOwnership = 'virgin' | 'observed';

export type Artist = {
  slug: string;
  name: string;
  channelHandle?: string;
  phase: 'PRE' | 'START' | 'RELEASE' | 'PUSH' | 'PEAK' | 'SUSTAIN';
  /** Relationship: managed = Virgin, observed = monitoring, external = benchmark */
  artistType?: ArtistType;
  /** Revenue ownership: only "virgin" artists get value calculations.
   *  Missing = "observed" (no revenue displayed). */
  ownership?: ArtistOwnership;
  // Optional plan metadata — present only when a real Coach timeline exists.
  campaign?: string;
  nextMomentLabel?: string;
  nextMomentDate?: string;
  // Campaign-period tracking: ISO date (yyyy-mm-dd) of the first post/short
  // that kicked off the active campaign. Used to compute growth since start.
  campaignStartDate?: string;
  /**
   * Which VMG markets work this artist, e.g. ['uk'] or ['uk','au'].
   *
   * A list rather than a single value because a global act can be actively
   * campaigned by more than one team, each with its own timeline and its own
   * pins. Absent means UK — see `artistMarkets()` in market.ts. That default
   * is load-bearing: it is why introducing markets required no rewrite of
   * existing records and no change to UK behaviour.
   */
  markets?: string[];
  // Marks this artist as user-added (vs a built-in seed entry).
  custom?: boolean;
  // Ad-hoc collab video IDs — videos uploaded to OTHER channels that feature
  // this artist. Added manually when you know a collab dropped. Zero quota
  // cost (fetched via videos.list at 1 unit per batch of 50).
  collabs?: string[];
};

/** Check if an artist is Virgin Managed (default for built-in artists) */
export function isManaged(a: Artist): boolean {
  return (a.artistType ?? 'managed') === 'managed';
}

/** Check if an artist is Virgin-owned (eligible for value/revenue calculations) */
export function isVirginOwned(a: Artist): boolean {
  return a.ownership === 'virgin';
}

export const ARTISTS: Artist[] = [
  {
    slug: 'ezra-collective',
    name: 'Ezra Collective',
    phase: 'PRE',
    channelHandle: '@ezracollective',
    artistType: 'managed',
    ownership: 'virgin',
  },
  {
    slug: 'k-trap',
    name: 'K-Trap',
    phase: 'PUSH',
    channelHandle: '@KTrap1',
    artistType: 'managed',
    ownership: 'virgin',
    campaign: 'TRAPO 2',
    campaignStartDate: '2026-03-22',
    collabs: ['B63BXwhzzjI'],
  },
  {
    slug: 'tom-odell',
    name: 'Tom Odell',
    phase: 'START',
    channelHandle: '@tomodell',
    artistType: 'managed',
    ownership: 'virgin',
  },
  {
    slug: 'bad-omens',
    name: 'Bad Omens',
    phase: 'PEAK',
    channelHandle: 'UCre_5futd_kGkrSlL83n3pw',
    artistType: 'managed',
    ownership: 'virgin',
  },
  {
    slug: 'james-blake',
    name: 'James Blake',
    phase: 'SUSTAIN',
    channelHandle: '@jamesblake',
    artistType: 'managed',
    ownership: 'virgin',
  },
  {
        slug: 'tovelomusic',
        name: 'Tove Lo',
        phase: 'PUSH',
        channelHandle: '@tovelomusic',
        artistType: 'managed',
        ownership: 'virgin',
        campaign: 'Tove Lo',
        campaignStartDate: '2026-05-01',
        nextMomentLabel: 'des fleurs x stromae — Official Video Premiere',
        nextMomentDate: '2026-06-20',
  },
];

/**
 * Merge hardcoded + custom artist lists. Custom fields override hardcoded
 * (e.g. campaignStartDate set via API takes precedence over a missing one
 * in the ARTISTS array). Non-overlapping artists are appended.
 */
export function mergeArtistLists(
  hardcoded: Artist[],
  custom: Artist[],
): Artist[] {
  const map = new Map<string, Artist>();
  for (const a of hardcoded) map.set(a.slug, { ...a });
  for (const c of custom) {
    const existing = map.get(c.slug);
    if (existing) {
      // Merge: custom fields win, but keep hardcoded fields the custom entry lacks
      map.set(c.slug, { ...existing, ...c });
    } else {
      map.set(c.slug, { ...c });
    }
  }
  return Array.from(map.values());
}

export const STATUS_RANK: Record<ChannelState, number> = {
  'COLD': 0,
  'AT RISK': 1,
  'WEAK CONVERSION': 2,
  'BUILDING': 3,
  'HEALTHY': 4,
};

export const STATUS_COLOR: Record<ChannelState, { bg: string; fg: string; dot: string }> = {
  'HEALTHY':          { bg: '#E6F8EE', fg: '#0C6A3F', dot: '#1FBE7A' },
  'WEAK CONVERSION':  { bg: '#FFEAD6', fg: '#8A4A1A', dot: '#F08A3C' },
  'BUILDING':         { bg: '#FFF5D6', fg: '#7A5A00', dot: '#FFD24C' },
  'AT RISK':          { bg: '#FFEAD6', fg: '#8A4A1A', dot: '#F08A3C' },
  'COLD':             { bg: '#FFE2D8', fg: '#8A1F0C', dot: '#FF4A1C' },
};

export type TopComment = {
  text: string;
  likeCount: number;
  authorName: string;
};

/** Companion detection confidence level */
export type CompanionConfidence = 'confirmed' | 'likely' | 'none';

export type RecentUpload = {
  id: string;
  title: string;
  description: string;
  publishedAt: string;
  durationSec: number;
  live: 'none' | 'upcoming' | 'live';
  scheduledStart: string | null;
  /** Actual start time from liveStreamingDetails — confirms a premiere/live broadcast happened */
  actualStart: string | null;
  captions: boolean;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  /** Whether the API actually returned an engagement counter; old coerced zeroes are unknown. */
  engagementAvailability?: { likes: boolean; comments: boolean };
  /** Original uploader, including linked artist-channel videos. */
  uploaderChannelId?: string;
  /** Included through an explicitly reviewed release-source register. */
  auditReviewedRelease?: boolean;
  // ── Companion confidence (fuzzy matching) ──
  shortCompanion?: CompanionConfidence;
  lyricCompanion?: CompanionConfidence;
  visualizerCompanion?: CompanionConfidence;
  audioCompanion?: CompanionConfidence;
  // Legacy boolean flags — kept for backward compat, derived from companion confidence
  hasLyricSibling?: boolean;
  hasVisualizerSibling?: boolean;
  hasAudioSibling?: boolean;
  hasShortSibling?: boolean;
  isTopPerformer?: boolean;
  topComments?: TopComment[];
  /** True when this video was fetched from another channel via the collabs config */
  isCollab?: boolean;
  /** Channel title of the channel that uploaded this collab video */
  collabChannel?: string;
};

export type LiveSnap = {
  channelId?: string;
  title?: string;
  handle?: string;
  subs?: number;
  views?: number;
  uploads30d?: number;
  lastUploadAt?: string | null;
  thumbnail?: string;
  recentUploads?: RecentUpload[];
  topEverVideos?: RecentUpload[];
  shorts30d?: number;
  upcomingCount?: number;
  captionsMissing30d?: number;
  missingCaptionsVideos?: { id: string; title: string; viewCount: number }[];
  error?: string;
};

export type Derived = {
  status: ChannelState;
  reason: string;     // one-line WHY for this state
  nextAction: string; // one clear action
  watcherRead: string;
};

export type DeriveCtx = {
  daysToNextMoment?: number | null;
  phase?: Artist['phase'];
  /** 7-day subscriber delta — enables conversion-aware status when provided */
  subs7Delta?: number | null;
  /** 7-day view delta — enables conversion-aware status when provided */
  views7Delta?: number | null;
};

export function daysSince(iso?: string | null) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

/**
 * YouTube rounds public subscriber counts down to three significant figures, so a
 * 13M channel only appears to move in steps of 100,000. This is that step.
 */
export function subsStep(subs: number): number {
  return subs < 1000 ? 1 : 10 ** (Math.floor(Math.log10(subs)) - 2);
}

/**
 * Can we honestly say subscribers stood still while views came in?
 * Only when the count is fine-grained enough to have shown a gain. We allow for one
 * hidden subscriber per 1,000 views (our threshold, not YouTube's); past that, "+0" means
 * "too small to see", not "flat". No reading at all is never flat.
 */
export function subsReadFlat(subs: number | null | undefined, subs7: number | null | undefined, views7: number | null | undefined): boolean {
  if (subs == null || subs7 == null || views7 == null || subs7 > 0) return false;
  return subsStep(subs) <= Math.max(1, views7 / 1000);
}

/**
 * Derive ONE clear channel state from live YouTube data.
 *
 * Conversion-aware when ctx.subs7Delta / ctx.views7Delta are provided:
 *  COLD              → 0 uploads in 60+ days (or no data at all)
 *  AT RISK           → 0 uploads in 30 days, OR very sparse cadence
 *  WEAK CONVERSION   → views strong but subs flat — attention not converting
 *  BUILDING          → Some activity but inconsistent
 *  HEALTHY           → Cadence + conversion both positive
 */
export function deriveFromLive(live: LiveSnap, ctx: DeriveCtx = {}): Derived | null {
  if (live.subs == null) return null;
  const u = live.uploads30d ?? 0;
  const last = daysSince(live.lastUploadAt);

  // ── COLD: silent channel ──────────────────────────────────────────────
  if (last == null || last >= 60 || (u === 0 && (last == null || last >= 30))) {
    const reason = last != null
      ? `No uploads in ${last} days`
      : 'No upload data';
    return {
      status: 'COLD',
      reason,
      watcherRead: reason,
      nextAction: 'Reawaken the page with 2–3 catalogue Shorts this week',
    };
  }

  // ── AT RISK: channel cooling off ──────────────────────────────────────
  if (u === 0 || (last > 30) || (u < 2 && last > 14)) {
    const reason = u === 0
      ? `No uploads in 30 days`
      : `Slowing down: ${u} upload${u === 1 ? '' : 's'} in 30 days, the last ${last} days ago`;
    return {
      status: 'AT RISK',
      reason,
      watcherRead: reason,
      nextAction: u === 0
        ? 'Ship something this week — a Short or Community Post'
        : 'Add a Short or Premiere this week to rebuild cadence',
    };
  }

  // ── Conversion-aware states (when delta data is available) ────────────
  const viewsStrong = ctx.views7Delta != null && ctx.views7Delta > 5000;
  const viewsUp = ctx.views7Delta != null && ctx.views7Delta > 0;
  const subsFlat = subsReadFlat(live.subs, ctx.subs7Delta, ctx.views7Delta);

  // ── WEAK CONVERSION: views converting but subs not ────────────────────
  if (u >= 3 && viewsStrong && subsFlat) {
    return {
      status: 'WEAK CONVERSION',
      reason: `Plenty of views, but subscribers haven’t moved this week`,
      watcherRead: `${u} uploads in 30d driving views, but subscriber growth is flat. Content is reaching people but not building connection.`,
      nextAction: 'Go deeper — post a breakdown, BTS, or artist-led context piece',
    };
  }

  // ── HEALTHY: cadence + conversion both positive ───────────────────────
  if (u >= 5 && last <= 7 && (!viewsStrong || !subsFlat)) {
    const reason = `Posting often: ${u} uploads in 30 days`;
    return {
      status: 'HEALTHY',
      reason,
      watcherRead: reason,
      nextAction: 'Maintain current approach — don\'t add complexity while it\'s working',
    };
  }

  // Catch: high cadence but mild view growth with flat subs
  if (u >= 5 && last <= 7 && viewsUp && subsFlat) {
    return {
      status: 'WEAK CONVERSION',
      reason: `Plenty of views, but subscribers haven’t moved this week`,
      watcherRead: `Cadence is strong but subscriber growth is flat. Content is discoverable but not compelling enough to convert.`,
      nextAction: 'Add a deeper content piece — track breakdown, studio session, or artist-led moment',
    };
  }

  // ── BUILDING: active but inconsistent ─────────────────────────────────
  const reason = last > 7
    ? `${u} ${u === 1 ? 'upload' : 'uploads'} in 30 days, the last ${last} days ago`
    : `${u} ${u === 1 ? 'upload' : 'uploads'} in 30 days`;
  return {
    status: 'BUILDING',
    reason,
    watcherRead: reason,
    nextAction: u >= 3
      ? 'Lock weekly cadence — aim for 5+ uploads per month'
      : 'Add 2–3 Shorts this week to establish consistent cadence',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL CLASSIFICATION — 4 categories for grouping and filtering
// Maps the 5-state ChannelState to 4 board-level classifications.
// ─────────────────────────────────────────────────────────────────────────────
export type ArtistClassification = 'GROWING' | 'WEAK_CONVERSION' | 'UNDERFED' | 'COLD';

export const CLASSIFICATION_LABEL: Record<ArtistClassification, string> = {
  GROWING: 'Growing',
  WEAK_CONVERSION: 'Weak Conversion',
  UNDERFED: 'Underfed',
  COLD: 'Cold',
};

export const CLASSIFICATION_STYLE: Record<ArtistClassification, { bg: string; fg: string; dot: string }> = {
  GROWING:         { bg: '#E6F8EE', fg: '#0C6A3F', dot: '#1FBE7A' },
  WEAK_CONVERSION: { bg: '#FFEAD6', fg: '#8A4A1A', dot: '#F08A3C' },
  UNDERFED:        { bg: '#FFF5D6', fg: '#7A5A00', dot: '#FFD24C' },
  COLD:            { bg: '#FFE2D8', fg: '#8A1F0C', dot: '#FF4A1C' },
};

export const CLASSIFICATION_RANK: Record<ArtistClassification, number> = {
  COLD: 0,
  UNDERFED: 1,
  WEAK_CONVERSION: 2,
  GROWING: 3,
};

/**
 * Classify an artist into one of four categories based on channel state
 * and live metrics. Used for grouping on the All Artists page and for
 * system-level summaries.
 */
export function classifyArtist(
  status: ChannelState,
  uploads30d: number,
): ArtistClassification {
  if (status === 'COLD') return 'COLD';
  if (status === 'WEAK CONVERSION') return 'WEAK_CONVERSION';
  // Underfed: active channel but starved of content
  if (status === 'AT RISK') return 'UNDERFED';
  if (status === 'BUILDING' && uploads30d < 3) return 'UNDERFED';
  // Everything else (HEALTHY, active BUILDING) = Growing
  return 'GROWING';
}

/**
 * Channel view totals only ever go up, so a negative change between two
 * snapshots is a data artefact — a corrected total, a spam purge, or a stale
 * baseline — not views the campaign actually lost. Returning null lets the UI
 * say the totals are still updating rather than printing "-32M views", which
 * reads as a catastrophic result and isn't traceable to anything real.
 *
 * Subscriber deltas are deliberately NOT passed through this: unsubscribes are
 * genuine and a negative subscriber number is a real, reportable movement.
 */
export function trustedViewDelta(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n) || n < 0) return null;
  return n;
}

/** When a week of views ended, for one YouTube is late with: "22 Dec". */
export const weekEnded = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** 2K, never 2.0K: a page that writes it both ways looks like two pages. */
const tidy = (n: number, places: number) => String(Number(n.toFixed(places)));
export function fmtNum(n: number) {
  // Compact on the magnitude, then re-apply the sign. Comparing the raw value
  // meant negatives failed both thresholds and printed unabbreviated
  // (e.g. "-31856183" instead of "-32M").
  const sign = n < 0 ? '-' : '';
  const v = Math.abs(n);
  /* Without the billions branch a channel past a billion views printed as
     "2176M", which reads as a typo and has to be counted on fingers. Plenty
     of the roster is over 1B, so this is the normal case for the biggest
     artists, not an edge one.

     The thresholds are set just BELOW each power rather than at it, because
     rounding happens after the branch is chosen: 999,999,999 passes the
     "under a billion" test, then rounds up inside the millions branch and
     prints "1000M". Same one magnitude down, where 999,500 prints "1000K".
     Choosing the unit on the value as it will be ROUNDED, not as it is,
     removes both. */
  if (v >= 999_500_000) return sign + tidy(v / 1_000_000_000, v >= 10_000_000_000 ? 0 : 2) + 'B';
  if (v >= 999_500) return sign + tidy(v / 1_000_000, v >= 10_000_000 ? 0 : 1) + 'M';
  if (v >= 999.5) return sign + tidy(v / 1_000, v >= 10_000 ? 0 : 1) + 'K';
  return String(n);
}
