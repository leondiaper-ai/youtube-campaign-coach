'use client';

import { classifyLaunchType, CONTENT_TYPE_LABEL, type LaunchContentType } from '@/lib/launchContentType';

import { useMemo, type CSSProperties } from 'react';
import MoreRow from './artist/MoreRow';
import './board.css';

// ─── Types ─────────────────────────────────────────────────────────────────
export type LaunchVideo = {
  videoId: string;
  title: string;
  publishedAt: string;
  durationSeconds: number;
  kind: 'short' | 'video';
  views: number;
  likes: number;
  comments: number;
};

export type LaunchModuleProps = {
  recentUploads: LaunchVideo[];
  uploads30d: number;
  shorts14d: number;
  daysSinceLastUpload: number | null;
  subs7Delta: number | null;
  views7Delta: number | null;
  viewHistory: { x: number; y: number }[];
};

// ─── Content type ──────────────────────────────────────────────────────────
/* Classification moved to lib/launchContentType so SERVER code can use it.
   This file is 'use client', and a function imported from a client module
   into server code arrives as a reference proxy that throws when called —
   it took every artist page down once already. Re-exported here so existing
   importers of this module keep working. */
export {
  classifyLaunchType, CONTENT_TYPE_LABEL,
  type LaunchContentType,
} from '@/lib/launchContentType';

function isSupportContent(ct: LaunchContentType): boolean {
  return ct === 'BTS' || ct === 'LIVE' || ct === 'VISUALIZER';
}

// ─── Internal state types ──────────────────────────────────────────────────
type LaunchState = 'STRONG' | 'BUILDING' | 'MIXED' | 'WEAK';
type PreLaunchState = 'HOT' | 'WARM' | 'COLD';
type MomentumState = 'ACCELERATING' | 'SUSTAINING' | 'DECAYING' | 'BUILDING';

// ─── Display state (what the user sees) ────────────────────────────────────
type DisplayStatus = 'Strong launch' | 'Building' | 'Mixed signals' | 'Too early' | 'Weak';

function toDisplayStatus(state: LaunchState, tooEarly: boolean): DisplayStatus {
  if (tooEarly) return 'Too early';
  switch (state) {
    case 'STRONG': return 'Strong launch';
    case 'BUILDING': return 'Building';
    case 'MIXED': return 'Mixed signals';
    case 'WEAK': return 'Weak';
  }
}

// ─── Signal tags (simple human labels) ─────────────────────────────────────
type SignalLevel = 'High' | 'Medium' | 'Low' | 'Strong' | 'Average' | 'Weak' | 'Too early';

function reachSignal(metrics: LaunchMetrics, tooEarly: boolean): SignalLevel {
  if (tooEarly) return 'Too early';
  if (!metrics.velocityAvailable) return 'Too early';
  if (metrics.velocityMultiple != null && metrics.velocityMultiple >= 2) return 'High';
  if (metrics.velocityMultiple != null && metrics.velocityMultiple >= 1) return 'Medium';
  return 'Low';
}

function engagementSignal(metrics: LaunchMetrics): SignalLevel {
  if (metrics.engagement == null) return 'Too early';
  if (metrics.engagement >= 5) return 'Strong';
  if (metrics.engagement >= 2) return 'Average';
  return 'Weak';
}

function conversionSignal(metrics: LaunchMetrics): SignalLevel {
  if (metrics.conversionInsufficient) return 'Too early';
  if (metrics.conversion == null) return 'Too early';
  if (metrics.conversion >= 1) return 'Strong';
  return 'Weak';
}

const SIGNAL_COLOR: Record<SignalLevel, string> = {
  High:   '#0C6A3F', Medium: '#7A5A00', Low: '#8A1F0C',
  Strong: '#0C6A3F', Average: '#7A5A00', Weak: '#8A1F0C',
  'Too early': '#5d574e',
};

// ─── Summary sentence generation ───────────────────────────────────────────

