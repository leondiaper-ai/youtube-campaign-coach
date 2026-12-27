'use client';

/**
 * CampaignBehaviour V5 — Content Intelligence Timeline
 *
 * Design principle: WHAT DID WE POST? → WHAT HAPPENED TO MOMENTUM?
 *
 * Five visual concepts, in strict hierarchy:
 *   1. VIEW MOMENTUM — 7-day rolling average, clean hero line (SIGNAL red) — BIGGER
 *   2. CONTENT MOMENTS — Long-form markers with TWO-LINE labels (format + title)
 *   3. SHORTS RHYTHM — Grouped neutral markers with HOVER tooltips
 *   4. SUBSCRIBER MOVEMENT — Secondary sparkline strip beneath
 *   5. FOLLOW-UP WINDOW — Highlighted region on Day+7 to Day+14 for selected upload
 *
 * No dual axes. No large legend. No gap shading.
 * One headline insight above the chart.
 * A marketing team should understand the story in 5–10 seconds.
 *
 * V5 changes from V4:
 *  - 44% larger views chart area
 *  - Two-line content markers (format label + short title)
 *  - Label collision avoidance (stagger above/below)
 *  - Shorts hover tooltip (HTML overlay)
 *  - Enhanced detail panel with follow-up window
 *  - Follow-up window highlight on chart
 *  - Improved headline generator
 *  - PNG export updates
 */

import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from 'react';
import { fmtNum } from '@/lib/artists';
import { Glow } from '@/components/ui/Glow';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import './board.css';
import { FORMAT_COLORS, SHORT_TYPE_LABELS, type UploadFormat, type ClassifiedUpload, type ShortType } from '@/lib/formatClassifier';

// ── Design tokens ────────────────────────────────────────────────────────

const INK    = '#0E0E0E';
const PAPER  = '#FAF7F2';
const BONE   = '#E8E3DA';
const SMOKE  = '#6A645B';
const GHOST  = '#D4CFC6';
const SIGNAL = '#FF4A1C';
const MINT   = '#1FBE7A';
const SUN    = '#FFD24C';
const ELECTRIC = '#2C25FF';

// ── Types ────────────────────────────────────────────────────────────────

type VelocityPoint = {
  date: string;
  dailyViewGain: number | null;
  rollingAvg7d: number | null;
};

type SubsPoint = {
  date: string;
  dailySubGain: number | null;
  rollingAvg7d: number | null;
};

type ContentGap = {
  startDate: string;
  endDate: string;
  durationDays: number;
  type: 'all_content' | 'longform_only';
};

type Milestone = {
  date: string;
  label: string;
  type: 'campaign_start' | 'single' | 'album' | 'ep' | 'milestone';
};

type FormatBreakdown = {
  format: UploadFormat;
  meta: { label: string; shortLabel: string; isShort: boolean; isLongform: boolean };
  count: number;
  totalViews: number;
  avgViews: number;
  medianViews: number;
  recentDirection: 'accelerating' | 'stable' | 'declining' | 'insufficient';
};

type UploadObservation = {
  uploadId: string;
  title: string;
  shortTitle: string;
  format: UploadFormat;
  publishedAt: string;
  viewsBefore7d: number | null;
  viewsAfter7d: number | null;
  viewsAfter14d: number | null;
  subsBefore7d: number | null;
  subsAfter7d: number | null;
  subsAfter14d: number | null;
  viewVelocityChange: number | null;
  subsVelocityChange: number | null;
  nextUpload: { title: string; format: UploadFormat; daysAfter: number } | null;
  nextLongform: { title: string; format: UploadFormat; daysAfter: number } | null;
  followUpWindow: {
    uploads: { title: string; format: UploadFormat; shortTitle: string; daysAfter: number; isLongform: boolean }[];
    longformCount: number;
    shortsCount: number;
    summary: string;
  } | null;
  followUpSignal: '✓ Long-form follow-up' | 'Shorts only' | 'No follow-up activity';
  observation: string;
};

type Learning = {
  text: string;
  evidence: string;
  confidence: 'observation' | 'pattern' | 'strong';
};

type Baseline = {
  period: { start: string; end: string; days: number };
  avgDailyViews: number | null;
  avgDailySubs: number | null;
  weeklyViews: number | null;
  weeklySubs: number | null;
};

type AvailableWindow = {
  days: number;
  label: string;
  available: boolean;
};

type ChannelStats = {
  totalSubs: number | null;
  totalViews: number | null;
  subsPerMille: number | null;
  weeklyAvgViews: number | null;
};

type BehaviourData = {
  artist: { slug: string; name: string; channelState?: string };
  channelStats?: ChannelStats;
  picture?: string | null;
  look?: (CampaignLook & { line: string }) | null;
  observationWindow: { startDate: string; endDate: string; days: number; label: string };
  projectedEndDate: string | null;
  viewVelocity: VelocityPoint[];
  subscriberGains: SubsPoint[];
  uploads: ClassifiedUpload[];
  gaps: ContentGap[];
  milestones: Milestone[];
  formatBreakdown: FormatBreakdown[];
  learnings: Learning[];
  uploadObservation: UploadObservation | null;
  baseline: Baseline | null;
  availableWindows: AvailableWindow[];
  lastUpdated: string;
};

type Props = { slug: string; artistName: string };

type ShortGroupData = {
  x: number;
  count: number;
  uploads: ClassifiedUpload[];
  centerDate: string;
};

// ── Helpers ──────────────────────────────────────────────────────────────

const formatNum = fmtNum;

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function dateToX(date: string, startDate: string, endDate: string, width: number): number {
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  const current = new Date(date.slice(0, 10)).getTime();
  const range = end - start;
  if (range <= 0) return 0;
  return ((current - start) / range) * width;
}

/* ── THE FORMAT BULLET ────────────────────────────────────────────────────
   Every upload on the event lane is a filled circle carrying its own
   format code — OMV, LYR, VIS, LIVE — the way a transit map numbers its
   lines. It replaces a vocabulary of six abstract shapes (circle, diamond,
   square, star, triangle, inverted triangle) that this chart had no legend
   to explain, so a diamond meant "lyric video" only to whoever wrote it.

   Three things follow from putting the code inside the marker:

   1. IT NAMES ITSELF. A reader needs no legend and no hover.
   2. COLOUR STOPS CARRYING THE MEANING ALONE. Code and colour say the same
      thing twice, so the lane survives colour blindness and greyscale.
   3. THE LABEL LANE EMPTIES. The format label used to sit beside the
      marker as its own line of text, competing with the song title for
      the same strip. With it inside the circle, the title gets the lane
      to itself — which is why fewer titles are now hidden for collision.

   Font size steps down with code length so four characters still sit
   inside the circle rather than spilling over the edge. AUD keeps the
   hollow treatment it had as a shape: audio-only is the one format that
   is an absence of picture, and the ring says so.
   ─────────────────────────────────────────────────────────────────────── */

/* ── FITTING THE CODE TO THE CIRCLE ───────────────────────────────────────
   Deriving a font size from an assumed character width does not work here.
   The codes are not average text: OMV is three of the widest capitals in
   the alphabet and measured 23px inside a 21px circle, while LF at the
   same size left 7px of slack. Any single ratio is wrong for both.

   So the width is declared rather than predicted. `textLength` with
   `lengthAdjust="spacingAndGlyphs"` tells the renderer the exact width the
   string must occupy, and it condenses or opens the glyphs to hit it —
   measuring the real font instead of guessing at it. Two things follow:
   the code cannot overflow the circle whatever letters it contains, and
   every three-character code is now exactly as wide as every other, which
   is the discipline the markers were missing.

   Font size is then free to be set for height alone. */

const BULLET_WIDTH: Record<number, number> = { 2: 1.15, 3: 1.55, 4: 1.8 };
const BULLET_SIZE: Record<number, number> = { 1: 1.05, 2: 0.8, 3: 0.68, 4: 0.6 };

function bulletText(code: string, r: number): { fontSize: number; textLength?: number } {
  const n = Math.min(4, Math.max(1, code.length));
  const fontSize = Math.round(r * (BULLET_SIZE[n] ?? 0.6) * 10) / 10;
  const w = BULLET_WIDTH[n];
  return w ? { fontSize, textLength: Math.round(r * w * 10) / 10 } : { fontSize };
}

function FormatBullet({
  format, code, cx, cy, r, emphasis = false,
}: {
  format: UploadFormat;
  code: string;
  cx: number;
  cy: number;
  r: number;
  emphasis?: boolean;
}) {
  const color = FORMAT_COLORS[format];
  const hollow = format === 'audio';
  const { fontSize, textLength } = bulletText(code, r);
  return (
    <g>
      <circle
        cx={cx} cy={cy} r={r}
        fill={hollow ? 'white' : color}
        stroke={color}
        strokeWidth={hollow ? 2 : emphasis ? 1.5 : 0}
      />
      <text
        x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
        fontSize={fontSize} fontWeight={700} fill={hollow ? color : 'white'}
        textLength={textLength} lengthAdjust={textLength ? 'spacingAndGlyphs' : undefined}
        style={{ pointerEvents: 'none', userSelect: 'none' } as React.CSSProperties}
      >
        {code}
      </text>
    </g>
  );
}

// ── Headline generator (V5 — behaviour-focused) ─────────────────────────

