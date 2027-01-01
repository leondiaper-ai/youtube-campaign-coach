'use client';

/** Channel behaviour: what went up, and what the channel did next. The graph itself is `BehaviourGraph.tsx`. */
import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from 'react';
import { daysSince as daysAgo, fmtNum } from '@/lib/artists';
import { allFull, bestFull, called, pace } from '@/lib/behaviourWords';
import { Glow } from '@/components/ui/Glow';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import { namesApart } from '@/lib/behaviourGraph';
import { color } from '@/lib/design/tokens';
import BehaviourGraph from './BehaviourGraph';
import './board.css';
import { type UploadFormat, type ClassifiedUpload } from '@/lib/formatClassifier';

// ── Design tokens ────────────────────────────────────────────────────────

const INK    = '#0E0E0E';
const SMOKE  = '#6A645B';
const GHOST  = '#D4CFC6';
const SIGNAL = '#FF4A1C';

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
  viewVelocity: VelocityPoint[];
  subscriberGains: SubsPoint[];
  uploads: ClassifiedUpload[];
  gaps: ContentGap[];
  milestones: Milestone[];
  formatBreakdown: FormatBreakdown[];
  learnings: Learning[];
  uploadObservation: UploadObservation | null;
  availableWindows: AvailableWindow[];
  lastUpdated: string;
};

type Props = { slug: string; artistName: string };

// ── Helpers ──────────────────────────────────────────────────────────────

const formatNum = fmtNum;

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// ── Headline generator (V5 — behaviour-focused) ─────────────────────────

