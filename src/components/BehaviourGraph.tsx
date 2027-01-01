'use client';

import { useMemo, useState } from 'react';
import { fmtNum } from '@/lib/artists';
import { groups, labels, nameOf, scale, ticks, type Group } from '@/lib/behaviourGraph';
import { color } from '@/lib/design/tokens';
import type { ClassifiedUpload } from '@/lib/formatClassifier';

/**
 * Views a day, with what went up underneath: full videos on one row, Shorts on the next.
 * It always fits the width it's given, so nobody has to scroll sideways to see the whole campaign.
 * Where things go is worked out in `lib/behaviourGraph.ts`.
 */
type Point = { date: string; rollingAvg7d: number | null };
type Gap = { startDate: string; endDate: string; durationDays: number; type: 'all_content' | 'longform_only' };
export type GraphData = {
  artist: { name: string }; viewVelocity: Point[]; uploads: ClassifiedUpload[]; gaps: Gap[];
  milestones: { date: string; label: string; type: string }[];
  observationWindow: { startDate: string; endDate: string };
};

const DAY = 86_400_000;
/** The page's own cream, `--background`. A variable wouldn't survive into the saved picture. */
const PAGE = '#FAF7F2', WORDS = { fontSize: 13, fill: color.inkMuted } as const;
/** Words that sit over the line stay readable. */
const halo = { paintOrder: 'stroke', stroke: PAGE, strokeWidth: 5, strokeLinejoin: 'round' } as const;
export const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** A smooth line through every point that never bulges past one (Fritsch–Carlson). */
function smooth(p: { x: number; y: number }[]): string {
  if (!p.length) return '';
  const n = p.length, f = (v: number) => v.toFixed(1), s = p.slice(1).map((q, i) => (q.y - p[i].y) / (q.x - p[i].x || 1));
  const m = p.map((_, i) => i === 0 ? s[0] ?? 0 : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2);
  s.forEach((d, i) => {
    if (Math.abs(d) < 1e-9) { m[i] = m[i + 1] = 0; return; }
    const a = m[i] / d, b = m[i + 1] / d, r = a * a + b * b;
    if (r > 9) { const t = 3 / Math.sqrt(r); m[i] = t * a * d; m[i + 1] = t * b * d; }
  });
  return `M${f(p[0].x)},${f(p[0].y)}` + s.map((_, i) => {
    const h = (p[i + 1].x - p[i].x) / 3;
    return `C${f(p[i].x + h)},${f(p[i].y + m[i] * h)} ${f(p[i + 1].x - h)},${f(p[i + 1].y - m[i + 1] * h)} ${f(p[i + 1].x)},${f(p[i + 1].y)}`;
  }).join('');
}