function generateHeadline(data: BehaviourData): string {
  const vel = data.viewVelocity.filter((v) => v.rollingAvg7d != null);
  // A channel people watch doesn't drop to nothing. Those last days are YouTube not having updated the total yet.
  if ((data.channelStats?.totalViews ?? 0) >= 100_000) while (vel.length && !vel[vel.length - 1].rollingAvg7d) vel.pop();
  const uploads = data.uploads;
  const longform = uploads.filter((u) => u.formatMeta.isLongform);
  const shorts = uploads.filter((u) => u.format === 'short');

  if (vel.length < 7) {
    if (uploads.length === 0) return 'Nothing posted in this period.';
    return `${uploads.length} upload${uploads.length !== 1 ? 's' : ''} in ${data.observationWindow.days} days.`;
  }

  // Split velocity into thirds for trend detection
  const third = Math.max(3, Math.floor(vel.length / 3));
  const recent = vel.slice(-third);
  const earlier = vel.slice(0, third);

  const recentAvg = recent.reduce((s, v) => s + (v.rollingAvg7d ?? 0), 0) / recent.length;
  const earlierAvg = earlier.reduce((s, v) => s + (v.rollingAvg7d ?? 0), 0) / earlier.length;

  const change = earlierAvg > 100 ? (recentAvg - earlierAvg) / earlierAvg : 0;

  const lastUpload = uploads.length > 0 ? uploads[uploads.length - 1] : null;
  const daysSince = lastUpload
    ? Math.round(
        (new Date(data.observationWindow.endDate).getTime() -
          new Date(lastUpload.publishedAt).getTime()) /
          86400000,
      )
    : null;

  const sortedGaps = [...data.gaps]
    .filter((g) => g.type === 'all_content')
    .sort((a, b) => b.durationDays - a.durationDays);
  const longestGap = sortedGaps[0];

  const strongest = data.formatBreakdown
    .filter((f) => f.meta.isLongform && f.count >= 2)
    .sort((a, b) => b.avgViews - a.avgViews)[0];

  // Track upload sequence for pattern detection
  const recentLF = longform.slice(-3);
  const recentLFTitles = recentLF.map((u) => u.shortTitle).filter(Boolean);

  // Rising + content — reference specific content
  if (change > 0.15 && longform.length >= 2) {
    if (strongest && recentLFTitles.length > 0) {
      return `Views are up over this period. Best format: ${strongest.meta.label.toLowerCase()}. Latest full video: ${recentLFTitles[recentLFTitles.length - 1]}.`;
    }
    if (strongest) {
      return `Views are up over this period. Best format: ${strongest.meta.label.toLowerCase()}.`;
    }
    return 'Views are up over this period.';
  }

  // Declining + gap — behaviour-focused
  if (change < -0.15 && longestGap && longestGap.durationDays >= 14) {
    if (daysSince != null && daysSince <= 7) {
      return `Views are down over this period, which had ${longestGap.durationDays} days with nothing posted. Uploads have started again.`;
    }
    return `Views are down over this period, which had ${longestGap.durationDays} days with nothing posted.`;
  }

  // Declining + recent inactivity
  if (change < -0.15 && daysSince != null && daysSince > 14) {
    const lastTitle = lastUpload?.shortTitle;
    if (lastTitle) {
      return `Views are down. The last upload was ${lastTitle}, ${daysSince} days ago.`;
    }
    return `Views are down. The last upload was ${daysSince} days ago.`;
  }

  // Declining generally
  if (change < -0.15) {
    return 'Views have drifted down over this period.';
  }

  // Shorts-heavy, few longform — reference pattern
  if (shorts.length > longform.length * 3 && longform.length <= 2 && shorts.length >= 5) {
    if (longform.length === 0) {
      return `${shorts.length} Shorts in this period, and no full videos.`;
    }
    return `${shorts.length} Shorts in this period, and only ${longform.length} full video${longform.length === 1 ? '' : 's'}.`;
  }

  // Stable + active — reference content
  if (Math.abs(change) <= 0.15 && uploads.length >= 5) {
    if (strongest) {
      return `Views are holding steady. Best format: ${strongest.meta.label.toLowerCase()}, at ${formatNum(strongest.avgViews)} views on average.`;
    }
    return 'Views are holding steady.';
  }

  // Very few uploads
  if (uploads.length <= 2) {
    return `Only ${uploads.length} upload${uploads.length !== 1 ? 's' : ''} in ${data.observationWindow.days} days.`;
  }

  // Default — mention cadence
  const daysSinceValues = uploads
    .map((u) => u.daysSincePrevious)
    .filter((d): d is number => d != null);
  if (daysSinceValues.length >= 2) {
    const avgCadence = daysSinceValues.reduce((s, d) => s + d, 0) / daysSinceValues.length;
    return `${uploads.length} uploads in ${data.observationWindow.days} days, about one every ${Math.max(1, Math.round(avgCadence))} day${Math.round(avgCadence) > 1 ? 's' : ''}.`;
  }

  return `${uploads.length} uploads in ${data.observationWindow.days} days.`;
}

// ── Chart layout constants (V5) ────────────────────────────────────────

const M = { left: 34, right: 24, top: 4, bottom: 4 };

const VIEWS_H   = 340;   // Hero: view momentum line area (expanded for full-screen feel)
const CONTENT_H = 80;    // Content markers zone (room for two-line labels + shorts)
const AXIS_H    = 20;    // Date tick labels
const SUBS_GAP  = 6;     // Gap between axis and subs strip
const SUBS_H    = 34;    // Subscriber sparkline strip

const LF_OFFSET = 18;    // Long-form marker Y within content zone
const SH_OFFSET = 60;    // Short marker Y within content zone

const TOTAL_CHART_H = VIEWS_H + CONTENT_H + AXIS_H + SUBS_GAP + SUBS_H;

// ── Label collision avoidance ──────────────────────────────────────────

function computeLabelPositions(
  longform: ClassifiedUpload[],
  toX: (date: string) => number,
): Map<string, 'above' | 'below' | 'hidden'> {
  /* ── WHY LABELS GET DROPPED ────────────────────────────────────────
     The old rule alternated above/below whenever two markers came within
     50px. That works for a pair and fails for a cluster: Ezra Collective
     released fifteen visualisers on one day, so a dozen labels landed on
     two lines at the same x and became a smear.

     A label that cannot be read is not information, it is texture. So
     each lane now remembers where its last label was placed and a label
     is only drawn when it clears that by MIN_GAP. The MARKER is always
     drawn — the event is never hidden, only its caption — and the title
     is still on hover.

     Densest-first would be wrong here: the earliest upload in a cluster
     is the release the rest orbit, so left-to-right keeps the label on
     the asset that opened the day. */
  const positions = new Map<string, 'above' | 'below' | 'hidden'>();
  const MIN_GAP = 72;

  const xs = longform
    .map((u) => ({ id: u.id, x: toX(u.publishedAt) }))
    .sort((p, q) => p.x - q.x);

  let lastBelow = -Infinity;
  let lastAbove = -Infinity;

  for (const { id, x } of xs) {
    if (x - lastBelow >= MIN_GAP) {
      positions.set(id, 'below');
      lastBelow = x;
    } else if (x - lastAbove >= MIN_GAP) {
      positions.set(id, 'above');
      lastAbove = x;
    } else {
      positions.set(id, 'hidden');
    }
  }

  return positions;
}

// ── Smooth curve helper (monotone cubic Hermite interpolation) ────────

/**
 * Convert an array of {x, y} points into a smooth SVG path using
 * monotone cubic Hermite splines (Fritsch–Carlson method).
 * Produces curves that pass through every data point and never overshoot
 * between points — ideal for time-series like Spotify's smooth lines.
 */
function toSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)} L${points[1].x.toFixed(1)},${points[1].y.toFixed(1)}`;
  }

  const n = points.length;

  // Step 1: compute secants (slopes between consecutive points)
  const delta: number[] = [];
  const h: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(points[i + 1].x - points[i].x);
    delta.push(h[i] === 0 ? 0 : (points[i + 1].y - points[i].y) / h[i]);
  }

  // Step 2: Fritsch–Carlson monotone tangent slopes
  const m: number[] = new Array(n);
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0; // flat at local extrema
    } else {
      m[i] = (delta[i - 1] + delta[i]) / 2;
    }
  }

  // Step 3: Fritsch–Carlson correction to ensure monotonicity
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(delta[i]) < 1e-12) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / delta[i];
      const beta = m[i + 1] / delta[i];
      const s = alpha * alpha + beta * beta;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        m[i] = t * alpha * delta[i];
        m[i + 1] = t * beta * delta[i];
      }
    }
  }

  // Step 4: build SVG cubic bezier path
  let path = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (points[i + 1].x - points[i].x) / 3;
    const cp1x = points[i].x + dx;
    const cp1y = points[i].y + m[i] * dx;
    const cp2x = points[i + 1].x - dx;
    const cp2y = points[i + 1].y - m[i + 1] * dx;
    path += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${points[i + 1].x.toFixed(1)},${points[i + 1].y.toFixed(1)}`;
  }

  return path;
}

/**
 * Build a smooth closed area path: smooth line + straight baseline close.
 */