function generateHeadline(data: BehaviourData): string {
  const vel = data.viewVelocity.filter((v) => v.rollingAvg7d != null);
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
  const daysSince = lastUpload ? daysAgo(lastUpload.publishedAt) : null;

  const sortedGaps = [...data.gaps]
    .filter((g) => g.type === 'all_content')
    .sort((a, b) => b.durationDays - a.durationDays);
  const longestGap = sortedGaps[0];

  const best = bestFull(data.formatBreakdown);
  const lastFull = longform[longform.length - 1];

  // Rising + content — reference specific content
  if (change > 0.15 && longform.length >= 2) {
    return `Views are up over this period.${best ? ` Of the full videos, ${best.name} do best.` : ''} The latest full video is ${called(lastFull.title)}.`;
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
    const lastTitle = lastUpload && called(lastUpload.title);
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
    return `Views are holding steady.${best ? ` Of the full videos, ${best.name} do best, at ${formatNum(best.avg)} views on average.` : ''}`;
  }

  // Very few uploads
  if (uploads.length <= 2) {
    return `Only ${uploads.length} upload${uploads.length !== 1 ? 's' : ''} in ${data.observationWindow.days} days.`;
  }

  // Default — mention cadence
  return `${uploads.length} uploads in ${data.observationWindow.days} days. ${pace(uploads.length, data.observationWindow.days)}.`;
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
        <p className="m-0 mt-2 text-[16px] font-semibold">{formatNum(upload.viewCount)} views{upload.daysSincePrevious != null && `, ${upload.daysSincePrevious} ${upload.daysSincePrevious === 1 ? 'day' : 'days'} after the one before`}</p>
        {seen.length > 0 && <>
          <p className="m-0 mt-6 mb-3 text-[15px] font-bold">What the whole channel gained around it</p>
          <dl className="figs sm" style={{ '--n': 3 } as CSSProperties}>
            {seen.map(([when, views, subs]) => <div key={when}><dt>{when}{subs != null && <small>{subs < 0 ? '' : '+'}{formatNum(subs)} subscribers</small>}</dt><dd>{views != null ? `${views < 0 ? '' : '+'}${formatNum(views)}` : '—'}</dd></div>)}
          </dl>
        </>}
        {observation?.nextUpload && <p className="m-0 mt-5 text-[15px] font-medium">Next up was <strong>{observation.nextUpload.title}</strong>, {observation.nextUpload.daysAfter} day{observation.nextUpload.daysAfter === 1 ? '' : 's'} later.
          {observation.nextLongform && observation.nextLongform.daysAfter !== observation.nextUpload.daysAfter && <> The next full video was <strong>{observation.nextLongform.title}</strong>, {observation.nextLongform.daysAfter} days later.</>}</p>}
        {upload.formatMeta.isLongform && observation?.followUpWindow?.summary && <p className="m-0 mt-3 text-[15px] font-medium">In the second week, {observation.followUpWindow.summary}</p>}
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
          <p className="m-0 text-[14px] font-bold flex items-center gap-2"><i className="inline-block w-3 h-3 rounded-full" style={{ background: fb.format === 'short' ? color.shorts : color.longform }} />{fb.meta.label}</p>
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

// ── The saved picture ───────────────────────────────────────────────────

/** Always drawn wide, whatever it's saved from, so a phone and a laptop give the same picture. */
const SHEET = 1200;
async function savePicture(slug: string, data: BehaviourData, headline: string, svg: SVGSVGElement): Promise<void> {
  const edge = 60, W = SHEET + edge * 2, tall = Number(svg.getAttribute('height')), night = 250, H = night + 96 + tall + 80, dense = 2;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = W * dense; canvas.height = H * dense; ctx.scale(dense, dense);
  await document.fonts?.ready;
  const body = getComputedStyle(document.body).fontFamily, big = getComputedStyle(document.querySelector('.bhv .bigtype') ?? document.body).fontFamily;
  ctx.fillStyle = '#FAF7F2'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, night);
  ctx.fillStyle = data.look?.line ?? SIGNAL; ctx.fillRect(0, night, W, 5);
  ctx.fillStyle = '#F6EFE0'; if ('fontStretch' in ctx) ctx.fontStretch = 'condensed';
  let size = 92; do ctx.font = `800 ${size}px ${big}`; while (ctx.measureText(data.artist.name).width > SHEET && (size -= 4) > 40);
  ctx.fillText(data.artist.name, edge, 130);
  if ('fontStretch' in ctx) ctx.fontStretch = 'normal';
  ctx.font = `600 24px ${body}`;
  let row = '', y = 178;
  for (const word of headline.split(' ')) { const next = row ? `${row} ${word}` : word; if (ctx.measureText(next).width > SHEET && row) { ctx.fillText(row, edge, y); row = word; y += 32; } else row = next; }
  ctx.fillText(row, edge, y);
  let x = edge; ctx.font = `600 17px ${body}`;
  for (const [name, fill] of [['Views a day, averaged over a week', data.look?.line ?? SIGNAL], ['Full videos', color.longform], ['Shorts', color.shorts]]) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x + 7, night + 49, 7, 0, 7); ctx.fill();
    ctx.fillStyle = INK; ctx.fillText(name, x + 24, night + 55); x += 24 + ctx.measureText(name).width + 34;
  }
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.style.fontFamily = 'Inter, system-ui, sans-serif';
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' })), img = new Image();
  try {
    await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = no; img.src = url; });
    ctx.drawImage(img, edge, night + 82, SHEET, tall);
  } finally { URL.revokeObjectURL(url); }
  ctx.fillStyle = SMOKE; ctx.font = `500 16px ${body}`;
  ctx.fillText(`${formatDate(data.observationWindow.startDate)} to ${formatDate(data.observationWindow.endDate)}. Figures from YouTube.`, edge, H - 32);
  const link = document.createElement('a');
  link.download = `${slug}-channel-behaviour.png`; link.href = canvas.toDataURL('image/png'); link.click();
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
    <div className="split" aria-hidden="true">{long > 0 && <i style={{ width: `${long / total * 100}%`, background: 'linear-gradient(90deg,var(--line),color-mix(in srgb,var(--line) 62%,var(--lift)))' }} />}{short > 0 && <i style={{ width: `${short / total * 100}%`, background: '#111' }} />}</div>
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