function generateSummary(
  status: DisplayStatus,
  metrics: LaunchMetrics,
  contentType: LaunchContentType,
  launchHours: number,
): string {
  const support = isSupportContent(contentType);
  const liked = metrics.engagement != null && metrics.engagement > 5;
  const cold = metrics.engagement != null && metrics.engagement < 2;
  const slow = metrics.velocityAvailable && metrics.velocityMultiple != null && metrics.velocityMultiple < 1;

  if (status === 'Too early') {
    const wait = launchHours < 72 ? 'Check back three days after upload for a fair read.' : 'It needs more views for a fair read.';
    return `${liked ? 'A good early reaction.' : 'Too early to judge.'} ${wait}`;
  }
  if (status === 'Strong launch') return 'A strong start. It already has far more views than a typical video here.';
  if (status === 'Mixed signals') {
    if (slow && liked) return support ? 'People who watch it like it, but it hasn’t reached as many as usual yet.' : 'People who watch it like it, but fewer than usual have found it. Try a new thumbnail or title.';
    if (metrics.conversionInsufficient) return 'People are watching and reacting. It’s too early to say if they’re subscribing.';
    return 'Mixed so far. Some signs are good and others need attention.';
  }
  if (status === 'Building') {
    if (!metrics.velocityAvailable) return 'There’s nothing similar on the channel to compare it with yet.';
    return support ? 'Building slowly, which is normal for this kind of video.' : 'A steady start. Nothing to worry about yet.';
  }
  if (cold && slow) return 'Few people are finding it, and few of those react. Look at the thumbnail and title first.';
  return 'It has fewer views than a typical video here so far. Look at the thumbnail, the title and where it’s being shared.';
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function daysSincePublish(publishedAt: string): number {
  return Math.floor((Date.now() - new Date(publishedAt).getTime()) / 86400000);
}
function hoursSincePublish(publishedAt: string): number {
  return Math.floor((Date.now() - new Date(publishedAt).getTime()) / 3600000);
}
function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}
function fmtPct(n: number): string {
  if (n >= 100) return Math.round(n) + '%';
  if (n >= 10) return n.toFixed(1) + '%';
  return n.toFixed(2) + '%';
}
function findLaunchVideo(uploads: LaunchVideo[]): LaunchVideo | null {
  const candidates = uploads
    .filter((u) => u.kind === 'video' && daysSincePublish(u.publishedAt) <= 10)
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  return candidates[0] ?? null;
}

function fmtHoursAgo(hours: number): string {
  if (hours < 24) return `${hours}h since upload`;
  return `${Math.floor(hours / 24)} days since upload`;
}

// ─── Baseline (all logic preserved) ────────────────────────────────────────

type BaselineResult = { median: number; count: number; available: boolean; label: string };