function toSmoothArea(
  points: { x: number; y: number }[],
  baselineY: number,
): string {
  if (points.length < 2) return '';
  const line = toSmoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L${last.x.toFixed(1)},${baselineY.toFixed(1)} L${first.x.toFixed(1)},${baselineY.toFixed(1)} Z`;
}

// ── Story Chart ─────────────────────────────────────────────────────────

function StoryChart({
  data,
  startDate,
  endDate,
  projectedEndDate,
  width,
  hoveredDate,
  onHover,
  selectedUpload,
  onSelectUpload,
  baseline,
  onShortGroupHover,
  hoveredShortGroup,
}: {
  data: BehaviourData;
  startDate: string;
  endDate: string;
  projectedEndDate: string | null;
  width: number;
  hoveredDate: string | null;
  onHover: (date: string | null) => void;
  selectedUpload: string | null;
  onSelectUpload: (id: string | null) => void;
  baseline: Baseline | null;
  onShortGroupHover: (group: ShortGroupData | null, rect: DOMRect | null) => void;
  hoveredShortGroup: ShortGroupData | null;
}) {
  const chartW = width - M.left - M.right;
  const line = data.look?.line ?? SIGNAL;
  const svgH = TOTAL_CHART_H + M.top + M.bottom;

  // Use projected end date (future) to extend the chart x-axis for planning
  const effectiveEndDate = projectedEndDate || endDate;

  function toX(date: string) {
    return dateToX(date, startDate, effectiveEndDate, chartW);
  }

  // Compute the "today" line position for future projection
  const todayX = projectedEndDate ? toX(endDate) : null;
  const futureStartX = todayX != null ? Math.max(0, Math.min(chartW, todayX)) : null;

  // ── View velocity data ──
  const velocityValid = data.viewVelocity.filter((d) => d.rollingAvg7d != null);
  const velMax =
    velocityValid.length > 0
      ? Math.max(...velocityValid.map((d) => d.rollingAvg7d!))
      : 0;
  const velMin =
    velocityValid.length > 0
      ? Math.min(0, Math.min(...velocityValid.map((d) => d.rollingAvg7d!)))
      : 0;
  const velRange = velMax - velMin || 1;
  function velToY(val: number) {
    return VIEWS_H - ((val - velMin) / velRange) * VIEWS_H;
  }

  // View line + subtle area — smooth monotone cubic curves
  const velPoints = velocityValid.map((p) => ({
    x: toX(p.date),
    y: velToY(p.rollingAvg7d!),
  }));
  const velLine = toSmoothPath(velPoints);
  const velArea = toSmoothArea(velPoints, VIEWS_H);

  // ── Subscriber sparkline data ──
  const subsValid = data.subscriberGains.filter((d) => d.rollingAvg7d != null);
  const subsMax =
    subsValid.length > 0
      ? Math.max(...subsValid.map((d) => d.rollingAvg7d!))
      : 0;
  const subsMin =
    subsValid.length > 0
      ? Math.min(0, Math.min(...subsValid.map((d) => d.rollingAvg7d!)))
      : 0;
  const subsRange = subsMax - subsMin || 1;
  function subsToStripY(val: number) {
    return SUBS_H - ((val - subsMin) / subsRange) * SUBS_H;
  }

  // Subs sparkline — smooth monotone cubic curves
  const subsPoints = subsValid.map((p) => ({
    x: toX(p.date),
    y: subsToStripY(p.rollingAvg7d!),
  }));
  const subsSparkline = toSmoothPath(subsPoints);
  const subsSparkArea = toSmoothArea(subsPoints, SUBS_H);

  // ── Content markers ──
  const longform = data.uploads.filter((u) => u.formatMeta.isLongform);
  const shorts = data.uploads.filter((u) => u.format === 'short');

  // Group nearby shorts
  const shortGroups: ShortGroupData[] = [];
  for (const s of shorts) {
    const x = toX(s.publishedAt);
    const existing = shortGroups.find((g) => Math.abs(g.x - x) < 14);
    if (existing) {
      existing.count++;
      existing.uploads.push(s);
    } else {
      shortGroups.push({ x, count: 1, uploads: [s], centerDate: s.publishedAt });
    }
  }

  // ── Label collision avoidance ──
  const labelPositions = useMemo(
    () => computeLabelPositions(longform, toX),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [longform, startDate, endDate, chartW],
  );

  // ── Impact window highlights (Day 0–7 + Day 7–14) ──
  const windowHighlights = useMemo(() => {
    if (!selectedUpload) return null;
    const upload = data.uploads.find((u) => u.id === selectedUpload);
    if (!upload || !upload.formatMeta.isLongform) return null;

    const publishTs = new Date(upload.publishedAt).getTime();
    const publishDate = upload.publishedAt.slice(0, 10);
    const day7Date = new Date(publishTs + 7 * 86400000).toISOString().slice(0, 10);
    const day14Date = new Date(publishTs + 14 * 86400000).toISOString().slice(0, 10);

    const xPublish = toX(publishDate);
    const x7 = toX(day7Date);
    const x14 = toX(day14Date);

    // Day 0–7 window
    const impactWindow =
      x7 >= 0 && xPublish <= chartW
        ? { x1: Math.max(0, xPublish), x2: Math.min(chartW, x7) }
        : null;

    // Day 7–14 window
    const followUpWindow =
      x14 >= 0 && x7 <= chartW
        ? { x1: Math.max(0, x7), x2: Math.min(chartW, x14) }
        : null;

    if (!impactWindow && !followUpWindow) return null;

    return { impactWindow, followUpWindow };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUpload, data.uploads, startDate, effectiveEndDate, chartW]);

  // ── Significant gaps (max 1–2 annotations) ──
  const significantGaps = useMemo(() => {
    const result: ContentGap[] = [];
    const allContentSorted = [...data.gaps]
      .filter((g) => g.type === 'all_content' && g.durationDays >= 10)
      .sort((a, b) => b.durationDays - a.durationDays);
    if (allContentSorted[0]) result.push(allContentSorted[0]);

    const lfSorted = [...data.gaps]
      .filter((g) => g.type === 'longform_only' && g.durationDays >= 21)
      .sort((a, b) => b.durationDays - a.durationDays);
    if (
      lfSorted[0] &&
      (!result[0] || lfSorted[0].startDate !== result[0].startDate)
    ) {
      result.push(lfSorted[0]);
    }
    return result.slice(0, 2);
  }, [data.gaps]);

  // ── Date axis ticks ──
  const axisTicks = useMemo(() => {
    const tickCount = Math.min(8, Math.floor(chartW / 70));
    const startTs = new Date(startDate).getTime();
    const endTs = new Date(effectiveEndDate).getTime();
    const step = (endTs - startTs) / tickCount;
    return Array.from({ length: tickCount + 1 }).map((_, i) => {
      const ts = startTs + step * i;
      const date = new Date(ts).toISOString().slice(0, 10);
      return { date, x: toX(date) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, effectiveEndDate, chartW]);

  // ── Hover detection ──
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - M.left;
      const ratio = mouseX / chartW;
      const startTs = new Date(startDate).getTime();
      const endTs = new Date(endDate).getTime();
      const hoverTs = startTs + ratio * (endTs - startTs);
      onHover(new Date(hoverTs).toISOString().slice(0, 10));
    },
    [chartW, startDate, endDate, onHover],
  );

  const hoverX = hoveredDate ? toX(hoveredDate) : null;

  // Computed Y positions
  const subsStripY = VIEWS_H + CONTENT_H + AXIS_H + SUBS_GAP;

  // Handle short group hover
  const handleShortGroupMouseEnter = useCallback(
    (group: ShortGroupData, e: React.MouseEvent<SVGGElement>) => {
      const svgRect = e.currentTarget.closest('svg')?.getBoundingClientRect();
      if (svgRect) {
        onShortGroupHover(group, svgRect);
      }
    },
    [onShortGroupHover],
  );

  const handleShortGroupMouseLeave = useCallback(() => {
    onShortGroupHover(null, null);
  }, [onShortGroupHover]);

  return (
    <svg
      width={width}
      height={svgH}
      style={{ display: 'block', userSelect: 'none' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        onHover(null);
        onShortGroupHover(null, null);
      }}
    >
      {/* Area fills fade to nothing at the baseline rather than sitting on it
          as a flat slab. The slab was only 6% opacity, but it ran the whole
          width of the chart at full height, so it read as the heaviest thing
          on the page and buried the line it was meant to support. A gradient
          keeps the sense of magnitude under the peaks and lets the troughs
          go quiet. */}
      <defs>
        <linearGradient id="cbViewArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={line} stopOpacity={0.34} />
          <stop offset="100%" stopColor={line} stopOpacity={0} />
        </linearGradient>
        <linearGradient id="cbSubsArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={MINT} stopOpacity={0.18} />
          <stop offset="100%" stopColor={MINT} stopOpacity={0} />
        </linearGradient>
      </defs>
      <g transform={`translate(${M.left},${M.top})`}>
        {/* ═══ FUTURE ZONE — greyed out area beyond today ═══ */}
        {futureStartX != null && futureStartX < chartW && (
          <g>
            {/* Dimmed future background */}
            <rect
              x={futureStartX}
              y={0}
              width={chartW - futureStartX}
              height={VIEWS_H + CONTENT_H + AXIS_H + SUBS_GAP + SUBS_H}
              fill={BONE}
              opacity={0.15}
            />
            {/* "Today" divider line */}
            <line
              x1={futureStartX}
              y1={0}
              x2={futureStartX}
              y2={VIEWS_H + CONTENT_H}
              stroke={SMOKE}
              strokeWidth={1}
              strokeDasharray="4,3"
              opacity={0.4}
            />
            <text
              x={futureStartX + 4}
              y={12}
              fontSize={10.5}
              fill={SMOKE}
             
              fontWeight={600}
            >
              Today
            </text>
            {/* "PLANNING" label in the future zone */}
            {chartW - futureStartX > 130 && <text
              x={(futureStartX + chartW) / 2}
              y={VIEWS_H / 2}
              textAnchor="middle"
              fontSize={11}
              fill={SMOKE}
             
              fontWeight={700}
            >
              Still to come
            </text>}
          </g>
        )}

        {/* ═══ IMPACT WINDOW HIGHLIGHTS (Day 0–7 + Day 7–14) ═══ */}
        {windowHighlights?.impactWindow && (
          <g>
            {/* Day 0–7: Initial impact window */}
            <rect
              x={windowHighlights.impactWindow.x1}
              y={0}
              width={windowHighlights.impactWindow.x2 - windowHighlights.impactWindow.x1}
              height={VIEWS_H + CONTENT_H}
              fill={ELECTRIC}
              opacity={0.03}
            />
            <line
              x1={windowHighlights.impactWindow.x1}
              y1={0}
              x2={windowHighlights.impactWindow.x1}
              y2={VIEWS_H + CONTENT_H}
              stroke={ELECTRIC}
              strokeWidth={0.5}
              strokeDasharray="3,3"
              opacity={0.15}
            />
            <line
              x1={windowHighlights.impactWindow.x2}
              y1={0}
              x2={windowHighlights.impactWindow.x2}
              y2={VIEWS_H + CONTENT_H}
              stroke={ELECTRIC}
              strokeWidth={0.5}
              strokeDasharray="3,3"
              opacity={0.15}
            />
            <text
              x={(windowHighlights.impactWindow.x1 + windowHighlights.impactWindow.x2) / 2}
              y={VIEWS_H - 4}
              textAnchor="middle"
              fontSize={10.5}
              fill={ELECTRIC}
             
              fontWeight={600}
            >
              Day 0–7
            </text>
          </g>
        )}
        {windowHighlights?.followUpWindow && (
          <g>
            {/* Day 7–14: Follow-up window */}
            <rect
              x={windowHighlights.followUpWindow.x1}
              y={0}
              width={windowHighlights.followUpWindow.x2 - windowHighlights.followUpWindow.x1}
              height={VIEWS_H + CONTENT_H}
              fill={SIGNAL}
              opacity={0.04}
            />
            <line
              x1={windowHighlights.followUpWindow.x1}
              y1={0}
              x2={windowHighlights.followUpWindow.x1}
              y2={VIEWS_H + CONTENT_H}
              stroke={SIGNAL}
              strokeWidth={0.5}
              strokeDasharray="3,3"
              opacity={0.2}
            />
            <line
              x1={windowHighlights.followUpWindow.x2}
              y1={0}
              x2={windowHighlights.followUpWindow.x2}
              y2={VIEWS_H + CONTENT_H}
              stroke={SIGNAL}
              strokeWidth={0.5}
              strokeDasharray="3,3"
              opacity={0.2}
            />
            <text
              x={(windowHighlights.followUpWindow.x1 + windowHighlights.followUpWindow.x2) / 2}
              y={VIEWS_H - 4}
              textAnchor="middle"
              fontSize={10.5}
              fill={SIGNAL}
             
              fontWeight={600}
            >
              Day 7–14
            </text>
          </g>
        )}

        {/* ═══ VIEWS AREA BACKGROUND ═══ */}
        {/* Subtle grid lines for scale context */}
        <line x1={0} y1={VIEWS_H} x2={chartW} y2={VIEWS_H} stroke={BONE} strokeWidth={1} />
        <line
          x1={0} y1={VIEWS_H / 2} x2={chartW} y2={VIEWS_H / 2}
          stroke={BONE} strokeWidth={0.5} opacity={0.3}
        />
        <line
          x1={0} y1={VIEWS_H / 4} x2={chartW} y2={VIEWS_H / 4}
          stroke={BONE} strokeWidth={0.5} opacity={0.15}
        />
        <line
          x1={0} y1={(VIEWS_H * 3) / 4} x2={chartW} y2={(VIEWS_H * 3) / 4}
          stroke={BONE} strokeWidth={0.5} opacity={0.15}
        />
        {/* Zero label */}
        <text x={-6} y={VIEWS_H + 3} textAnchor="end" fontSize={10.5} fill={SMOKE}>
          0
        </text>

        {/* ═══ CAMPAIGN START — very subtle ═══ */}
        {data.milestones
          .filter((m) => m.type === 'campaign_start')
          .map((m, i) => {
            const x = toX(m.date);
            if (x < 0 || x > chartW) return null;
            return (
              <g key={`cs-${i}`}>
                <line
                  x1={x} y1={0} x2={x} y2={VIEWS_H}
                  stroke={GHOST} strokeWidth={0.5} strokeDasharray="2,6" opacity={0.4}
                />
                <text
                  x={x} y={-2} textAnchor="middle"
                  fontSize={10.5} fill={SMOKE}
                >
                  Campaign starts
                </text>
              </g>
            );
          })}

        {/* ═══ NON-CAMPAIGN MILESTONES ═══ */}
        {data.milestones
          .filter((m) => m.type !== 'campaign_start')
          .map((m, i) => {
            const x = toX(m.date);
            if (x < 0 || x > chartW) return null;
            return (
              <g key={`ms-${i}`}>
                <line
                  x1={x} y1={0} x2={x} y2={VIEWS_H}
                  stroke={SMOKE} strokeWidth={1} strokeDasharray="4,4" opacity={0.3}
                />
                <text
                  x={x} y={-2} textAnchor="middle"
                  fontSize={10.5} fill={SMOKE}
                >
                  {m.label.length > 20 ? m.label.slice(0, 20) + '…' : m.label}
                </text>
              </g>
            );
          })}

        {/* ═══ BASELINE REFERENCE ═══ */}
        {baseline?.avgDailyViews != null && baseline.avgDailyViews > 0 && (
          <g>
            <line
              x1={0} y1={velToY(baseline.avgDailyViews)}
              x2={chartW} y2={velToY(baseline.avgDailyViews)}
              stroke={SMOKE} strokeWidth={0.5} strokeDasharray="2,4" opacity={0.3}
            />
            <text
              x={-6} y={velToY(baseline.avgDailyViews) + 3}
              textAnchor="end" fontSize={10.5} fill={SMOKE}
            >
              avg
            </text>
          </g>
        )}

        {/* ═══ VIEW MOMENTUM — area fades out toward the baseline ═══ */}
        {velArea && <path d={velArea} fill="url(#cbViewArea)" />}

        {/* ═══ VIEW MOMENTUM — THE HERO LINE ═══ */}
        {velLine && (
          <path
            d={velLine}
            fill="none"
            stroke={line}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* ═══ CONTENT MARKER ZONE ═══ */}
        <g transform={`translate(0,${VIEWS_H})`}>
          {/* Separator line */}
          <line x1={0} y1={0} x2={chartW} y2={0} stroke={BONE} strokeWidth={1} />

          {/* ── Gap annotations (max 1–2, text only) ── */}
          {significantGaps.map((gap, i) => {
            const gx1 = Math.max(0, toX(gap.startDate));
            const gx2 = Math.min(chartW, toX(gap.endDate));
            const midX = (gx1 + gx2) / 2;
            const gapW = gx2 - gx1;
            if (gapW < 130) return null; // Too narrow to label
            const label =
              gap.type === 'all_content'
                ? `${gap.durationDays} days, nothing posted`
                : `${gap.durationDays} days, no full video`;
            return (
              <g key={`gap-${i}`}>
                <line
                  x1={gx1 + 4} y1={6} x2={gx2 - 4} y2={6}
                  stroke={SMOKE} strokeWidth={0.5} strokeDasharray="3,2" opacity={0.4}
                />
                <text
                  x={midX} y={4} textAnchor="middle"
                  fontSize={10.5} fill={SMOKE} fontWeight={600}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* ── Long-form markers — LARGE, two-line labels ── */}
          {longform.map((u) => {
            const x = toX(u.publishedAt);
            const isSelected = selectedUpload === u.id;
            const size = isSelected ? 12.5 : 11;
            const labelPos = labelPositions.get(u.id) ?? 'below';
            const labelAbove = labelPos === 'above';
            const labelHidden = labelPos === 'hidden';

            // Truncate shortTitle for label if needed
            const shortTitle = u.shortTitle && u.shortTitle.length > 14
              ? u.shortTitle.slice(0, 12) + '…'
              : (u.shortTitle || '');

            return (
              <g
                key={u.id}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectUpload(isSelected ? null : u.id)}
              >
                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={x} cy={LF_OFFSET} r={size + 5}
                    fill="none" stroke={FORMAT_COLORS[u.format]} strokeWidth={2}
                    opacity={0.3}
                  />
                )}

                {/* Vertical connector — links marker to views area */}
                <line
                  x1={x} y1={0} x2={x} y2={LF_OFFSET - size - 2}
                  stroke={FORMAT_COLORS[u.format]} strokeWidth={0.5} opacity={0.12}
                />

                {/* The marker — a bullet carrying its own format code */}
                <FormatBullet
                  format={u.format}
                  code={u.formatMeta.shortLabel}
                  cx={x} cy={LF_OFFSET} r={size}
                  emphasis={isSelected}
                />

                {/* Song title only — the format code is inside the bullet now. */}
                {labelHidden || !shortTitle ? null : (
                  <text
                    x={x}
                    y={labelAbove ? LF_OFFSET - size - 5 : LF_OFFSET + size + 10}
                    textAnchor="middle"
                    fontSize={10.5} fill={FORMAT_COLORS[u.format]}
                    fontWeight={500}
                  >
                    {shortTitle}
                  </text>
                )}
              </g>
            );
          })}

          {/* ── Short groups — small dots with labels for visibility ── */}
          {shortGroups.map((group, i) => {
            const isSelected = group.uploads.some((u) => u.id === selectedUpload);
            const isHovered = hoveredShortGroup === group;
            const dotR = group.count > 1 ? 3.5 : 3;
            // Show the first short's title when hovered or selected
            const firstShort = group.uploads[0];
            const shortLabel = firstShort.shortTitle && firstShort.shortTitle.length > 12
              ? firstShort.shortTitle.slice(0, 10) + '…'
              : (firstShort.shortTitle || '');
            return (
              <g
                key={`sg-${i}`}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectUpload(group.uploads[0].id)}
                onMouseEnter={(e) => handleShortGroupMouseEnter(group, e)}
                onMouseLeave={handleShortGroupMouseLeave}
              >
                <circle
                  cx={group.x} cy={SH_OFFSET} r={dotR}
                  fill={FORMAT_COLORS.short}
                  opacity={isSelected || isHovered ? 1 : 0.5}
                />
                {/* Count badge — always visible for multi-shorts */}
                {group.count > 1 && (
                  <text
                    x={group.x} y={SH_OFFSET - dotR - 3} textAnchor="middle"
                    fontSize={10.5} fill={SMOKE} fontWeight={600}
                    opacity={isHovered || isSelected ? 0.9 : 0.5}
                  >
                    ×{group.count}
                  </text>
                )}
                {/* Short title label — visible on hover/select for context */}
                {(isHovered || isSelected) && shortLabel && (
                  <text
                    x={group.x} y={SH_OFFSET + dotR + 10} textAnchor="middle"
                    fontSize={10.5} fill={FORMAT_COLORS.short} fontWeight={500}
                   
                  >
                    {shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* ═══ DATE AXIS ═══ */}
        <g transform={`translate(0,${VIEWS_H + CONTENT_H})`}>
          <line x1={0} y1={0} x2={chartW} y2={0} stroke={BONE} strokeWidth={0.5} opacity={0.5} />
          {axisTicks.map((tick, i) => (
            <g key={i}>
              <line x1={tick.x} y1={0} x2={tick.x} y2={3} stroke={BONE} strokeWidth={1} />
              <text x={tick.x} y={14} textAnchor="middle" fontSize={11} fill={SMOKE}>
                {formatDate(tick.date)}
              </text>
            </g>
          ))}
        </g>

        {/* ═══ SUBSCRIBER SPARKLINE STRIP ═══ */}
        <g transform={`translate(0,${subsStripY})`}>
          {/* Strip background */}
          <rect
            x={0} y={0} width={chartW} height={SUBS_H}
            fill={BONE} opacity={0.2} rx={3}
          />
          {/* Zero reference line (if range spans negative) */}
          {subsMin < 0 && (
            <line
              x1={0} y1={subsToStripY(0)} x2={chartW} y2={subsToStripY(0)}
              stroke={GHOST} strokeWidth={0.5} opacity={0.3}
            />
          )}
          {/* Sparkline area */}
          {subsSparkArea && (
            <path d={subsSparkArea} fill="url(#cbSubsArea)" />
          )}
          {/* Sparkline line */}
          {subsSparkline && (
            <path
              d={subsSparkline} fill="none"
              stroke={MINT} strokeWidth={1}
              strokeLinejoin="round" strokeLinecap="round" opacity={0.55}
            />
          )}
          {/* SUBS label */}
          <text
            x={6} y={SUBS_H / 2 + 3} textAnchor="start"
            fontSize={10.5} fill={MINT} fontWeight={600}
          >
            Subscribers
          </text>
        </g>

        {/* ═══ CROSSHAIR (views area + content zone only) ═══ */}
        {hoverX != null && hoverX >= 0 && hoverX <= chartW && (
          <line
            x1={hoverX} y1={0} x2={hoverX} y2={VIEWS_H + CONTENT_H}
            stroke={INK} strokeWidth={1} opacity={0.1}
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* ═══ HOVER TOOLTIP — views only ═══ */}
        {hoveredDate && hoverX != null && hoverX >= 0 && hoverX <= chartW && (
          <g style={{ pointerEvents: 'none' }}>
            {(() => {
              const velPoint = data.viewVelocity.find((d) => d.date === hoveredDate);
              if (!velPoint?.rollingAvg7d) return null;
              const yDot = velToY(velPoint.rollingAvg7d);
              const tooltipW = 92;
              const tooltipX =
                hoverX + tooltipW + 10 > chartW
                  ? hoverX - tooltipW - 8
                  : hoverX + 8;
              return (
                <g>
                  {/* Dot on view line */}
                  <circle cx={hoverX} cy={yDot} r={5} fill={line} />

                  {/* Tooltip card */}
                  <rect
                    x={tooltipX} y={Math.max(4, yDot - 12)} width={tooltipW} height={20}
                    rx={4} fill={INK} opacity={0.85}
                  />
                  <text
                    x={tooltipX + 8} y={Math.max(4, yDot - 12) + 14}
                    fontSize={10} fill="white" fontWeight={600}
                  >
                    {formatNum(velPoint.rollingAvg7d)} a day
                  </text>
                </g>
              );
            })()}

            {/* Date label at axis */}
            <g transform={`translate(0,${VIEWS_H + CONTENT_H})`}>
              <rect
                x={hoverX - 24} y={-2} width={48} height={14}
                rx={3} fill={INK} opacity={0.8}
              />
              <text
                x={hoverX} y={9} textAnchor="middle"
                fontSize={10.5} fill="white" fontWeight={600}
              >
                {formatDate(hoveredDate)}
              </text>
            </g>
          </g>
        )}

        {/* ═══ HOVER DETECTION OVERLAY ═══ */}
        <rect
          x={0} y={0} width={chartW} height={VIEWS_H + CONTENT_H}
          fill="transparent"
          style={{ cursor: 'crosshair', pointerEvents: 'none' }}
        />
      </g>
    </svg>
  );
}

// ── Upload detail panel (V5 — enhanced) ─────────────────────────────────

function UploadDetailPanel({
  upload,
  observation,
  onClose,
}: {
  upload: ClassifiedUpload;
  observation: UploadObservation | null;
  onClose: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);

  const thumbnailUrl = `https://img.youtube.com/vi/${upload.id}/mqdefault.jpg`;
  const youtubeUrl = `https://www.youtube.com/watch?v=${upload.id}`;
  const isShort = upload.format === 'short';
  const embedUrl = isShort
    ? `https://www.youtube.com/embed/${upload.id}?autoplay=1&loop=1`
    : `https://www.youtube.com/embed/${upload.id}?autoplay=1`;

  const box = { aspectRatio: isShort ? '9 / 16' : '16 / 9', maxWidth: isShort ? 190 : undefined };
  const seen: [string, number | null, number | null][] = observation ? [
    ['The week before', observation.viewsBefore7d, observation.subsBefore7d],
    ['The week after', observation.viewsAfter7d, observation.subsAfter7d],
    ...(observation.viewsAfter14d != null ? [['Two weeks after', observation.viewsAfter14d, observation.subsAfter14d] as [string, number, number | null]] : []),
  ] : [];

  return (
    <div className="vid" ref={panel}>
      <div>
        {playing ? <iframe src={embedUrl} title={upload.title} style={{ ...box, width: '100%', border: 0, borderRadius: 8, display: 'block' }} allow="autoplay; encrypted-media" allowFullScreen />
          : <button type="button" className="play" style={box} onClick={() => setPlaying(true)} aria-label={`Play ${upload.title}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbnailUrl} alt="" />
          </button>}
      </div>
      <div className="min-w-0">
        <p className="m-0 text-[14px] font-semibold text-secondary">{upload.formatMeta.label}, {formatDate(upload.publishedAt)}</p>
        <h3 className="bigtype m-0 mt-1 text-[clamp(1.6rem,3vw,2.3rem)] leading-[.95]">{upload.title}</h3>
        <p className="m-0 mt-2 text-[16px] font-semibold">{formatNum(upload.viewCount)} views{upload.daysSincePrevious != null && `, ${upload.daysSincePrevious} days after the one before`}</p>
        {seen.length > 0 && <>
          <p className="m-0 mt-6 mb-3 text-[15px] font-bold">What the whole channel gained around it</p>
          <dl className="figs sm" style={{ '--n': 3 } as CSSProperties}>
            {seen.map(([when, views, subs]) => <div key={when}><dt>{when}{subs != null && <small>{subs < 0 ? '' : '+'}{formatNum(subs)} subscribers</small>}</dt><dd>{views != null ? `${views < 0 ? '' : '+'}${formatNum(views)}` : '—'}</dd></div>)}
          </dl>
        </>}
        {observation?.nextUpload && <p className="m-0 mt-5 text-[15px] font-medium">Next up was <strong>{observation.nextUpload.title}</strong>, {observation.nextUpload.daysAfter} day{observation.nextUpload.daysAfter === 1 ? '' : 's'} later.
          {observation.nextLongform && observation.nextLongform.daysAfter !== observation.nextUpload.daysAfter && <> The next full video was <strong>{observation.nextLongform.title}</strong>, {observation.nextLongform.daysAfter} days later.</>}</p>}
        {upload.formatMeta.isLongform && observation?.followUpWindow?.summary && <p className="m-0 mt-3 text-[15px] font-medium">The second week: {observation.followUpWindow.summary}</p>}
        {observation?.observation && <p className="m-0 mt-3 text-[15px] font-medium text-secondary">{observation.observation}</p>}
        <div className="btns mt-6"><a className="btn solid" href={youtubeUrl} target="_blank" rel="noopener noreferrer">Watch on YouTube</a><button type="button" className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

// ── Format breakdown (hidden by default) ────────────────────────────────

function FormatBreakdownPanel({ breakdown }: { breakdown: FormatBreakdown[] }) {
  if (breakdown.length === 0) return null;

  const dirLabel: Record<FormatBreakdown['recentDirection'], string> = {
    accelerating: 'Going up',
    stable: 'Holding steady',
    declining: 'Going down',
    insufficient: 'Too early to say',
  };
  const dirColor: Record<FormatBreakdown['recentDirection'], string> = {
    accelerating: '#0C6A3F',
    stable: SMOKE,
    declining: '#B3261E',
    insufficient: GHOST,
  };

  return (
    <div className="grid gap-x-8 gap-y-6 grid-cols-2 md:grid-cols-4 mt-6">
      {breakdown.map((fb) => (
        <div key={fb.format}>
          <p className="m-0 text-[14px] font-bold flex items-center gap-2"><i className="inline-block w-3 h-3 rounded-full" style={{ background: FORMAT_COLORS[fb.format] }} />{fb.meta.label}</p>
          <b className="bigtype block mt-1.5 text-[2rem] leading-none">{formatNum(fb.avgViews)}</b>
          <p className="m-0 mt-1 text-[14px] font-medium">views on average over {fb.count} upload{fb.count !== 1 ? 's' : ''}{fb.count >= 3 && <>. A typical one gets {formatNum(fb.medianViews)}</>}</p>
          {fb.recentDirection !== 'insufficient' && <p className="m-0 mt-1 text-[14px] font-semibold" style={{ color: dirColor[fb.recentDirection] }}>{dirLabel[fb.recentDirection]}</p>}
        </div>
      ))}
    </div>
  );
}

// ── Period selector ─────────────────────────────────────────────────────

function PeriodSelector({
  windows,
  currentDays,
  onSelect,
}: {
  windows: AvailableWindow[];
  currentDays: number;
  onSelect: (days: number) => void;
}) {
  const name = (w: AvailableWindow) => w.days >= 9999 ? 'All' : `${w.days} days`;
  return (
    <div className="pills" role="group" aria-label="Period">
      {windows.filter((w) => w.available).map((w) => (
        <button key={w.label} type="button" className="btn" aria-pressed={w.days >= 9999 ? currentDays >= 9999 : currentDays === w.days} onClick={() => onSelect(w.days)}>{name(w)}</button>
      ))}
    </div>
  );
}

// ── Shorts hover tooltip (HTML overlay) ─────────────────────────────────

function ShortsTooltip({
  group,
  svgRect,
  containerRect,
}: {
  group: ShortGroupData;
  svgRect: DOMRect;
  containerRect: DOMRect;
}) {
  // Position the tooltip relative to the container
  const tooltipX = svgRect.left - containerRect.left + M.left + group.x;
  const tooltipY = svgRect.top - containerRect.top + M.top + VIEWS_H + SH_OFFSET - 12;

  const tooltipWidth = 240;

  // Adjust horizontal position so tooltip doesn't overflow
  let adjustedX = tooltipX - tooltipWidth / 2;
  if (adjustedX < 0) adjustedX = 4;
  if (adjustedX + tooltipWidth > containerRect.width) {
    adjustedX = containerRect.width - tooltipWidth - 4;
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: adjustedX,
        top: tooltipY - (group.count > 1 ? group.count * 18 + 36 : 40),
        width: tooltipWidth,
        background: INK,
        color: 'white',
        borderRadius: 8,
        padding: '8px 12px',
        fontSize: 11,
        lineHeight: 1.5,
        zIndex: 10,
        pointerEvents: 'none',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      {/* Header */}
      <div style={{ fontWeight: 700, fontSize: 10, marginBottom: 4, opacity: 0.7, textTransform: 'uppercase' }}>
        SHORTS · {formatDate(group.centerDate)}
      </div>

      {/* List of shorts */}
      {group.uploads.map((u, i) => {
        const typeLabel = u.shortTypeLabel || 'Short';
        return (
          <div key={i} style={{ marginBottom: i < group.uploads.length - 1 ? 2 : 0 }}>
            <span style={{ opacity: 0.6 }}>• </span>
            <span style={{ fontWeight: 600 }}>{typeLabel}</span>
            <span style={{ opacity: 0.7 }}> — </span>
            <span>{u.shortTitle || u.title}</span>
            <span style={{ opacity: 0.5, marginLeft: 4 }}>
              {formatNum(u.viewCount)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── PNG Export (V5) ─────────────────────────────────────────────────────

async function exportToPNG(
  slug: string,
  data: BehaviourData,
  headline: string,
  chartSvgElement: SVGSVGElement | null,
  uploadObs: UploadObservation | null,
): Promise<void> {
  if (!chartSvgElement) return;

  const W = 1920;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = H * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(2, 2);

  // Background
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = SIGNAL;
  ctx.font = 'bold 11px Inter, system-ui, sans-serif';
  ctx.fillText('Channel behaviour', 40, 38);
  // Reset for artist name below
  ctx.fillStyle = INK;
  ctx.font = 'bold 28px Inter, system-ui, sans-serif';
  ctx.fillText(data.artist.name, 40, 72);
  ctx.fillStyle = SMOKE;
  ctx.font = '14px Inter, system-ui, sans-serif';
  ctx.fillText(
    `${data.observationWindow.startDate} to ${data.observationWindow.endDate} · ${data.observationWindow.days} days`,
    40,
    96,
  );

  // Headline insight
  if (headline) {
    ctx.fillStyle = INK;
    ctx.font = 'italic 15px Inter, system-ui, sans-serif';
    const maxW = W - 80;
    const words = headline.split(' ');
    let line = '';
    let lineY = 126;
    for (const word of words) {
      const test = line + (line ? ' ' : '') + word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, 40, lineY);
        line = word;
        lineY += 20;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 40, lineY);
  }

  // Chart SVG -> Image -> Canvas (V5 — bigger chart height)
  const chartRenderH = 600;
  try {
    const svgClone = chartSvgElement.cloneNode(true) as SVGSVGElement;
    svgClone.setAttribute('width', String(W - 80));
    svgClone.setAttribute('height', String(chartRenderH));
    const svgData = new XMLSerializer().serializeToString(svgClone);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = url;
    });

    ctx.drawImage(img, 40, 160, W - 80, chartRenderH);
    URL.revokeObjectURL(url);
  } catch {
    ctx.fillStyle = BONE;
    ctx.fillRect(40, 160, W - 80, chartRenderH);
    ctx.fillStyle = SMOKE;
    ctx.font = '16px Inter, system-ui, sans-serif';
    ctx.fillText('Chart rendering — see live view', W / 2 - 120, 160 + chartRenderH / 2);
  }

  // What We're Learning (bottom section)
  const learnY = 160 + chartRenderH + 30;
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px Inter, system-ui, sans-serif';
  ctx.fillText("WHAT WE'RE LEARNING", 40, learnY);

  // Strongest format
  const strongest = data.formatBreakdown
    .filter((f) => f.meta.isLongform && f.count >= 1)
    .sort((a, b) => b.avgViews - a.avgViews)[0];
  if (strongest) {
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.fillStyle = SMOKE;
    ctx.fillText('STRONGEST', 40, learnY + 22);
    ctx.font = '13px Inter, system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(
      `${strongest.meta.label} — ${strongest.count} uploads, avg ${formatNum(strongest.avgViews)}`,
      40,
      learnY + 38,
    );
  }

  // Shorts
  const shortsData = data.formatBreakdown.find((f) => f.format === 'short');
  if (shortsData) {
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.fillStyle = SMOKE;
    ctx.fillText('SHORTS', 40, learnY + 62);
    ctx.font = '13px Inter, system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(
      `${shortsData.count} uploads · Avg: ${formatNum(shortsData.avgViews)}`,
      40,
      learnY + 78,
    );
  }

  // Follow-up signal (V5 addition)
  if (uploadObs && uploadObs.followUpSignal) {
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.fillStyle = SMOKE;
    ctx.fillText('FOLLOW-UP PATTERN', W / 2, learnY + 22);
    ctx.font = '13px Inter, system-ui, sans-serif';
    if (uploadObs.followUpSignal.includes('Long-form follow-up')) {
      ctx.fillStyle = MINT;
    } else if (uploadObs.followUpSignal === 'Shorts only') {
      ctx.fillStyle = SUN;
    } else {
      ctx.fillStyle = SMOKE;
    }
    ctx.fillText(uploadObs.followUpSignal, W / 2, learnY + 38);
  }

  // Summary stats
  const statsY = learnY + 110;
  ctx.font = 'bold 11px Inter, system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('SUMMARY', 40, statsY);
  ctx.font = '12px Inter, system-ui, sans-serif';
  ctx.fillStyle = SMOKE;
  const totalUploads = data.uploads.length;
  const lfCount = data.uploads.filter((u) => u.formatMeta.isLongform).length;
  const shortCount = data.uploads.filter((u) => u.format === 'short').length;
  ctx.fillText(
    `${totalUploads} uploads (${lfCount} long-form, ${shortCount} Shorts) · ${data.observationWindow.days}-day window`,
    40,
    statsY + 18,
  );

  // Footer
  ctx.fillStyle = GHOST;
  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.fillText(
    `YouTube Campaign Coach · Last updated: ${new Date(data.lastUpdated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    40,
    H - 24,
  );

  // Download
  const link = document.createElement('a');
  link.download = `${slug}-campaign-behaviour.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// ── Main component ───────────────────────────────────────────────────────

/* ═══════════════════════════════════════════════════════════════════════
   VIEWING vs PUBLISHING

   The gap this fills: the timeline above shows what was PUBLISHED and how
   views moved, and the format cards below show how each format performs.
   Neither answers the question a campaign manager actually asks — "we are
   putting out mostly Shorts; is that where the viewing is?" That needs the
   publishing mix and the viewing mix on one line, at the same window.

   Ordering follows the rest of Watcher: recent viewing first, lifetime as
   context. The rule that matters most is the one about substitution. The
   lifetime split is always computable; the recent split needs six
   comparable daily readings. Showing lifetime in the recent slot while
   waiting would put years of catalogue where the reader expects a week,
   so the recent slot instead states how many comparable days exist.

   Publishing counts come from `uploads`, already fetched for the chart.
   Viewing comes from /api/format-split, which reads cached data. Neither
   costs a YouTube request.
   ═══════════════════════════════════════════════════════════════════════ */

type FormatSplitPayload = {
  artist: {
    available: boolean;
    channelTotalViews?: number | null;
    coverageLabel?: string;
    windows?: {
      all: {
        longformViews: number; shortsViews: number;
        longformShare: number; shortsShare: number;
        longformCount: number; shortsCount: number;
        coverage: { viewsCovered: number | null; confidence: 'complete' | 'partial' | 'sample' };
      };
    };
    trends?: Record<'d7' | 'd30' | 'd90', {
      windowDays: number;
      shortsViews: number | null; longformViews: number | null;
      daysAvailable: number; daysRequired: number; ready: boolean;
    }>;
    readings?: { total: number; comparable: number; first: string | null; last: string | null };
  };
};


function splitPct(x: number): string {
  if (x <= 0) return '0%';
  if (x < 0.01) return '<1%';
  return `${Math.round(x * 100)}%`;
}
function coveragePct(x: number | null): string {
  if (x == null) return '—';
  if (x <= 0) return '0%';
  if (x < 0.01) return '<1%';
  if (x < 0.1) return `${(x * 100).toFixed(1)}%`;
  return `${Math.round(x * 100)}%`;
}
const compact = fmtNum;

/** Full videos against Shorts, as one bar with the figures under it. */
function Split({ long, short, format }: { long: number; short: number; format: (n: number) => string }) {
  const total = long + short;
  return <>
    <div className="split" aria-hidden="true"><i style={{ width: `${long / total * 100}%`, background: 'linear-gradient(90deg,var(--line),color-mix(in srgb,var(--line) 62%,var(--lift)))' }} /><i style={{ width: `${short / total * 100}%`, background: '#111' }} /></div>
    <p className="sides"><span><b className="bigtype">{splitPct(long / total)}</b>Full videos, {format(long)}</span><span><b className="bigtype">{splitPct(short / total)}</b>Shorts, {format(short)}</span></p>
  </>;
}

function ViewingVsPublishing({
  payload,
  uploads,
  viewWindow,
  onWindow,
}: {
  payload: FormatSplitPayload | null;
  uploads: ClassifiedUpload[];
  viewWindow: 7 | 30 | 90;
  onWindow: (w: 7 | 30 | 90) => void;
}) {
  const a = payload?.artist;
  if (!a?.available) return null;

  const trend = a.trends?.[`d${viewWindow}` as 'd7' | 'd30' | 'd90'];
  const readings = a.readings;
  const life = a.windows?.all;

  const viewLf = trend?.longformViews ?? 0;
  const viewSh = trend?.shortsViews ?? 0;
  const viewTotal = viewLf + viewSh;
  const viewReady = !!trend?.ready && viewTotal > 0;

  /* Publishing is counted over the SAME window as viewing, so the two
     columns are comparable. The existing 30-day upload summary above is
     untouched — this is a second, window-matched count, not a
     replacement for it. */
  const cutoff = Date.now() - viewWindow * 86_400_000;
  const inWindow = uploads.filter((u) => new Date(u.publishedAt).getTime() >= cutoff);
  const pubSh = inWindow.filter((u) => u.format === 'short').length;
  const pubLf = inWindow.length - pubSh;
  const pubTotal = inWindow.length;

  return (
    <section>
      <h2 className="bigtype rule">Where the views come from</h2>
      <div className="pills mb-6" role="group" aria-label="Period for this comparison">
        {([7, 30, 90] as const).map(w => {
          const t = a.trends?.[`d${w}` as 'd7' | 'd30' | 'd90'];
          return <button key={w} type="button" className="btn" aria-pressed={viewWindow === w} onClick={() => onWindow(w)}
            title={t?.ready ? undefined : `Needs ${t?.daysRequired ?? 'more'} days of readings. ${t?.daysAvailable ?? 0} so far.`}>{w} days</button>;
        })}
      </div>
      <div className="two">
        <div>
          <h3>What people watched</h3>
          {viewReady ? <Split long={viewLf} short={viewSh} format={compact} />
            : <p className="note">{trend?.ready ? 'No change in views that we can measure over this period.'
              : readings?.total === 0 ? 'We haven’t taken any daily readings yet.' : `Still collecting. ${trend?.daysAvailable ?? 0} of the ${trend?.daysRequired ?? 'needed'} days so far.`}</p>}
        </div>
        <div>
          <h3>What was posted</h3>
          {pubTotal > 0 ? <Split long={pubLf} short={pubSh} format={String} /> : <p className="note">Nothing in the last {viewWindow} days.</p>}
        </div>
      </div>
      {life && life.longformViews + life.shortsViews > 0 && <p className="note">
        Over the channel’s life it’s {splitPct(life.longformShare)} full videos and {splitPct(life.shortsShare)} Shorts{life.coverage.confidence === 'complete' ? '.' : `, going by the videos we hold, which cover ${coveragePct(life.coverage.viewsCovered)} of its views.`}
      </p>}
    </section>
  );
}

/** On a phone the chart keeps enough width to read and scrolls sideways. */
const fit = (width: number) => width < 640 ? 760 : width;

export default function CampaignBehaviour({ slug, artistName }: Props) {
  const [data, setData] = useState<BehaviourData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUpload, setSelectedUpload] = useState<string | null>(null);
  const [uploadObs, setUploadObs] = useState<UploadObservation | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [periodDays, setPeriodDays] = useState<number>(9999);
  const [showFormats, setShowFormats] = useState(false);
  const [hoveredShortGroup, setHoveredShortGroup] = useState<ShortGroupData | null>(null);
  const [shortGroupSvgRect, setShortGroupSvgRect] = useState<DOMRect | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(700);

  /* Viewing-vs-publishing comparison. /api/format-split reads cached
     Watcher data only, so this costs no YouTube quota and is safe to
     fetch alongside the behaviour payload rather than after it. */
  const [formatPayload, setFormatPayload] = useState<FormatSplitPayload | null>(null);
  const [viewWindow, setViewWindow] = useState<7 | 30 | 90>(7);

  // Handle short group hover
  const handleShortGroupHover = useCallback(
    (group: ShortGroupData | null, rect: DOMRect | null) => {
      setHoveredShortGroup(group);
      setShortGroupSvgRect(rect);
    },
    [],
  );

  // Fetch data
  useEffect(() => {
    setLoading(true);
    setError(null);
    setSelectedUpload(null);
    setUploadObs(null);
    const daysParam = periodDays >= 9999 ? 'max' : String(periodDays);
    fetch(`/api/campaign-behaviour/${slug}?days=${daysParam}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then((d) => setData(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug, periodDays]);

  /* Split data is per-channel, not per-period, so it is keyed on slug
     alone — changing the chart's window must not refetch it. */
  useEffect(() => {
    let live = true;
    fetch(`/api/format-split?slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => live && setFormatPayload(j))
      .catch(() => live && setFormatPayload(null));
    return () => {
      live = false;
    };
  }, [slug]);

  /* ── MEASURING THE CONTAINER ────────────────────────────────────────
     This used to be an effect keyed on `loading`, because the loading,
     error and loaded branches each return a different root element and
     the observer has to follow. That works only if `loading` actually
     changes after the first effect run — when the payload is already
     cached it may not, and the observer is then left watching a node
     React has thrown away. The chart sits at its 700px default forever,
     however wide the page is. That is exactly what happened on the team
     boards, where the response is warm.

     A callback ref cannot miss: React calls it with every node this
     component mounts, so the observer is always on the live one. It
     also measures immediately, so the first paint is right rather than
     right one frame later. */
  const roRef = useRef<ResizeObserver | null>(null);
  const attachContainer = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    roRef.current?.disconnect();
    roRef.current = null;
    if (!node) return;
    // The scroller bleeds into the page's margins, which the chart doesn't use.
    setChartWidth(fit(node.clientWidth - 48));
    // Start at the latest. The chart is drawn a moment after this.
    window.setTimeout(() => { node.scrollLeft = node.scrollWidth; }, 60);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setChartWidth(fit(entry.contentRect.width));
      }
    });
    ro.observe(node);
    roRef.current = ro;
  }, []);

  useEffect(() => () => roRef.current?.disconnect(), []);

  // Fetch upload observation when selected
  useEffect(() => {
    if (!selectedUpload || !data) {
      setUploadObs(null);
      return;
    }
    if (data.uploadObservation?.uploadId === selectedUpload) {
      setUploadObs(data.uploadObservation);
      return;
    }
    const daysParam = periodDays >= 9999 ? 'max' : String(periodDays);
    fetch(`/api/campaign-behaviour/${slug}?days=${daysParam}&upload=${selectedUpload}`)
      .then((r) => r.json())
      .then((d) => setUploadObs(d.uploadObservation ?? null))
      .catch(() => setUploadObs(null));
  }, [selectedUpload, slug, data, periodDays]);

  const selectedUploadData = useMemo(() => {
    if (!selectedUpload || !data) return null;
    return data.uploads.find((u) => u.id === selectedUpload) ?? null;
  }, [selectedUpload, data]);

  // Headline
  const headline = useMemo(() => (data ? generateHeadline(data) : ''), [data]);

  // What We're Learning computations
  const learningData = useMemo(() => {
    if (!data) return null;

    const strongest = data.formatBreakdown
      .filter((f) => f.meta.isLongform && f.count >= 1)
      .sort((a, b) => b.avgViews - a.avgViews)[0] || null;

    const shorts = data.formatBreakdown.find((f) => f.format === 'short') || null;

    // Notable insight
    let notableText = '';
    let notableDetail = '';

    const lastLF = [...data.uploads]
      .filter((u) => u.formatMeta.isLongform)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
    const daysSinceLastLF = lastLF
      ? Math.round(
          (new Date(data.observationWindow.endDate).getTime() -
            new Date(lastLF.publishedAt).getTime()) /
            86400000,
        )
      : null;

    const lfGaps = [...data.gaps]
      .filter((g) => g.type === 'longform_only')
      .sort((a, b) => b.durationDays - a.durationDays);
    const allGaps = [...data.gaps]
      .filter((g) => g.type === 'all_content')
      .sort((a, b) => b.durationDays - a.durationDays);

    if (daysSinceLastLF != null && daysSinceLastLF >= 14) {
      notableText = `${daysSinceLastLF} days since a full video`;
      notableDetail = lastLF ? `Last: ${formatDate(lastLF.publishedAt)}` : '';
    } else if (lfGaps[0] && lfGaps[0].durationDays >= 21) {
      notableText = `${lfGaps[0].durationDays} days without a full video`;
      notableDetail = `${formatDate(lfGaps[0].startDate)} – ${formatDate(lfGaps[0].endDate)}`;
    } else if (allGaps[0] && allGaps[0].durationDays >= 10) {
      notableText = `${allGaps[0].durationDays} days with nothing posted`;
      notableDetail = `${formatDate(allGaps[0].startDate)} – ${formatDate(allGaps[0].endDate)}`;
    } else if (data.uploads.length >= 3) {
      const daysSinceValues = data.uploads
        .map((u) => u.daysSincePrevious)
        .filter((d): d is number => d != null);
      if (daysSinceValues.length >= 2) {
        const avgCadence =
          daysSinceValues.reduce((s, d) => s + d, 0) / daysSinceValues.length;
        notableText = `One upload every ${avgCadence.toFixed(1)} days`;
        notableDetail = `${data.uploads.length} uploads in this period`;
      } else {
        notableText = `${data.uploads.length} uploads`;
        notableDetail = `over ${data.observationWindow.days} days`;
      }
    } else {
      notableText = `${data.uploads.length} total uploads`;
      notableDetail = `over ${data.observationWindow.days} days`;
    }

    return { strongest, shorts, notableText, notableDetail };
  }, [data]);

  const handleExport = useCallback(async () => {
    if (!data) return;
    const svgEl = containerRef.current?.querySelector('svg') as SVGSVGElement | null;
    await exportToPNG(slug, data, headline, svgEl, uploadObs);
  }, [slug, data, headline, uploadObs]);

  const handlePeriodChange = useCallback((days: number) => {
    setPeriodDays(days);
  }, []);

  const dirLabel: Record<string, string> = {
    accelerating: 'Going up',
    stable: 'Holding steady',
    declining: 'Going down',
    insufficient: 'Too early to say',
  };
  const lastUpload = data?.uploads.length ? data.uploads[data.uploads.length - 1] : null;
  const daysSinceLastUpload = data && lastUpload
    ? Math.round((new Date(data.observationWindow.endDate).getTime() - new Date(lastUpload.publishedAt).getTime()) / 86400000) : null;
  const stats = data?.channelStats;
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const longforms = data?.uploads.filter(u => u.formatMeta.isLongform).length ?? 0;
  const shortsOut = data?.uploads.filter(u => u.format === 'short').length ?? 0;
  const pauses = data?.gaps.filter(g => g.type === 'all_content').length ?? 0;
  const learnt = learningData && ([
    learningData.strongest && ['Does best', learningData.strongest.meta.label, `${formatNum(learningData.strongest.avgViews)} views on average, over ${count(learningData.strongest.count, 'upload')}`],
    learningData.shorts && learningData.shorts.count > 0 && ['Shorts', dirLabel[learningData.shorts.recentDirection] ?? '', `${formatNum(learningData.shorts.avgViews)} views on average, over ${learningData.shorts.count}`],
    learningData.notableText && ['Worth knowing', learningData.notableText, learningData.notableDetail],
  ].filter(Boolean) as [string, string, string][]);

  return (
    <div className="bhv" style={{ '--line': data?.look?.line ?? SIGNAL } as CSSProperties}>
      <Glow look={data?.look} />
      <header className="band night crown">
        <h1 className="bigtype m-0 text-[clamp(3.2rem,9.5vw,6.6rem)] leading-[.86] max-w-[9ch] text-balance">{artistName}</h1>
        <p className="mt-3 mb-0 text-[16px] font-semibold text-[#d6cfc0]">
          {data ? <>{formatDate(data.observationWindow.startDate)} to {formatDate(data.observationWindow.endDate)}, {data.observationWindow.days} days</> : 'What’s been posted, and what the channel did next'}
        </p>
        {data?.picture && <span className="gate" aria-hidden="true">
          <svg viewBox="0 0 200 150" strokeWidth="8">{[60, 76, 92].map(r => <path key={r} d={`M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150`} />)}</svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data.picture} alt="" referrerPolicy="no-referrer" />
        </span>}
      </header>
      <div className="band night pb-9 pt-7 border-t border-white/15">
        {loading ? <p className="lede" role="status">Reading the channel…</p>
          : error || !data ? <p className="lede" role="alert">{error === '404' ? 'We need two days of figures before we can draw this one.' : 'That didn’t load. Try again in a minute.'}</p>
          : <>
            <p className="lede">{headline}</p>
            {stats && <dl className="figs mt-7">
              {stats.totalSubs != null && <div><dt>Subscribers</dt><dd>{formatNum(stats.totalSubs)}</dd></div>}
              {stats.weeklyAvgViews != null && <div><dt>Views a week{stats.weeklyAvgViews === 0 && (stats.totalViews ?? 0) >= 100_000 && <small>This week isn’t in yet</small>}</dt><dd>{stats.weeklyAvgViews === 0 && (stats.totalViews ?? 0) >= 100_000 ? '—' : formatNum(stats.weeklyAvgViews)}</dd></div>}
              {stats.totalViews != null && <div><dt>Views, all time</dt><dd>{formatNum(stats.totalViews)}</dd></div>}
              {daysSinceLastUpload != null && <div><dt>{daysSinceLastUpload === 1 ? 'Day' : 'Days'} since the last upload</dt><dd>{daysSinceLastUpload}</dd></div>}
            </dl>}
          </>}
      </div>

      {data && !loading && <>
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <PeriodSelector windows={data.availableWindows || []} currentDays={periodDays} onSelect={handlePeriodChange} />
            <button type="button" className="btn" onClick={handleExport}>Save as a picture</button>
          </div>
          <p className="m-0 mb-4 text-[15px] font-medium">The line is views a day, averaged over a week. Under it, every upload on the day it went out. Tap one to see what happened next.</p>
          <div className="scroll" ref={attachContainer}>
            <div style={{ position: 'relative', width: chartWidth }} ref={chartRef}>
              <StoryChart
                data={data}
                startDate={data.observationWindow.startDate}
                endDate={data.observationWindow.endDate}
                projectedEndDate={data.projectedEndDate ?? null}
                width={chartWidth}
                hoveredDate={hoveredDate}
                onHover={setHoveredDate}
                selectedUpload={selectedUpload}
                onSelectUpload={setSelectedUpload}
                baseline={data.baseline}
                onShortGroupHover={handleShortGroupHover}
                hoveredShortGroup={hoveredShortGroup}
              />
              {hoveredShortGroup && shortGroupSvgRect && chartRef.current && (
                <ShortsTooltip group={hoveredShortGroup} svgRect={shortGroupSvgRect} containerRect={chartRef.current.getBoundingClientRect()} />
              )}
            </div>
          </div>
          <p className="m-0 mt-3 text-[15px] font-semibold">
            {count(data.uploads.length, 'upload')}: {count(longforms, 'full video')} and {count(shortsOut, 'Short')}.{pauses > 0 && ` ${count(pauses, 'stretch', 'stretches')} of a week or more with nothing.`}
          </p>
          {selectedUploadData && <UploadDetailPanel key={selectedUploadData.id} upload={selectedUploadData} observation={uploadObs} onClose={() => setSelectedUpload(null)} />}
        </section>

        {!!learnt?.length && <section>
          <h2 className="bigtype rule">What we’re learning</h2>
          <div className="learnt">
            {learnt.map(([what, big, more]) => <div key={what}><h3>{what}</h3><b className="bigtype">{big}</b>{more && <p>{more}</p>}</div>)}
          </div>
          <button type="button" className="btn mt-7" aria-expanded={showFormats} onClick={() => setShowFormats(!showFormats)}>{showFormats ? 'Hide the formats' : 'See every format'}</button>
          {showFormats && <FormatBreakdownPanel breakdown={data.formatBreakdown} />}
        </section>}

        <ViewingVsPublishing payload={formatPayload} uploads={data.uploads} viewWindow={viewWindow} onWindow={setViewWindow} />

        <p className="mt-12 mb-0 text-[13px] text-secondary">
          Figures from YouTube, updated {new Date(data.lastUpdated).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.
        </p>
      </>}
    </div>
  );
}