export default function CampaignBehaviour({ slug, artistName }: Props) {
  const [data, setData] = useState<BehaviourData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUpload, setSelectedUpload] = useState<string | null>(null);
  const [uploadObs, setUploadObs] = useState<UploadObservation | null>(null);
  /** Uploads that share a mark on the graph, when one with company is tapped. */
  const [together, setTogether] = useState<ClassifiedUpload[]>([]);
  const [saving, setSaving] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [periodDays, setPeriodDays] = useState<number>(9999);
  const [showFormats, setShowFormats] = useState(false);
  const [chartWidth, setChartWidth] = useState(700);

  /* Viewing-vs-publishing comparison. /api/format-split reads cached
     Watcher data only, so this costs no YouTube quota and is safe to
     fetch alongside the behaviour payload rather than after it. */
  const [formatPayload, setFormatPayload] = useState<FormatSplitPayload | null>(null);
  const [viewWindow, setViewWindow] = useState<7 | 30 | 90>(7);

  // Fetch data
  useEffect(() => {
    setLoading(true);
    setError(null);
    setSelectedUpload(null);
    setTogether([]);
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
    roRef.current?.disconnect();
    roRef.current = null;
    if (!node) return;
    setChartWidth(node.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setChartWidth(entry.contentRect.width);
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

    const best = bestFull(data.formatBreakdown), full = allFull(data.formatBreakdown);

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
      notableText = pace(data.uploads.length, data.observationWindow.days);
      notableDetail = `${data.uploads.length} uploads over ${data.observationWindow.days} days`;
    } else {
      notableText = `${data.uploads.length} total uploads`;
      notableDetail = `over ${data.observationWindow.days} days`;
    }

    return { best, full, shorts, notableText, notableDetail };
  }, [data]);

  const pick = useCallback((uploads: ClassifiedUpload[] | null) => { setSelectedUpload(uploads?.[0].id ?? null); setTogether(uploads ?? []); }, []);

  // The wide copy is only on the page while the picture is being made.
  useEffect(() => {
    const svg = saving && sheetRef.current?.querySelector('svg');
    if (!svg || !data) return;
    savePicture(slug, data, headline, svg).catch(() => window.alert('That picture didn’t save. Try again in a minute.')).finally(() => setSaving(false));
  }, [saving, slug, data, headline]);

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
  const daysSinceLastUpload = lastUpload ? daysAgo(lastUpload.publishedAt) : null;
  const stats = data?.channelStats;
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const longforms = data?.uploads.filter(u => u.formatMeta.isLongform).length ?? 0;
  const shortsOut = data?.uploads.filter(u => u.format === 'short').length ?? 0;
  const fans = (data?.subscriberGains ?? []).reduce((n, d) => n + (d.dailySubGain ?? 0), 0);
  /** The last day YouTube's own total moved. */
  const known = data?.viewVelocity[data.viewVelocity.length - 1]?.date, waiting = data && known ? Math.round((Date.parse(data.observationWindow.endDate) - Date.parse(known)) / 86_400_000) : 0;
  const pauses = data?.gaps.filter(g => g.type === 'all_content').length ?? 0;
  const learnt = learningData && ([
    learningData.best ? ['Best full videos', learningData.best.name.charAt(0).toUpperCase() + learningData.best.name.slice(1), `${formatNum(learningData.best.avg)} views on average, over ${learningData.best.count}`]
      : learningData.full && ['Full videos', `${formatNum(learningData.full.avg)} views on average`, `Over ${count(learningData.full.count, 'upload')}`],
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
            <button type="button" className="btn" disabled={saving} onClick={() => setSaving(true)}>{saving ? 'Saving…' : 'Save as a picture'}</button>
          </div>
          <ul className="key">
            <li><i className="l" />Views a day, averaged over a week</li>
            <li><i style={{ background: color.longform }} />Full videos</li>
            <li><i className="s" style={{ background: color.shorts }} />Shorts, taller for more</li>
          </ul>
          <div ref={attachContainer}>
            <BehaviourGraph data={data} width={chartWidth} line={data.look?.line ?? SIGNAL} picked={selectedUpload} onPick={pick} />
          </div>
          {saving && <div ref={sheetRef} className="sheet" aria-hidden="true"><BehaviourGraph data={data} width={SHEET} line={data.look?.line ?? SIGNAL} id="sheet" /></div>}
          <p className="m-0 mt-4 text-[15px] font-semibold">
            {data.uploads.length ? `${count(longforms, 'full video')} and ${count(shortsOut, 'Short')}.` : 'Nothing went up in this period.'}{pauses > 0 && ` ${count(pauses, 'stretch', 'stretches')} of a week or more with nothing.`}{fans > 0 && ` ${formatNum(fans)} more subscribers.`}{data.uploads.length > 0 && ' Tap one to see what happened next.'}
          </p>
          {waiting >= 3 && known && <p className="note">YouTube last moved this channel’s total on {formatDate(known)}, so the line stops there. It catches up in one go, and we spread that over the days it covers.</p>}
          {together.length > 1 && <div className="pills mt-5" role="group" aria-label="Uploads around the same time">
            {together.slice(0, 12).map((u, i, all) => <button key={u.id} type="button" className="btn" aria-pressed={u.id === selectedUpload} onClick={() => setSelectedUpload(u.id)}>{namesApart(all, data.artist.name)[i]}</button>)}
          </div>}
          {selectedUploadData && <UploadDetailPanel key={selectedUploadData.id} upload={selectedUploadData} observation={uploadObs} onClose={() => pick(null)} />}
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