function computeTypeAwareBaseline(
  uploads: LaunchVideo[], launchId: string, launchType: LaunchContentType,
): BaselineResult {
  const others = uploads.filter((u) => u.kind === 'video' && u.videoId !== launchId && u.views > 0);
  const typePool = (types: LaunchContentType[]) =>
    others.filter((u) => types.includes(classifyLaunchType(u.title, u.kind)));
  const median = (arr: LaunchVideo[]): number => {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a.views - b.views);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? Math.round((sorted[mid - 1].views + sorted[mid].views) / 2) : sorted[mid].views;
  };
  switch (launchType) {
    case 'OFFICIAL_VIDEO': {
      const pool = others;
      return pool.length > 0
        ? { median: median(pool), count: pool.length, available: true, label: 'channel baseline' }
        : { median: 0, count: 0, available: false, label: 'no baseline data' };
    }
    case 'LYRIC_VIDEO': {
      const pool = typePool(['LYRIC_VIDEO']);
      if (pool.length >= 2) return { median: median(pool), count: pool.length, available: true, label: 'lyric video baseline' };
      return others.length > 0
        ? { median: median(others), count: others.length, available: true, label: 'channel baseline' }
        : { median: 0, count: 0, available: false, label: 'no baseline data' };
    }
    case 'VISUALIZER': {
      const pool = typePool(['VISUALIZER']);
      if (pool.length >= 2) return { median: median(pool), count: pool.length, available: true, label: 'visualizer baseline' };
      const supportPool = typePool(['VISUALIZER', 'LYRIC_VIDEO', 'BTS']);
      if (supportPool.length >= 2) return { median: median(supportPool), count: supportPool.length, available: true, label: 'support content baseline' };
      return others.length > 0
        ? { median: median(others), count: others.length, available: true, label: 'channel baseline' }
        : { median: 0, count: 0, available: false, label: 'no baseline data' };
    }
    case 'BTS': {
      const pool = typePool(['BTS']);
      if (pool.length >= 2) return { median: median(pool), count: pool.length, available: true, label: 'BTS baseline' };
      const supportPool = typePool(['BTS', 'VISUALIZER', 'LIVE']);
      if (supportPool.length >= 2) return { median: median(supportPool), count: supportPool.length, available: true, label: 'support content baseline' };
      return { median: 0, count: 0, available: false, label: 'support content benchmark unavailable' };
    }
    case 'LIVE': {
      const pool = typePool(['LIVE']);
      if (pool.length >= 2) return { median: median(pool), count: pool.length, available: true, label: 'live performance baseline' };
      return others.length > 0
        ? { median: median(others), count: others.length, available: true, label: 'channel baseline' }
        : { median: 0, count: 0, available: false, label: 'no baseline data' };
    }
    default: {
      return others.length > 0
        ? { median: median(others), count: others.length, available: true, label: 'channel baseline' }
        : { median: 0, count: 0, available: false, label: 'no baseline data' };
    }
  }
}

// ─── Pre-Launch (preserved) ────────────────────────────────────────────────

function computePreLaunch(
  uploads30d: number, shorts14d: number, daysSinceLastUpload: number | null,
): { state: PreLaunchState; signals: boolean[]; labels: string[] } {
  const s1 = uploads30d > 5;
  const s2 = shorts14d > 5;
  const s3 = daysSinceLastUpload != null && daysSinceLastUpload < 7;
  const signals = [s1, s2, s3];
  const labels = [
    `${uploads30d} ${uploads30d === 1 ? 'upload' : 'uploads'} in 30 days`,
    `${shorts14d} ${shorts14d === 1 ? 'Short' : 'Shorts'} in two weeks`,
    daysSinceLastUpload != null
      ? daysSinceLastUpload < 1 ? 'Posted today' : `Last posted ${daysSinceLastUpload} ${daysSinceLastUpload === 1 ? 'day' : 'days'} ago` : 'No uploads found',
  ];
  const count = signals.filter(Boolean).length;
  const state: PreLaunchState = count >= 3 ? 'HOT' : count >= 2 ? 'WARM' : 'COLD';
  return { state, signals, labels };
}

// ─── Launch metrics (preserved) ────────────────────────────────────────────

type LaunchMetrics = {
  velocity: number | null;
  velocityMultiple: number | null;
  velocityAvailable: boolean;
  engagement: number | null;
  conversion: number | null;
  conversionInsufficient: boolean;
  baseline: BaselineResult;
};

function computeLaunchMetrics(
  launch: LaunchVideo, uploads: LaunchVideo[],
  subs7Delta: number | null, views7Delta: number | null,
  contentType: LaunchContentType,
): LaunchMetrics {
  const baseline = computeTypeAwareBaseline(uploads, launch.videoId, contentType);
  const velocityAvailable = baseline.available && baseline.median > 0;
  const velocity = velocityAvailable ? (launch.views / baseline.median) * 100 : null;
  const velocityMultiple = velocityAvailable ? launch.views / baseline.median : null;
  const engagement = launch.views > 0
    ? ((launch.likes + launch.comments) / launch.views) * 100 : null;
  const launchHours = hoursSincePublish(launch.publishedAt);
  const conversionInsufficient = launch.views < 10000 || launchHours < 72;
  const conversion = !conversionInsufficient && views7Delta != null && views7Delta > 0 && subs7Delta != null
    ? (subs7Delta / views7Delta) * 100 : null;
  return { velocity, velocityMultiple, velocityAvailable, engagement, conversion, conversionInsufficient, baseline };
}