export default function BehaviourGraph({ data, width, line, picked, onPick, id = 'bg' }: {
  data: GraphData; width: number; line: string; picked?: string | null; onPick?: (uploads: ClassifiedUpload[] | null) => void; id?: string;
}) {
  const { startDate, endDate } = data.observationWindow, small = width < 560;
  const [over, setOver] = useState<string | null>(null);
  const [near, setNear] = useState<Group | null>(null);

  // Room at the sides for half a mark, so the first and last aren't cut off.
  const side = 12, W = width - side * 2, H = small ? 210 : 300, top = 30;
  // With nothing posted there are no rows to draw, only the dates.
  const rows = data.uploads.length ? 112 : 0, videosY = H + 34, namesY = H + 64, shortsY = H + rows, datesY = shortsY + 26, full = top + datesY + 8;
  const a = Date.parse(startDate), span = Math.max(1, (Date.parse(endDate) - a) / DAY);
  const toX = (date: string) => Math.max(0, Math.min(W, (Date.parse(date.slice(0, 10)) - a) / DAY / span * W));

  const known = useMemo(() => data.viewVelocity.filter((p): p is { date: string; rollingAvg7d: number } => p.rollingAvg7d != null), [data.viewVelocity]);
  const { top: most, lines } = scale(Math.max(0, ...known.map(p => p.rollingAvg7d))), toY = (v: number) => H - v / most * H;
  const points = known.map(p => ({ x: toX(p.date), y: toY(p.rollingAvg7d) })), path = smooth(points), last = points[points.length - 1];

  const videos = groups(data.uploads.filter(u => u.format !== 'short'), toX, small ? 27 : 25);
  const shorts = groups(data.uploads.filter(u => u.format === 'short'), toX, small ? 11 : 13);
  const names = labels(videos, data.artist.name, W);
  const chosen = data.uploads.find(u => u.id === picked), has = (g: Group) => g.uploads.some(u => u.id === picked);

  // The longest wait for a full video, or the longest silence, whichever there's room to say.
  const gap = rows > 0 && [...data.gaps].filter(g => g.type === 'longform_only' ? g.durationDays >= 21 : g.durationDays >= 14)
    .sort((p, q) => q.durationDays - p.durationDays).find(g => toX(g.endDate) - toX(g.startDate) > 190 && !videos.some(v => v.x > toX(g.startDate) + 12 && v.x < toX(g.endDate) - 12));

  // Named days along the top, as long as they don't run into each other.
  let free = -Infinity;
  const days = data.milestones.filter(m => m.date >= startDate && m.date <= endDate).map(m => {
    const text = m.type === 'campaign_start' ? 'Campaign starts' : m.label.length > 20 ? `${m.label.slice(0, 19).trim()}…` : m.label, x = toX(m.date), w = text.length * 7.1, end = x + w + 6 > W, from = end ? x - w - 6 : x;
    const room = from > free; if (room) free = from + w + 14;
    return { x, text: room ? text : '', end };
  });

  const point = over ? known.find(p => p.date === over) : undefined;
  const tipX = near ? near.x : point ? toX(point.date) : 0;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left - side;
    setOver(new Date(a + Math.round(Math.max(0, Math.min(1, x / W)) * span) * DAY).toISOString().slice(0, 10));
  };
  const mark = (g: Group, y: number, tall: number, what: string, drawn: React.ReactNode) => {
    const said = g.uploads.length === 1 ? `${nameOf(g.uploads[0], data.artist.name)}, ${g.uploads[0].formatMeta.label}, ${when(g.uploads[0].publishedAt)}` : `${g.uploads.length} ${what} around ${when(g.uploads[0].publishedAt)}`;
    const pick = () => onPick?.(has(g) ? null : g.uploads);
    return <g key={g.uploads[0].id} className="mark" role="button" tabIndex={onPick ? 0 : undefined} aria-label={said} aria-pressed={has(g)} onClick={pick}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }}
      onPointerEnter={() => setNear(g)} onPointerLeave={() => setNear(null)} onFocus={() => setNear(g)} onBlur={() => setNear(null)}>
      <rect x={g.x - 11} y={y} width={22} height={tall} fill="transparent" />{drawn}
    </g>;
  };

  return <div className="graph">
    <svg width={width} height={full} viewBox={`0 0 ${width} ${full}`} role="group" aria-label={`Views a day for ${data.artist.name}, and every upload`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => { setOver(null); setNear(null); }}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={line} stopOpacity=".26" /><stop offset="1" stopColor={line} stopOpacity="0" /></linearGradient></defs>
      <g transform={`translate(${side},${top})`}>
        {chosen && [[0, .07], [7, .035]].map(([from, opacity]) => {
          const x = toX(chosen.publishedAt) + from / span * W, w = Math.min(W - x, 7 / span * W);
          return w > 0 && <rect key={from} x={x} y={0} width={w} height={shortsY} fill={color.ink} opacity={opacity} />;
        })}
        {lines.map(v => <line key={v} x1={0} x2={W} y1={toY(v)} y2={toY(v)} stroke={color.line} />)}
        {lines.map(v => <text key={v} x={0} y={toY(v) - 6} {...WORDS}>{fmtNum(v)}</text>)}
        {days.map((d, i) => <line key={i} x1={d.x} x2={d.x} y1={d.text ? -8 : 0} y2={H} stroke={color.inkMuted} strokeDasharray="2 5" />)}
        {points.length > 1 && <path d={`${path}L${last.x.toFixed(1)},${H}L${points[0].x.toFixed(1)},${H}Z`} fill={`url(#${id})`} />}
        <path d={path} fill="none" stroke={line} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {last && <circle cx={last.x} cy={last.y} r={5} fill={line} />}
        {days.map((d, i) => d.text && <text key={i} x={d.x} y={-14} textAnchor={d.end ? 'end' : 'start'} {...WORDS} fill={color.ink} fontWeight={600}>{d.text}</text>)}
        <line x1={0} x2={W} y1={H} y2={H} stroke={color.lineStrong} />

        {gap && <g>
          <line x1={toX(gap.startDate) + 16} x2={toX(gap.endDate) - 16} y1={videosY} y2={videosY} stroke={color.lineStrong} strokeDasharray="2 5" />
          <text x={(toX(gap.startDate) + toX(gap.endDate)) / 2} y={videosY + 4.5} textAnchor="middle" {...WORDS} {...halo} strokeWidth={14}>{gap.durationDays} days, {gap.type === 'longform_only' ? 'no full video' : 'nothing posted'}</text>
        </g>}
        {videos.map(g => mark(g, H + 12, 44, 'full videos', <>
          {g.uploads.length > 1
            ? <><circle cx={g.x} cy={videosY} r={11} fill={color.longform} /><text x={g.x} y={videosY + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">{g.uploads.length}</text></>
            : <circle cx={g.x} cy={videosY} r={7} fill={color.longform} />}
          {has(g) && <circle cx={g.x} cy={videosY} r={g.uploads.length > 1 ? 15 : 11} fill="none" stroke={color.longform} strokeWidth={2} />}
        </>))}
        {names.map(n => <text key={n.text} x={n.x} y={namesY} textAnchor={n.anchor} {...WORDS} fill={color.ink} fontWeight={500} pointerEvents="none">{n.text}</text>)}
        {shorts.map(g => { const h = Math.min(30, 4 + g.uploads.length * 4.5); return mark(g, shortsY - 34, 38, 'Shorts', <rect x={g.x - 3.5} y={shortsY - h} width={7} height={h} rx={2} fill={color.shorts} opacity={!picked || has(g) ? 1 : .45} />); })}
        {rows > 0 && <line x1={0} x2={W} y1={shortsY + 1} y2={shortsY + 1} stroke={color.lineStrong} />}
        {ticks(startDate, endDate, W).map(t => <text key={t.date} x={toX(t.date)} y={datesY} textAnchor={toX(t.date) < 18 ? 'start' : toX(t.date) > W - 18 ? 'end' : 'middle'} {...WORDS}>{t.label}</text>)}
        {point && !near && <g pointerEvents="none"><line x1={tipX} x2={tipX} y1={0} y2={H} stroke={color.ink} opacity={.35} /><circle cx={tipX} cy={toY(point.rollingAvg7d)} r={6} fill={line} stroke={PAGE} strokeWidth={2} /></g>}
      </g>
    </svg>
    {(near || point) && <div className="tip" style={{ left: Math.max(4, Math.min(width - 224, side + tipX - 110)), top: near ? undefined : 0, bottom: near ? full - top - (near.uploads[0].format === 'short' ? shortsY - 36 : H + 10) : undefined }}>
      {near ? <><b>{when(near.uploads[0].publishedAt)}</b>{near.uploads.slice(0, 4).map(u => <span key={u.id}>{nameOf(u, data.artist.name)}<i>{fmtNum(u.viewCount)}</i></span>)}{near.uploads.length > 4 && <span>and {near.uploads.length - 4} more</span>}</>
        : point && <><b>{when(point.date)}</b><span>{fmtNum(Math.round(point.rollingAvg7d))} views a day</span></>}
    </div>}
  </div>;
}