// ─── Launch state derivation (preserved) ───────────────────────────────────

function deriveLaunchState(
  metrics: LaunchMetrics, contentType: LaunchContentType,
  launchHours: number, preLaunch: { state: PreLaunchState },
): LaunchState {
  const { velocityMultiple, velocityAvailable, engagement, conversion, conversionInsufficient } = metrics;
  const support = isSupportContent(contentType);
  const strongEngagement = engagement != null && engagement > 5;
  const weakEngagement = engagement != null && engagement < 2;
  const strongConversion = conversion != null && conversion > 1;
  const weakConversion = !conversionInsufficient && conversion != null && conversion < 0.2;
  const strongVelocity = velocityAvailable && velocityMultiple != null && velocityMultiple > 2;
  const weakVelocity = velocityAvailable && velocityMultiple != null && velocityMultiple < 1;
  const modestVelocity = velocityAvailable && velocityMultiple != null && velocityMultiple >= 1 && velocityMultiple <= 2;
  const strongSignals = [strongEngagement, strongConversion].filter(Boolean).length;

  if (strongVelocity && strongSignals >= 1) return 'STRONG';
  if (launchHours < 72) {
    if (weakEngagement && weakVelocity) return 'WEAK';
    return 'BUILDING';
  }
  if (weakVelocity && strongEngagement) return 'MIXED';
  if (!velocityAvailable && strongEngagement) return 'MIXED';
  if (weakConversion && (preLaunch.state === 'HOT' || preLaunch.state === 'WARM')) return 'MIXED';
  if (support && !weakEngagement) return 'MIXED';
  if (modestVelocity) return 'BUILDING';
  if (!velocityAvailable && !weakEngagement) return 'BUILDING';
  if (support && !weakEngagement) return 'MIXED';
  if (weakVelocity && weakEngagement) return 'WEAK';
  if (weakVelocity && weakConversion) return 'WEAK';
  return 'BUILDING';
}

// ─── Momentum (preserved) ──────────────────────────────────────────────────

type MomentumData = {
  state: MomentumState;
  week1Avg: number | null;
  week2Avg: number | null;
  week3Avg: number | null;
};

function computeMomentum(
  launch: LaunchVideo, viewHistory: { x: number; y: number }[],
): MomentumData {
  const publishTs = new Date(launch.publishedAt).getTime();
  const dayMs = 86400000;
  function avgForWeek(weekNum: number): number | null {
    const start = publishTs + (weekNum - 1) * 7 * dayMs;
    const end = publishTs + weekNum * 7 * dayMs;
    const points = viewHistory.filter((p) => p.x >= start && p.x < end);
    if (points.length === 0) return null;
    return points.reduce((sum, p) => sum + p.y, 0) / points.length;
  }
  const week1Avg = avgForWeek(1);
  const week2Avg = avgForWeek(2);
  const week3Avg = avgForWeek(3);
  let state: MomentumState = 'BUILDING';
  if (week1Avg != null && week2Avg != null && week1Avg > 0) {
    const ratio = week2Avg / week1Avg;
    if (ratio > 1.0) state = 'ACCELERATING';
    else if (ratio >= 0.7) state = 'SUSTAINING';
    else if (ratio < 0.5) state = 'DECAYING';
    else state = 'SUSTAINING';
  }
  return { state, week1Avg, week2Avg, week3Avg };
}

// ─── Words for the states above ────────────────────────────────────────────

const PRE_WORD: Record<PreLaunchState, string> = { HOT: 'Busy', WARM: 'Steady', COLD: 'Quiet' };
const TREND_WORD: Record<MomentumState, string> = { ACCELERATING: 'Rising', SUSTAINING: 'Holding up', DECAYING: 'Falling', BUILDING: 'Too early to say' };

// ─── Launch window chart (System 2 only) ───────────────────────────────────

function LaunchWindowChart({ viewHistory, publishTs }: { viewHistory: { x: number; y: number }[]; publishTs: number }) {
  const dayMs = 86400000;
  const windowEnd = publishTs + 10 * dayMs;
  // YouTube's counter moves in jumps, so single days read as a spike then nothing. A running total doesn't.
  let total = 0;
  const windowPoints = viewHistory.filter((p) => p.x >= publishTs && p.x <= windowEnd).sort((a, b) => a.x - b.x).map((p) => ({ x: p.x, y: (total += Math.max(0, p.y)) }));
  if (windowPoints.length < 2) return <p className="note">Not enough days to draw yet.</p>;
  const W = 320; const H = 80; const pad = 4;
  const ys = windowPoints.map((p) => p.y);
  const minY = 0; const maxY = Math.max(...ys);
  const rangeY = maxY - minY || 1;
  const minX = windowPoints[0].x; const maxX = windowPoints[windowPoints.length - 1].x;
  const rangeX = maxX - minX || 1;
  const toX = (x: number) => pad + ((x - minX) / rangeX) * (W - pad * 2);
  const toY = (y: number) => H - pad - ((y - minY) / rangeY) * (H - pad * 2);
  const linePath = windowPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');
  const areaPath = `M${toX(windowPoints[0].x).toFixed(1)},${(H - pad).toFixed(1)} ` + windowPoints.map((p) => `L${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ') + ` L${toX(windowPoints[windowPoints.length - 1].x).toFixed(1)},${(H - pad).toFixed(1)} Z`;
  const markerDays = [1, 3, 7];
  const markers = markerDays.map((d) => {
    const targetTs = publishTs + d * dayMs;
    const closest = windowPoints.reduce((best, p) => Math.abs(p.x - targetTs) < Math.abs(best.x - targetTs) ? p : best);
    if (Math.abs(closest.x - targetTs) > dayMs * 0.6) return null;
    return { day: d, x: toX(closest.x), y: toY(closest.y), views: closest.y };
  }).filter(Boolean) as { day: number; x: number; y: number; views: number }[];
  return (
    <div>
      <svg className="w-full h-auto max-w-[620px]" role="img" aria-label="Views added to the whole channel since upload, as a running total" viewBox={`0 0 ${W} ${H + 18}`}>
        <path d={areaPath} fill="var(--lit)" fillOpacity={0.14} stroke="none" />
        <path d={linePath} fill="none" stroke="var(--lit)" strokeWidth={2} strokeLinejoin="round" />
        {markers.map((m) => (
          <g key={m.day}>
            <circle cx={m.x} cy={m.y} r={3.5} fill="#111" />
            <text x={m.x} y={H + 12} textAnchor={m.x > W - 24 ? "end" : m.x < 24 ? "start" : "middle"} fill="#5d574e" fontSize={11} fontWeight={600}>Day {m.day}</text>
          </g>
        ))}
      </svg>
      <p className="note">{fmtNum(total)} views added across the channel in the first {Math.max(1, Math.round((windowPoints[windowPoints.length - 1].x - publishTs) / dayMs))} days.</p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function LaunchModule({
  recentUploads, uploads30d, shorts14d, daysSinceLastUpload,
  subs7Delta, views7Delta, viewHistory,
}: LaunchModuleProps) {
  const launch = useMemo(() => findLaunchVideo(recentUploads), [recentUploads]);
  if (!launch) return null;

  const launchHours = hoursSincePublish(launch.publishedAt);
  const contentType = classifyLaunchType(launch.title, launch.kind);
  const typeLabel = CONTENT_TYPE_LABEL[contentType];

  // ── All computation (preserved) ──────────────────────────────────────────
  const metrics = computeLaunchMetrics(launch, recentUploads, subs7Delta, views7Delta, contentType);
  const preLaunch = computePreLaunch(uploads30d, shorts14d, daysSinceLastUpload);
  const launchState = deriveLaunchState(metrics, contentType, launchHours, preLaunch);
  const momentum = computeMomentum(launch, viewHistory);
  const publishTs = new Date(launch.publishedAt).getTime();

  // ── Display layer ────────────────────────────────────────────────────────
  const tooEarly = launchHours < 72 || launch.views < 10000;
  const displayStatus = toDisplayStatus(launchState, tooEarly);
  const summary = generateSummary(displayStatus, metrics, contentType, launchHours);

  const reach = reachSignal(metrics, tooEarly);
  const eng = engagementSignal(metrics);
  const conv = conversionSignal(metrics);

  const times = metrics.velocityAvailable && metrics.velocityMultiple != null ? `${metrics.velocityMultiple.toFixed(1)}×` : null;
  const reactions = launch.likes + launch.comments;
  const weeks = [momentum.week1Avg, momentum.week2Avg, momentum.week3Avg].flatMap((avg, i) => avg != null ? [{ n: i + 1, avg }] : []);
  const reads: [string, SignalLevel][] = [['Reach', reach], ['Reactions', eng], ['New subscribers', conv]];

  return (
    <MoreRow name="Latest video" says={summary.split('. ')[0].replace(/\.$/, '')}>
    <div className="launch">
      <div className="lead">
        <a href={`https://www.youtube.com/watch?v=${launch.videoId}`} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${launch.title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${launch.videoId}/hq720.jpg`} alt="" loading="lazy" />
          <span>{typeLabel}</span>
        </a>
        <div className="min-w-0">
          <p className="says">{summary}</p>
          <p className="which"><b>{launch.title}</b>{fmtNum(launch.views)} views, {fmtHoursAgo(launchHours)}</p>
          <dl className="reads">
            {reads.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="bigtype" style={{ color: SIGNAL_COLOR[value] }}>{value}</dd></div>)}
          </dl>
        </div>
      </div>

      <details>
        <summary className="btn"><span className="more">See the numbers</span><span className="less">Hide the numbers</span></summary>
        <div className="inside">
          <dl className="figs" style={{ '--n': 4 } as CSSProperties}>
            <div><dt>Views<small>{fmtNum(launch.likes)} likes</small></dt><dd>{fmtNum(launch.views)}</dd></div>
            {times && <div><dt>A typical video here<small>All-time views, against {metrics.baseline.count} {metrics.baseline.count === 1 ? 'other' : 'others'} with around {fmtNum(metrics.baseline.median)}</small></dt><dd>{times}</dd></div>}
            {metrics.engagement != null && <div><dt>Liked or commented<small>{fmtNum(reactions)} likes and comments</small></dt><dd>{fmtPct(metrics.engagement)}</dd></div>}
            {!metrics.conversionInsufficient && metrics.conversion != null && <div><dt>Subscribed<small>New subscribers against channel views this week</small></dt><dd>{fmtPct(metrics.conversion)}</dd></div>}
          </dl>
          {metrics.conversionInsufficient && <p className="note">New subscribers show here after 10K views, or three days.</p>}

          <div className="pair">
            <div>
              <h3>How busy the channel is: {PRE_WORD[preLaunch.state].toLowerCase()}</h3>
              <ul>{preLaunch.labels.map((label, i) => <li key={label} data-good={preLaunch.signals[i]}>{label}</li>)}</ul>
            </div>
            {/* Whole-channel daily gains: the launch is the reason for the window, not the thing measured. */}
            <div>
              <h3>The whole channel since: {TREND_WORD[momentum.state].toLowerCase()}</h3>
              {weeks.length > 0 && <dl className="figs sm" style={{ '--n': 3 } as CSSProperties}>
                {weeks.map(w => <div key={w.n}><dt>Views a day<small>Week {w.n}</small></dt><dd>{fmtNum(Math.round(w.avg))}</dd></div>)}
              </dl>}
            </div>
          </div>

          {viewHistory.length >= 2 && <div className="mt-8">
            <h3>Views added since it came out, whole channel</h3>
            <LaunchWindowChart viewHistory={viewHistory} publishTs={publishTs} />
          </div>}

        </div>
      </details>
    </div>
    </MoreRow>
  );
}
