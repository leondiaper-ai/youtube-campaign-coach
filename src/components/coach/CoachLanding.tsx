'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Badge, Card, Eyebrow, Kpi } from '@/components/ui';
import CoachUploadSchedule from './CoachUploadSchedule';
import type { buildUploadSchedule, TimelineUploadGroup } from '@/lib/coach/uploadSchedule';
import { ASSET_FORMATS, explicitVideoFormat, type AssetFormat } from '@/lib/coach/uploadFormats';
import type { WatcherActivity } from '@/lib/publishingActivity';
import { color } from '@/lib/design/tokens';
import { getLabelWorkspace } from '@/lib/labels';
import {
  actionAnchor, compact, exact, fullDate, PHASE_LABEL, releasePhase, shortDate, SLOT_LABEL, slotAnchor,
  type CoverageMetric, type LandingAction, type LandingModel, type SlotState, type TimelineItem, type UploadRef,
} from '@/lib/coach/landingModel';

const linkStyle = 'font-semibold text-electric underline decoration-electric/30 underline-offset-2 hover:decoration-electric';
const targetStyle = 'scroll-mt-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-electric target:ring-2 target:ring-electric target:ring-offset-2';
const headlineAssetFormats = new Set<AssetFormat>(['musicVideo', 'lyric', 'visualiser', 'performance', 'short', 'community']);
const videoHref = (id: string) => `https://www.youtube.com/watch?v=${id}`;

const stateColors: Record<SlotState, { fg: string; bg: string }> = {
  published: { fg: color.positive, bg: color.positiveSoft },
  overdue: { fg: color.negative, bg: color.negativeSoft },
  due: { fg: '#814D14', bg: color.warnSoft },
  future: { fg: '#2458A9', bg: '#EDF3FF' },
  unverified: { fg: '#814D14', bg: color.warnSoft },
  'not-applicable': { fg: color.inkSecondary, bg: color.raised },
  planned: { fg: '#2458A9', bg: '#EDF3FF' },
  done: { fg: color.positive, bg: color.positiveSoft },
};

function MediaCard({ upload, inline = false }: { upload: UploadRef; inline?: boolean }) {
  const short = upload.shape === 'short';
  return (
    <a href={videoHref(upload.id)} target="_blank" rel="noopener noreferrer"
      className={`group rounded-control text-ink no-underline hover:text-electric ${inline ? 'flex items-center gap-3 min-w-0' : 'block'}`}>
      <span className={`block relative shrink-0 overflow-hidden rounded bg-raised ${short ? 'aspect-[9/16]' : 'aspect-video'} ${inline ? short ? 'w-11' : 'w-24 sm:w-28' : 'w-full'}`}>
        <Image fill sizes={short ? '96px' : inline ? '112px' : '240px'} src={`https://i.ytimg.com/vi/${upload.id}/mqdefault.jpg`}
          alt="" loading="lazy" className="object-cover transition-opacity group-hover:opacity-90" />
      </span>
      {short && !inline ? <span className="block mt-1 text-[11px] tabular-nums font-semibold text-ink" title={`${upload.title} · ${fullDate(upload.publishedAt)}`}>
        <span className="sr-only">{upload.title}, </span>{upload.views == null ? '—' : `${compact(upload.views)} views`}
      </span> : <span className={`block min-w-0 ${inline ? '' : 'mt-1.5'}`}>
        <span className="block line-clamp-2 break-words text-micro font-bold leading-snug" title={upload.title}>{upload.title}</span>
        <span className="block text-[11px] leading-snug text-secondary mt-0.5" title={upload.views == null ? undefined : `${exact(upload.views)} lifetime views · ${fullDate(upload.publishedAt)}`}>
          {upload.format} · <span className="tabular-nums font-semibold text-ink">{upload.views == null ? 'views n/a' : `${compact(upload.views)} views`}</span>
        </span>
      </span>}
    </a>
  );
}

function MediaStrip({ uploads, limit = 4, heroId, showDate = false, ghosts = [] }: { uploads: UploadRef[]; limit?: number; heroId?: string; showDate?: boolean; ghosts?: string[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!uploads.length && !ghosts.length) return null;
  return (
    <div>
      <ul className="flex flex-wrap gap-x-2 gap-y-3 list-none m-0 p-0 items-start">
        {(expanded ? uploads : uploads.slice(0, limit)).map(upload => (
          <li key={upload.id} className={upload.shape === 'short' ? 'w-[76px] min-w-0' : upload.id === heroId ? 'w-[200px] sm:w-[230px] min-w-0 max-w-full' : 'w-[160px] sm:w-[180px] min-w-0 max-w-full'}>
            {upload.id === heroId && <span className="mb-1 inline-block rounded bg-ink px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">Main video</span>}
            <MediaCard upload={upload} />
            {showDate && <time className="mt-0.5 block text-[11px] text-secondary" dateTime={upload.publishedAt}>{shortDate(upload.publishedAt)}</time>}
          </li>
        ))}
        {ghosts.map(name => <li key={name} className="w-[160px] sm:w-[180px] min-w-0 max-w-full">
          <span className="grid aspect-video w-full place-items-center rounded border-2 border-dashed border-[#E3A595] bg-[#FFF6F3] px-2 text-center text-micro font-bold text-[#9B2C14]">+ {name}</span>
          <span className="block mt-1 text-[11px] font-semibold text-[#9B2C14]">Not found in tracked uploads</span>
        </li>)}
      </ul>
      {uploads.length > limit && <button type="button" aria-expanded={expanded}
        className={`mt-3 text-micro ${linkStyle}`} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show fewer uploads' : `Show ${uploads.length - limit} more upload${uploads.length - limit === 1 ? '' : 's'}`}
      </button>}
    </div>
  );
}

type PlanPatch = { status?: 'planned' | 'suggested'; targetDate?: string };
type PlanEdit = { patch: PlanPatch; saving: boolean; error?: boolean };
type PlanControls = { readOnly: boolean; edits: Record<string, PlanEdit>; save: (action: LandingAction, patch: PlanPatch) => Promise<void> };

function DoWhy({ action, why, className = '', tone = 'ink' }: { action: ReactNode; why?: ReactNode; className?: string; tone?: 'ink' | 'alert' }) {
  return (
    <div className={className}>
      <p className="m-0 text-meta font-semibold leading-snug text-ink">
        <span className={`mr-1 font-bold ${tone === 'alert' ? 'text-[#C2410C]' : 'text-electric'}`}>Do this:</span>{action}
      </p>
      {why && <p className="m-0 mt-0.5 text-micro leading-snug text-secondary">Why: {why}</p>}
    </div>
  );
}

function ActionDetails({ action, controls, metricId, priority, timeline = false, title, compact = false, decidedAbove = false }: {
  action: LandingAction; controls: PlanControls; metricId?: string; priority?: boolean; timeline?: boolean; title?: string; compact?: boolean; decidedAbove?: boolean;
}) {
  const override = controls.edits[action.id];
  const inPlan = override?.patch.status ? override.patch.status === 'planned' : action.inPlan;
  const date = override?.patch.targetDate ?? action.targetDate;
  const state = inPlan ? 'planned' : override?.patch.status === 'suggested' ? action.unplannedState : action.state;
  const [editing, setEditing] = useState(false);
  const Heading = timeline ? 'h5' : 'h4';

  return (
    <>
      {!compact && <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
        {!(decidedAbove && state === 'future') && <Badge {...stateColors[state]}>{state === action.unplannedState && action.timingLabel ? action.timingLabel : SLOT_LABEL[state]}</Badge>}
        {(!action.timingLabel || timeline) && <span className="text-micro font-medium text-secondary">{action.window}</span>}
      </div>
      <Heading className="font-extrabold text-[17px] text-ink leading-snug m-0">{title ?? action.label}</Heading>
      </>}
      {!timeline && !compact && (action.timingLabel ? (() => {
        const lead = action.related ? assetKind(action.related) : null;
        const generic = /^Plan a follow-up video$/i.test(action.label);
        const named = generic ? (lead ? `a ${FOLLOW_UPS[lead].map(kind => ASSET_NAME[kind]).join(' or ')}` : 'a second format')
          : `the ${action.label.replace(/^Follow up with (?:an?|the) /i, '')}`;
        const ahead = action.timingLabel === 'Coming up';
        return <DoWhy className="mt-2"
          action={ahead ? <>Line up {named} for {action.window}.</> : <>Post {named} now.</>}
          why={<>each new format is another way for fans to discover the song. Days 7–14 after release work best. <a href="https://artists.youtube/resources/multi-format-release-strategy/" target="_blank" rel="noopener noreferrer" className={linkStyle}>YouTube ↗</a></>} />;
      })() : <p className="mt-1.5 mb-0 text-meta text-secondary">{action.reason}</p>)}
      {!timeline && !compact && action.related && <div className="mt-3 rounded-control border border-line bg-page p-2"><MediaCard upload={action.related} inline /></div>}
      {action.videoId && <a href={videoHref(action.videoId)} target="_blank" rel="noopener noreferrer" className={`block mt-2 text-micro ${linkStyle}`}>Open team-linked video ↗</a>}
      {action.file && (
        <p className="my-2 break-words text-micro text-secondary">
          Team file available · {action.file.href ? <a href={action.file.href} target="_blank" rel="noopener noreferrer" className={linkStyle}>{action.file.name}</a> : action.file.name}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-3 text-micro">
        {!controls.readOnly && action.canPlan && !decidedAbove && (
          <button type="button" disabled={override?.saving} aria-pressed={inPlan}
            onClick={() => void controls.save(action, { status: inPlan ? 'suggested' : 'planned' })}
            className={`rounded-control border px-3 py-1.5 text-micro font-bold ${inPlan ? 'border-positive text-positive bg-surface' : 'border-ink bg-ink text-white'} disabled:opacity-60`}>
            {override?.saving ? 'Saving…' : inPlan ? '✓ In plan' : '+ Add to plan'}
          </button>
        )}
        {!timeline && action.canPlan && !controls.readOnly && (editing ? (
          <form className="flex flex-wrap items-center gap-2" onSubmit={async event => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get('date'));
            if (!value) return;
            setEditing(false);
            await controls.save(action, { targetDate: value });
          }}>
            <input autoFocus aria-label="Plan target date" name="date" type="date" required defaultValue={date}
              className="border border-line-strong bg-surface rounded px-2 py-1" />
            <button type="submit" disabled={override?.saving} className={linkStyle}>Save date</button>
            <button type="button" className="underline" onClick={() => setEditing(false)}>Cancel</button>
          </form>
        ) : inPlan && <button type="button" className={linkStyle} onClick={() => setEditing(true)}>Target {fullDate(date)}</button>)}
        {timeline && inPlan && <span className="text-secondary">Target {fullDate(date)}</span>}
        {timeline && priority && <a href={`#${actionAnchor(action.slotId)}`} className={linkStyle}>{decidedAbove ? 'Decide this above ↑' : 'Priority action ↑'}</a>}
        {!timeline && <a href={`#${slotAnchor(action.slotId)}`} className={linkStyle}>Timeline slot ↓</a>}
        {metricId && !compact && <a href={`#health-${metricId}`} className={linkStyle}>Release checks ↑</a>}
      </div>
      {override?.error && <p className="text-negative mt-2 mb-0 text-micro" role="alert">Couldn’t save the plan. Try again.</p>}
    </>
  );
}

function Coverage({ metric, priorities, override }: { metric: CoverageMetric; priorities: Set<string>;
  override?: { observed: number; target: number; note: string; unit?: string; links: { label: string; href: string }[] } }) {
  if (override) {
    const tone = override.observed >= override.target ? { text: 'On track', ...stateColors.published } : { text: 'Behind', ...stateColors.overdue };
    return (
      <div id={`health-${metric.id}`} tabIndex={-1} className={`rounded-control border bg-page p-3 sm:p-4 ${override.observed < override.target ? 'border-[#E3A595]' : 'border-line'} ${targetStyle}`}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-meta font-bold m-0 text-ink">{metric.label}</h3>
          <Badge fg={tone.fg} bg={tone.bg}>{tone.text}</Badge>
        </div>
        <p className="text-[28px] leading-tight font-black tabular-nums m-0 mt-1">
          {override.observed}<span className="font-semibold text-meta text-secondary ml-2">of {override.target} {override.unit ?? 'published'}</span>
        </p>
        <p className="text-micro text-secondary m-0 mt-1 font-semibold">{override.note}</p>
        {override.links.length > 0 && <ul className="flex flex-wrap gap-x-2 gap-y-1 list-none p-0 m-0 mt-2 text-micro">
          {override.links.map(link => <li key={link.href}><a className={linkStyle} href={link.href}>{link.label} ↘</a></li>)}
        </ul>}
      </div>
    );
  }
  const due = metric.due.target > 0;
  const missed = metric.review.filter(action => action.state === 'overdue').length;
  const toCheck = metric.unverified;
  const dueNow = metric.review.filter(action => action.state === 'due').length;
  const verdict = !due ? null : missed > 0 ? { text: 'Behind', ...stateColors.overdue }
    : dueNow + toCheck > 0 ? { text: 'Check', ...stateColors.due } : { text: 'On track', ...stateColors.published };
  return (
    <div id={`health-${metric.id}`} tabIndex={-1} className={`rounded-control border bg-page p-3 sm:p-4 ${missed > 0 ? 'border-[#E3A595]' : 'border-line'} ${targetStyle}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-meta font-bold m-0 text-ink">{metric.label}</h3>
        {verdict && <Badge fg={verdict.fg} bg={verdict.bg}>{verdict.text}</Badge>}
      </div>
      {due ? (
        <>
          <p className="text-[28px] leading-tight font-black tabular-nums m-0 mt-1">
            {metric.due.observed}
            <span className="font-semibold text-meta text-secondary ml-2">
              of {metric.due.target} {metric.id === 'release-shorts' ? 'singles have Shorts' : 'published'}
            </span>
          </p>
          <p className="text-micro text-secondary m-0 mt-1 font-semibold">
            {missed > 0 && <span className="mr-2 text-negative">{missed} missed</span>}
            {dueNow > 0 && <span className="mr-2 text-[#814D14]">{dueNow} due now</span>}
            {toCheck > 0 && <span className="mr-2 text-[#814D14]">{toCheck} to verify</span>}
            {metric.pending > 0 && <span className="mr-2">{metric.pending} awaiting publication</span>}
          </p>
        </>
      ) : <p className="text-meta text-secondary m-0 mt-1">Not due yet</p>}
      {metric.review.length > 0 && <ul className="flex flex-wrap gap-x-2 gap-y-1 list-none p-0 m-0 mt-2 text-micro">
        {metric.review.map(action => <li key={action.slotId}>
          <a className={linkStyle} href={`#${priorities.has(action.slotId) ? actionAnchor(action.slotId) : slotAnchor(action.slotId)}`}
            aria-label={`Review ${action.context} · ${metric.label}`}>{action.context} ↘</a>
        </li>)}
      </ul>}
    </div>
  );
}

const entryGroup = (entry: { format: AssetFormat; label?: string }) => entry.label ? 0
  : ['musicVideo', 'lyric', 'visualiser', 'performance'].includes(entry.format) ? 1 : 2;
type AssetKind = 'music' | 'lyric' | 'visualiser' | 'live';
const ASSET_NAME: Record<AssetKind, string> = { music: 'music video', lyric: 'lyric video', visualiser: 'visualiser', live: 'live performance' };
function assetKind(upload: UploadRef): AssetKind | null {
  if (upload.shape !== 'long') return null;
  const text = `${upload.format} ${upload.title}`.toLowerCase();
  if (text.includes('lyric')) return 'lyric';
  if (text.includes('visuali')) return 'visualiser';
  if (/\blive\b|performance|session|acoustic/.test(text)) return 'live';
  if (text.includes('music video') || text.includes('official video')) return 'music';
  return null;
}
const FOLLOW_UPS: Record<AssetKind | 'none', AssetKind[]> = {
  music: ['lyric', 'visualiser'], lyric: ['visualiser', 'live'], visualiser: ['lyric', 'live'], live: ['lyric', 'visualiser'], none: ['lyric', 'visualiser'],
};


type ChecklistEntry = { format: AssetFormat; count: number; got: number; tone: string; label?: string };
const FOLLOW_UP_FORMATS: AssetFormat[] = ['musicVideo', 'lyric', 'visualiser', 'performance'];

/** One source of truth for a release's expected vs delivered assets. The
 *  expected-assets row, the Missing placeholders and Release checks all read it. */
function assetChecklist(item: TimelineItem, expected: TimelineUploadGroup['totals'] | undefined, launchFormat?: AssetFormat, trackingComplete = true) {
  const allUploads = item.phases.flatMap(phase => phase.uploads);
  const releaseUploads = item.phases.filter(phase => phase.phase === 'release').flatMap(phase => phase.uploads);
  const delivered = new Map<string, number>();
  for (const upload of allUploads) {
    const key = upload.shape === 'short' ? 'short' : explicitVideoFormat(upload.format) ?? explicitVideoFormat(upload.title);
    if (key && (item.kind !== 'single' || !FOLLOW_UP_FORMATS.includes(key))) delivered.set(key, (delivered.get(key) ?? 0) + 1);
  }
  // The release video fills the launch slot whatever its format; follow-ups are counted apart from it.
  const mainVideo = item.kind === 'single' ? releaseUploads.find(upload => upload.id === item.releaseVideoId)
    // A team-linked album video can sit in a later stage; it is still the album's main video.
    : (item.releaseVideoId ? allUploads.find(upload => upload.id === item.releaseVideoId) : undefined)
      ?? releaseUploads.find(upload => upload.shape === 'long');
  // A verified main video is the release slot even when the saved plan never named one.
  const plannedLaunch = !!launchFormat && (expected ?? []).some(entry => entry.format === launchFormat);
  const releaseSlot = plannedLaunch || (!!mainVideo && (item.kind === 'single' || item.kind === 'album'));
  const followUpUploads = item.kind === 'single'
    ? item.phases.filter(phase => phase.phase !== 'warm-up').flatMap(phase => phase.uploads).filter(upload => upload.id !== mainVideo?.id) : [];
  for (const upload of followUpUploads) {
    if (upload.shape !== 'long') continue;
    const format = explicitVideoFormat(upload.format) ?? explicitVideoFormat(upload.title);
    if (format && FOLLOW_UP_FORMATS.includes(format)) delivered.set(format, (delivered.get(format) ?? 0) + 1);
  }
  if (item.kind !== 'single' && releaseSlot && mainVideo) {
    const format = explicitVideoFormat(mainVideo.format) ?? explicitVideoFormat(mainVideo.title);
    if (format) delivered.set(format, Math.max(0, (delivered.get(format) ?? 0) - 1));
  }
  const releaseEntry: ChecklistEntry[] = releaseSlot ? [mainVideo
    ? { format: 'musicVideo', count: 1, got: 1, tone: 'done', label: `Release video · ${mainVideo.format}` }
    : item.kind === 'album' && item.unnamedFocus
      ? { format: 'musicVideo', count: 1, got: 0, tone: 'neutral', label: 'No focus-track video specified' }
      : { format: 'musicVideo', count: 1, got: 0, tone: 'missing', label: trackingComplete ? 'Release video' : 'Release video · not found in tracked uploads' }] : [];
  const checklist: ChecklistEntry[] = [...releaseEntry, ...(expected ?? [])
    .filter(({ format }) => format !== 'unconfirmed')
    .map(entry => plannedLaunch && entry.format === launchFormat ? { ...entry, count: entry.count - 1 } : entry)
    .filter(entry => entry.count > 0)
    .map(({ format, count }) => {
      const tracked = format !== 'community';
      const got = Math.min(delivered.get(format) ?? 0, count);
      const tone = !tracked ? 'neutral' : got >= count ? 'done' : got > 0 ? 'part' : 'missing';
      return { format, count, got, tone };
    })];
  const followUps = checklist.filter(entry => !entry.label && FOLLOW_UP_FORMATS.includes(entry.format));
  return {
    checklist,
    followUps: { expected: followUps.reduce((sum, entry) => sum + entry.count, 0), got: followUps.reduce((sum, entry) => sum + entry.got, 0),
      missing: followUps.filter(entry => entry.got < entry.count).map(entry => ASSET_FORMATS[entry.format].single) },
  };
}

function TimelineEntry({ item, priorities, metricIds, controls, uploads, today, warmUp, expected, expectedGroup, biggest, isNext, pilot = false, launchFormat, trackingComplete = true, decidedAbove }: {
  isNext?: boolean;
  decidedAbove?: Set<string>;
  trackingComplete?: boolean;
  pilot?: boolean;
  launchFormat?: AssetFormat;
  biggest?: UploadRef;
  expected?: TimelineUploadGroup['totals'];
  expectedGroup?: TimelineUploadGroup;
  item: TimelineItem; priorities: Set<string>; metricIds: Map<string, string>; controls: PlanControls;
  uploads?: TimelineUploadGroup; today: string;
  warmUp?: { name: string; date: string; id: string; quietDays: number | null } | null;
}) {
  const isNow = item.kind === 'now';
  const warmNow = isNow && warmUp ? warmUp : null;
  const hasCompactSlots = item.phases.length > 0 && item.kind === 'single';
  const allUploads = item.phases.flatMap(phase => phase.uploads);
  const releaseUploads = item.phases.filter(phase => phase.phase === 'release').flatMap(phase => phase.uploads);
  const lead = item.kind === 'single' ? releaseUploads.find(upload => upload.id === item.releaseVideoId)
    : releaseUploads.find(upload => upload.shape === 'long');
  const leadKind = lead ? assetKind(lead) : null;
  const haveKinds = new Set(allUploads.map(assetKind).filter(Boolean));
  const missedPhase = hasCompactSlots ? item.phases.find(phase => phase.phase === 'follow-up' && ['overdue', 'due', 'unverified'].includes(phase.action?.state ?? '')) : undefined;
  const missingKinds = FOLLOW_UPS[leadKind ?? 'none'].filter(kind => !haveKinds.has(kind));
  const { checklist } = assetChecklist(item, expected, launchFormat, trackingComplete);
  const isRelease = item.kind === 'single' || item.kind === 'album';
  // Missing placeholders follow the expected-assets row, so the two always agree.
  const dueAssets = expectedGroup?.weeks.flatMap(week => week.flatMap(day => day.date < today ? day.items : [])) ?? [];
  const planGaps = checklist.filter(entry => !entry.label && FOLLOW_UP_FORMATS.includes(entry.format)
    && dueAssets.filter(asset => asset.assetFormat === entry.format).length > entry.got + Number(entry.format === launchFormat))
    .map(entry => ASSET_FORMATS[entry.format].single);
  const ghostNames = expected ? planGaps
    : missedPhase ? missingKinds.map(kind => ASSET_NAME[kind][0].toUpperCase() + ASSET_NAME[kind].slice(1)) : [];
  const anchor = item.releaseAnchor ?? (isRelease ? item.date : undefined);
  const outNow = item.state === 'past' && (item.kind === 'single' || item.kind === 'album');
  const label = outNow ? `${item.kind === 'album' ? 'Album' : 'Key single'} · Out now`
    : isRelease && item.state === 'upcoming' ? `${isNext ? 'Next' : 'Upcoming'} ${item.kind === 'album' ? 'album' : 'key single'}`
    : item.state === 'upcoming' ? 'Upcoming' : item.state === 'today' ? 'Today' : item.state === 'current' ? 'In progress' : item.kind === 'uploads' ? 'Published uploads'
    : item.phases.some(phase => phase.uploads.length) ? 'Published evidence' : 'Past date';
  return (
    <li className="relative mb-3 min-w-0">
      <span aria-hidden className={`absolute -left-[21px] top-5 rounded-full border-2 w-3 h-3 ${isNow ? 'bg-signal border-signal' : item.state === 'upcoming' ? 'bg-surface border-line-strong' : 'bg-positive border-positive'}`} />
      <article id={item.id} tabIndex={-1} className={`rounded-card border p-3 sm:p-4 bg-surface ${isNow ? 'border-[#DA674A] bg-[#FFF7F2]' : isNext ? 'border-2 border-electric shadow-card' : isRelease ? 'border-line-strong shadow-card' : 'border-line shadow-card'} ${targetStyle}`}>
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <time dateTime={item.date} className="text-micro font-bold text-secondary">{fullDate(item.date)}{item.end && item.end !== item.date ? ` – ${fullDate(item.end)}` : ''}</time>
          <h3 className={`${isRelease ? 'text-[22px] sm:text-[26px]' : 'text-[19px] sm:text-[21px]'} leading-snug font-black text-ink m-0`}>{item.title}</h3>
          {warmNow ? <Badge fg="#FFFFFF" bg="#C2410C">Warm up the channel now</Badge>
            : isNow ? item.phases[0] && <Badge fg="#8F331C" bg={color.signalSoft}>{item.phases[0].label ?? PHASE_LABEL[item.phases[0].phase]}</Badge>
            : isNext ? <Badge fg="#FFFFFF" bg={color.electric}>{label}</Badge>
            : <Badge {...stateColors[item.state === 'past' ? 'not-applicable' : item.state === 'today' ? 'due' : 'future']}>{label}</Badge>}
          {biggest && <Badge fg="#5B3A00" bg="#FCE7A8">★ Biggest release so far</Badge>}
        </header>
        {warmNow ? <DoWhy tone="alert" className="mt-2.5"
          action={<>2 Shorts a week, starting now, until <a href={`#${warmNow.id}`} className={linkStyle}>{warmNow.name}</a> ({fullDate(warmNow.date)}).</>}
          why={<>{warmNow.quietDays !== null ? `${exact(warmNow.quietDays)} days without an upload. ` : ''}Fans need to be back before the single lands.</>} />
          : item.note && <p className="text-meta font-medium text-secondary m-0 mt-1">{item.note}</p>}
        {biggest && <DoWhy className="mt-2" action={<>Pin it, end-screen it, cut more Shorts from it.</>}
          why={<>top video of the campaign, {compact(biggest.views ?? 0)} views.</>} />}
        {checklist.length > 0 && <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-micro font-semibold">
          {!pilot && <span className="mr-1 text-secondary">Expected assets</span>}
          {(pilot ? [...checklist].sort((a, b) => entryGroup(a) - entryGroup(b)) : checklist).map(({ format, count, got, tone }, index, list) => {
            const group = entryGroup(list[index]);
            const heading = pilot && (index === 0 || entryGroup(list[index - 1]) !== group)
              ? <span key={`h-${group}`} className={`text-micro font-bold text-secondary ${index ? 'ml-2' : ''}`}>{['Release', 'Supporting formats', 'Shorts & posts'][group]}</span> : null;
            const name = ASSET_FORMATS[format][count === 1 ? 'single' : 'plural'];
            const custom = list[index].label;
            const style = tone === 'done' ? 'bg-[#E6F2EA] text-[#1F6B3A]' : tone === 'part' ? 'bg-[#FBF0DF] text-[#814D14]'
              : tone === 'missing' ? 'bg-[#FBE7E2] text-[#9B2C14] ring-1 ring-[#E3A595]' : 'bg-raised text-secondary';
            const mark = tone === 'done' ? '✓' : tone === 'missing' ? '✕' : tone === 'part' ? '◐' : '';
            return <span key={`${format}:${custom ?? ''}`} className="contents">{heading}<span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${style}`}>
              {mark && <span aria-hidden>{mark}</span>}
              {custom ?? (tone === 'neutral' ? `${count} ${name}` : `${name} ${got}/${count}`)}
              <span className="sr-only">{tone === 'done' ? ' delivered' : tone === 'missing' ? ' missing' : tone === 'part' ? ' partly delivered' : custom ? '' : ' not tracked'}</span>
            </span></span>;
          })}
        </div>}
        {!isNow && !!item.phases.length && (
          <div className="mt-3 flex flex-wrap gap-2">
            {item.phases.map((phase, index) => {
              const expectedShorts = anchor ? dueAssets.filter(asset =>
                asset.assetFormat === 'short' && releasePhase(asset.dateISO, item.date) === phase.phase).length : 0;
              const actualShorts = phase.uploads.filter(upload => upload.shape === 'short').length;
              const ghosts = phase.phase === 'follow-up' ? ghostNames : [];
              const dateLabel = anchor ? phase.phase === 'warm-up' ? `Before ${shortDate(anchor)}`
                : phase.phase === 'release' ? shortDate(anchor) : `After ${shortDate(anchor)}` : undefined;
              return (
              <section key={phase.phase + index} aria-label={phase.label ?? PHASE_LABEL[phase.phase]} className={`min-w-0 rounded-control bg-page/70 border border-line px-2.5 py-2 ${hasCompactSlots ? 'flex-[1_1_0%] min-w-[220px]' : 'w-full'}`}>
                <h4 className="m-0 font-bold text-meta text-ink">{phase.label ?? PHASE_LABEL[phase.phase]}</h4>

                {dateLabel && <p className="mb-2 mt-0 text-micro text-secondary">{dateLabel}</p>}
                {expectedShorts > 0 && <p className="mb-2 mt-0 text-micro text-secondary">
                  {actualShorts} of {expectedShorts} planned Shorts found in this stage
                </p>}
                {anchor && !phase.uploads.length && !phase.channelUploads?.length && !ghosts.length && !phase.action &&
                  <p className="m-0 text-micro text-secondary">{item.state === 'upcoming' ? 'Upcoming' : 'No uploads found'}</p>}
                {phase.note && <p className="text-micro text-secondary m-0"><Badge {...stateColors[phase.note.state]}>{SLOT_LABEL[phase.note.state]}</Badge> {phase.note.label}</p>}
                <MediaStrip uploads={phase.uploads} limit={phase.action ? 2 : 3}
                  ghosts={ghosts} showDate={!!anchor}
                  heroId={phase.phase === 'release' && isRelease ? lead?.id : undefined} />
                {!!phase.channelUploads?.length && <div className="mt-2">
                  <p className="mb-1 mt-0 text-micro font-semibold text-secondary">Channel uploads · by date</p>
                  <MediaStrip uploads={phase.channelUploads} limit={3} showDate />
                </div>}
                {phase === missedPhase && phase.action && <div id={slotAnchor(phase.action.slotId)} tabIndex={-1} className={`mt-2 ${targetStyle}`}>
                  <p className="m-0 text-micro text-secondary">Why: {leadKind ? `it only has a ${ASSET_NAME[leadKind]}. Each new format is another way for fans to discover the song.` : 'one video so far. Each new format is another way for fans to discover the song.'}</p>
                  <ActionDetails action={phase.action} controls={controls} timeline compact priority={priorities.has(phase.action.slotId)} decidedAbove={decidedAbove?.has(phase.action.slotId)} />
                </div>}
                {phase.action && phase !== missedPhase && (
                  <div id={slotAnchor(phase.action.slotId)} tabIndex={-1}
                    className={`flex gap-2.5 rounded-control border-2 border-dashed p-3 ${phase.uploads.length ? 'mt-3' : ''} ${['due','unverified','overdue'].includes(phase.action.state) ? 'bg-[#FFFAF2] border-[#D8AA71]' : 'bg-white border-line-strong'} ${targetStyle}`}>
                    <span aria-hidden className="w-7 h-6 shrink-0 rounded border border-current grid place-items-center text-[#8C6645] text-micro">+</span>
                    <div className="min-w-0 flex-1">
                      <ActionDetails action={phase.action} controls={controls} timeline priority={priorities.has(phase.action.slotId)} metricId={metricIds.get(phase.action.slotId)} decidedAbove={decidedAbove?.has(phase.action.slotId)} />
                    </div>
                  </div>
                )}
              </section>
              );
            })}
          </div>
        )}
        {uploads && <CoachUploadSchedule group={uploads} today={today} defaultOpen={pilot && isNext} anchorDate={isRelease ? item.date : undefined} />}
      </article>
    </li>
  );
}


type FollowUpReference = NonNullable<ReturnType<typeof buildUploadSchedule>['followUpReference']>;

/** The format evidence sits next to the decision it supports. */
function FormatEvidence({ reference, artist, forRelease = false }: { reference: FollowUpReference; artist: string; forRelease?: boolean }) {
  return (
    <details className="mt-3 rounded-control border border-line bg-page px-3 py-2 text-meta">
      <summary className="cursor-pointer font-semibold text-ink">
        {forRelease ? <>No music video? Lead with {/^[aeiou]/i.test(reference.format) ? 'an' : 'a'} {reference.format.toLowerCase()}</> : <>Why {reference.format.toLowerCase()}</>}
      </summary>
      <p className="m-0 mt-2 text-secondary">It’s this channel’s strongest second format: <strong className="tabular-nums text-ink">{compact(reference.median)}</strong> median lifetime views across {reference.count} {artist} uploads.{forRelease ? ' If there is a music video, use this as the follow-up.' : ''}</p>
      <p className="m-0 mt-1.5">
        <a className={linkStyle} href={videoHref(reference.example.id)} target="_blank" rel="noopener noreferrer">{reference.example.title} ↗</a>
        <span className="text-micro text-secondary"> · {compact(reference.example.views)} lifetime views</span>
      </p>
    </details>
  );
}

function actionTitle(action: LandingAction) {
  if (action.slotId.endsWith('-follow-up')) {
    const lead = action.related ? assetKind(action.related) : null;
    const format = /^Plan a follow-up video$/i.test(action.label)
      ? (lead ? `a ${ASSET_NAME[FOLLOW_UPS[lead][0]]}` : 'a second format')
      : action.label.replace(/^Follow up with /i, '');
    return `Follow up ‘${action.context}’ with ${format}`;
  }
  return `${action.label} for ‘${action.context}’`;
}

/** One dominant action, one primary button, one timing line. */
function PrimaryAction({ action, controls, metricId, evidence, releaseDate }: {
  action: LandingAction; controls: PlanControls; metricId?: string; evidence?: ReactNode; releaseDate?: string;
}) {
  return (
    <div id={actionAnchor(action.slotId)} tabIndex={-1} className={`h-full rounded-card border-2 border-ink bg-surface p-4 shadow-card sm:p-5 ${targetStyle}`}>
      <Eyebrow className="mb-2 text-electric">{action.state === 'future' ? 'Do this next' : 'Do this now'} · {action.context}{releaseDate ? ` · out ${shortDate(releaseDate)}` : ''}</Eyebrow>
      <h3 className="m-0 text-[24px] sm:text-[28px] font-black leading-tight text-ink">{actionTitle(action)}</h3>
      <p className="m-0 mt-2 text-meta text-secondary">{action.timingLine ?? action.reason}</p>
      {action.related && <div className="mt-3 rounded-control border border-line bg-page p-2"><MediaCard upload={action.related} inline /></div>}
      <ActionDetails action={action} controls={controls} metricId={metricId} compact />
      {evidence}
    </div>
  );
}

function WarmUpAction({ release, quietDays, snapshotDate }: {
  release: { name: string; date: string; id: string }; quietDays: number | null; snapshotDate?: string | null;
}) {
  return (
    <div className="h-full rounded-card border-2 border-ink bg-surface p-4 shadow-card sm:p-5">
      <Eyebrow className="mb-2 text-[#C2410C]">Do this now · Wake the channel</Eyebrow>
      <h3 className="m-0 text-[24px] sm:text-[28px] font-black leading-tight text-ink">Post 2 Shorts a week until ‘{release.name}’</h3>
      <p className="m-0 mt-2 text-meta text-secondary">
        {quietDays !== null && <>{exact(quietDays)} days since the last upload{snapshotDate ? ` (Watcher, ${shortDate(snapshotDate)})` : ''}. </>}
        The single is out {fullDate(release.date)}, so fans need to be back before then.
      </p>
      <a href={`#${release.id}`} className="mt-4 inline-flex rounded-control bg-ink px-4 py-2 text-meta font-bold text-white no-underline hover:bg-electric">See the warm-up Shorts in the plan ↓</a>
    </div>
  );
}

/** Smaller card for the next release and its next decision. */
function ComingUp({ action, moment, controls, metricId, evidence }: {
  action?: LandingAction; moment?: LandingModel['nextMoment']; controls: PlanControls; metricId?: string; evidence?: ReactNode;
}) {
  const date = moment?.date;
  return (
    <div id={action ? actionAnchor(action.slotId) : undefined} tabIndex={-1} className={`rounded-card border border-line bg-surface p-4 ${targetStyle}`}>
      <Eyebrow className="mb-1.5">{moment?.kind === 'album' ? 'Next album' : 'Next key single'}{date ? ` · ${shortDate(date)}` : ''}</Eyebrow>
      <a href={moment ? `#${moment.id}` : undefined} className="text-[20px] font-black text-ink no-underline hover:text-electric">{action?.context ?? moment?.name}</a>
      {action && <p className="m-0 mt-1 text-meta text-secondary">Next decision: <strong className="text-ink">{action.label}</strong></p>}
      {action && <ActionDetails action={action} controls={controls} metricId={metricId} compact />}
      {evidence}
    </div>
  );
}

/** Detail stays one click away; links into it open it. */
function FoldAway({ id, show, hide, className = '', children }: { id: string; show: string; hide: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const box = ref.current;
      if (!id || !box) return;
      const target = document.getElementById(id);
      if (!target || !box.contains(target)) return;
      box.open = true;
      window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (link) window.setTimeout(reveal, 0);
    };
    reveal();
    window.addEventListener('hashchange', reveal);
    document.addEventListener('click', onClick);
    return () => { window.removeEventListener('hashchange', reveal); document.removeEventListener('click', onClick); };
  }, []);
  return (
    <details ref={ref} id={id} className={`group ${className}`}>
      <summary className="mb-3 inline-flex cursor-pointer list-none items-center gap-2 rounded-control border border-line bg-surface px-3.5 py-2 text-meta font-bold text-ink hover:border-electric">
        <span className="group-open:hidden">{show}</span>
        <span className="hidden group-open:inline">{hide}</span>
      </summary>
      {children}
    </details>
  );
}

export default function CoachLanding({ model, slug, timelineEditor, timelineUploads, expectedAssets, channelActivity, channel, scheduleScope, scheduleTotals, followUpReference, readOnly = false, market, pilot = false }: {
  pilot?: boolean;
  model: LandingModel; slug: string; timelineEditor?: ReactNode; timelineUploads?: Record<string, TimelineUploadGroup>;
  channelActivity?: WatcherActivity;
  expectedAssets?: Record<string, TimelineUploadGroup>;
  channel?: { handle?: string | null; id?: string | null };
  scheduleScope?: ReturnType<typeof buildUploadSchedule>['scope'];
  scheduleTotals?: ReturnType<typeof buildUploadSchedule>['totals'];
  followUpReference?: ReturnType<typeof buildUploadSchedule>['followUpReference'];
  readOnly?: boolean; market?: string;
}) {
  const router = useRouter();
  const label = getLabelWorkspace(market);
  const regionalQuery = market && market !== 'uk' ? `?market=${encodeURIComponent(market)}` : '';
  const watcherHref = label ? `/labels/${label.slug}` : readOnly ? '/youtube-uk' : `/growth${regionalQuery}`;
  const campaignsHref = readOnly ? '/youtube-uk/coach' : `/coach${regionalQuery}`;
  const activityAge = channelActivity?.snapshotDate
    ? (Date.parse(model.today) - Date.parse(channelActivity.snapshotDate)) / 86_400_000
    : null;
  const warmUpRelease = channelActivity?.status === 'INACTIVE' && activityAge !== null
    && activityAge >= 0 && activityAge <= 3 && !model.completed ? model.nextMoment : null;
  const headlineAssets = scheduleTotals?.filter(asset => headlineAssetFormats.has(asset.format)) ?? [];
  const supportingAssets = scheduleTotals?.filter(asset => !headlineAssetFormats.has(asset.format)) ?? [];
  const hasDueCoverage = model.metrics.some(metric => metric.due.target > 0);
  const hasPerformance = model.figures.some(figure => figure.label === 'Campaign views' && figure.value !== '—');
  const priorities = new Set(model.actions.map(action => action.slotId));
  const releaseTops = model.timeline.filter(item => (item.kind === 'single' || item.kind === 'album') && item.state === 'past')
    .map(item => ({ id: item.id, top: item.phases.flatMap(phase => phase.uploads).filter(upload => upload.shape === 'long')
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0] }))
    .filter(entry => entry.top?.views);
  const biggest = releaseTops.length >= 2 ? releaseTops.reduce((best, entry) => (entry.top!.views! > best.top!.views! ? entry : best)) : null;
  // Follow-up checks use the same per-release checklist as the timeline.
  const followRows = model.timeline.filter(item => item.kind === 'single' && item.state === 'past').map(item => {
    const group = expectedAssets?.[item.id];
    const { followUps } = assetChecklist(item, group?.totals, group?.launchFormat, model.trackingComplete);
    const due = (group?.weeks.flat() ?? []).flatMap(day => day.items.map(entry => ({ ...entry, date: day.date })))
      .filter(entry => entry.purpose === 'follow-up' && entry.date <= model.today).length;
    const target = Math.min(followUps.expected, due || followUps.expected);
    return { item, target, got: Math.min(followUps.got, target), missing: followUps.missing, later: followUps.expected - target };
  }).filter(row => row.target > 0);
  const followTarget = followRows.reduce((sum, row) => sum + row.target, 0);
  const followGot = followRows.reduce((sum, row) => sum + row.got, 0);
  const followLater = followRows.reduce((sum, row) => sum + row.later, 0);
  // Observed coverage is any long-form follow-up for a past single, planned format or not.
  const followSeen = model.timeline.filter(item => item.kind === 'single' && item.state === 'past')
    .flatMap(item => item.phases.filter(phase => phase.phase === 'follow-up').flatMap(phase => phase.uploads))
    .filter(upload => upload.shape === 'long').length;
  const notFound = model.trackingComplete ? 'not posted yet' : 'not found in tracked uploads';
  const followLinks = followRows.filter(row => row.got < row.target).map(row => ({ label: row.item.title, href: `#${row.item.id}` }));
  const followOverride = followTarget ? {
    observed: followGot, target: followTarget, links: followLinks, unit: 'planned formats published',
    note: [followTarget > followGot ? `${followTarget - followGot} ${notFound}` : '', followLater ? `${followLater} more coming up` : '',
      `${followSeen} follow-up ${followSeen === 1 ? 'upload' : 'uploads'} observed`].filter(Boolean).join(' · '),
  } : undefined;
  const planGaps: { tone: 'bad' | 'warn'; text: string; links: { label: string; href: string }[] }[] = [];
  if (followOverride && followGot < followTarget) {
    const n = followTarget - followGot;
    planGaps.push({ tone: model.trackingComplete ? 'bad' : 'warn', text: `${n} planned follow-up ${n === 1 ? 'format' : 'formats'} ${notFound}`, links: followLinks });
  }
  for (const metric of model.metrics) {
    if (metric.due.target <= 0) continue;
    if (metric.id === 'follow-up-videos' && followOverride) continue;
    const overdue = metric.review.filter(action => action.state === 'overdue');
    const check = metric.review.filter(action => action.state === 'due' || action.state === 'unverified');
    const linkFor = (action: typeof metric.review[number]) => ({ label: action.context,
      href: `#${priorities.has(action.slotId) ? actionAnchor(action.slotId) : slotAnchor(action.slotId)}` });
    if (overdue.length) planGaps.push({ tone: 'bad', text: `${overdue.length} ${overdue.length === 1 ? metric.label.toLowerCase().replace(/s$/, '') : metric.label.toLowerCase()} missed`, links: overdue.map(linkFor) });
    if (check.length) planGaps.push({ tone: 'warn', text: `${check.length} ${check.length === 1 ? metric.label.toLowerCase().replace(/s$/, '') : metric.label.toLowerCase()} to confirm`, links: check.map(linkFor) });
  }
  const shortsFigure = model.figures.find(figure => figure.label.startsWith('Channel Shorts'));
  const shortsPace = Number(shortsFigure?.period.match(/([\d.]+)\/week observed/)?.[1] ?? NaN);
  const shortsAim = scheduleScope?.shortsPerWeek;
  if (shortsAim && Number.isFinite(shortsPace) && shortsPace < shortsAim) {
    planGaps.push({ tone: 'warn', text: `Shorts at ${shortsPace}/week, plan is ${shortsAim}/week`, links: [] });
  }
  const planVerdict = !hasDueCoverage ? null : planGaps.some(gap => gap.tone === 'bad') ? { text: 'Behind plan', ...stateColors.overdue }
    : planGaps.length ? { text: 'Nearly on track', ...stateColors.due } : { text: 'On track with the plan', ...stateColors.published };
  const metricIds = new Map(model.metrics.flatMap(metric => metric.review.map(action => [action.slotId, metric.id] as const)));
  const activeSaves = useRef(new Set<string>());
  const [edits, setEdits] = useState<Record<string, PlanEdit>>({});
  useEffect(() => {
    setEdits(previous => Object.fromEntries(Object.entries(previous).filter(([, edit]) => edit.saving || edit.error)));
  }, [model]);

  async function save(action: LandingAction, patch: PlanPatch) {
    if (readOnly || activeSaves.current.has(action.id)) return;
    activeSaves.current.add(action.id);
    setEdits(previous => ({ ...previous, [action.id]: { patch, saving: true } }));
    try {
      const result = await fetch('/api/coach/decisions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, actionId: action.id, ...patch, ...(patch.status === 'planned' ? { targetDate: action.targetDate } : {}) }),
      });
      if (!result.ok) throw new Error('Decision not saved');
      setEdits(previous => ({ ...previous, [action.id]: { patch, saving: false } }));
      router.refresh();
    } catch {
      setEdits(previous => ({ ...previous, [action.id]: { patch: {}, saving: false, error: true } }));
    } finally { activeSaves.current.delete(action.id); }
  }
  const lead = warmUpRelease ? undefined : model.actions[0];
  const nextAction = model.actions.find(action => action !== lead && action.context === model.nextMoment?.name)
    ?? model.actions.find(action => action !== lead && action.contextLabel === 'Next single');
  const rest = model.actions.filter(action => action !== lead && action !== nextAction);
  const decidedAbove = pilot ? new Set([lead, nextAction].flatMap(action => action ? [action.slotId] : [])) : undefined;
  const controls = { readOnly, edits, save };
  const renderEntry = (item: TimelineItem) => <TimelineEntry key={item.id} item={item} uploads={timelineUploads?.[item.id]} today={model.today} priorities={priorities} metricIds={metricIds} controls={controls}
    biggest={biggest?.id === item.id ? biggest.top : undefined}
    isNext={item.id === model.nextMoment?.id}
    decidedAbove={decidedAbove} pilot={pilot} expectedGroup={item.state === 'past' ? expectedAssets?.[item.id] : undefined} launchFormat={expectedAssets?.[item.id]?.launchFormat}
    trackingComplete={model.trackingComplete}
    expected={item.state === 'past' && (item.kind === 'single' || item.kind === 'album') ? expectedAssets?.[item.id]?.totals : undefined}
    warmUp={warmUpRelease ? { name: warmUpRelease.name, date: warmUpRelease.date, id: warmUpRelease.id, quietDays: channelActivity?.lastUploadDaysAgo ?? null } : null} />;

  const checks = (
              <div className="grid gap-2.5 sm:grid-cols-3">
                {model.metrics.map(metric => <Coverage key={metric.id} metric={metric} priorities={priorities}
                  override={metric.id === 'follow-up-videos' ? followOverride : undefined} />)}
              </div>
  );
  const targets = (
        <div className={`overflow-hidden rounded-card bg-[#171717] text-white ${pilot ? 'mt-3' : ''}`}>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3 sm:px-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="campaign-direction" className="m-0 text-[21px] font-black">{pilot ? 'What to make' : 'Full campaign asset targets'}</h2>
              {scheduleScope?.start && scheduleScope.end && scheduleScope.end > scheduleScope.start && (() => {
                const weeks = Math.max(1, Math.ceil((Date.parse(scheduleScope.end!) - Date.parse(scheduleScope.start!) + 86_400_000) / (7 * 86_400_000)));
                return <span className="text-meta text-white/70">
                  <span className="font-bold text-white">{fullDate(scheduleScope.start!)} → {fullDate(scheduleScope.end!)}</span> · {weeks} weeks
                </span>;
              })()}
            </div>
            {!pilot && <a href="#upload-schedule" className="mt-1 text-micro font-semibold text-white/80 underline underline-offset-2 hover:text-white">View timeline ↘</a>}
          </div>
          {scheduleTotals && <div className="px-4 pb-3 sm:px-5">
            {!pilot && scheduleScope && <div className="mt-2 flex flex-wrap items-center gap-2 text-micro font-semibold">
              <span className="text-white/60">Covers</span>
              {scheduleScope.singleCount > 0 && (
                <span className="rounded bg-white/10 px-2 py-1">
                  {scheduleScope.singleCount} key {scheduleScope.singleCount === 1 ? 'single' : 'singles'}
                </span>
              )}
              {scheduleScope.albumDate && (
                <span className="rounded bg-white/10 px-2 py-1">Album launch · {fullDate(scheduleScope.albumDate)}</span>
              )}
              {scheduleScope.postAlbum && (
                <a href={`#${scheduleScope.postAlbum.id}`} className="rounded bg-white/10 px-2 py-1 text-white underline-offset-2 hover:underline">
                  {scheduleScope.postAlbum.weeks} weeks post-album ↘
                </a>
              )}
            </div>}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-3 m-0 mt-3 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
              {(headlineAssets.length ? headlineAssets : supportingAssets).map(({ format, count }) => (
                <div key={format}>
                  <dt className="text-meta font-semibold text-white/80">{ASSET_FORMATS[format].plural}</dt>
                  <dd className="m-0">
                    <span className="block text-[36px] leading-none font-black tabular-nums">{exact(count)}</span>
                    {format === 'short' && scheduleScope && <span className="mt-1 block text-micro text-white/80">Aim for {scheduleScope.shortsPerWeek} per week</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {headlineAssets.length > 0 && supportingAssets.length > 0 && (
              <ul aria-label="Other suggested assets" className="m-0 mt-3 flex list-none flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/15 p-0 pt-2 text-micro text-white/80">
                {supportingAssets.map(({ format, count }) => (
                  <li key={format}><strong className="text-white">{exact(count)}</strong> {ASSET_FORMATS[format][count === 1 ? 'single' : 'plural'].toLowerCase()}</li>
                ))}
              </ul>
            )}
          </div>}
        </div>
  );

  return (
    <main className="max-w-[1060px] mx-auto px-4 sm:px-5 pb-16">
      <nav aria-label="Coach navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-5 text-meta font-semibold">
        <a href={watcherHref} className="text-secondary hover:text-electric">← Back to Watcher</a>
        {!label && <a href={campaignsHref} className="text-secondary hover:text-electric">All campaigns</a>}
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-5 pb-5">
        <div className="min-w-0">
          <h1 className="text-[34px] sm:text-[42px] leading-none font-black tracking-tight text-ink m-0">{model.artist}</h1>
          <p className="text-body text-secondary font-semibold m-0 mt-2">{model.project}</p>
          {(() => {
            /* Same handle + link row as the Watcher artist page (ArtistOverview). */
            const raw = channel?.handle?.trim();
            const id = channel?.id && /^UC[A-Za-z0-9_-]{22}$/.test(channel.id) ? channel.id : null;
            const handle = raw?.startsWith('@') && /^@[A-Za-z0-9._-]+$/.test(raw) ? raw : null;
            const url = id ? `https://www.youtube.com/channel/${id}`
              : handle ? `https://www.youtube.com/${handle}`
              : raw && /^UC[A-Za-z0-9_-]{22}$/.test(raw) ? `https://www.youtube.com/channel/${raw}` : null;
            const extras: Array<[string, string]> = [];
            if (model.deepDive) extras.push(['Deep dive', model.deepDive]);
            if (model.channelHome) extras.push(['Channel mock-ups', model.channelHome]);
            if (!url && !extras.length) return null;
            return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-[13px]">
              {url && handle && <span className="font-semibold text-ink/65">{handle}</span>}
              {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold underline underline-offset-4 text-[#2458CC] hover:text-[#163c93]">
                View YouTube channel <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
              </a>}
              {extras.map(([label, href]) => <span key={label} className="inline-flex items-center gap-3">
                <span aria-hidden="true" className="text-ink/25">·</span>
                <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink/65 underline decoration-ink/25 underline-offset-4 hover:text-electric hover:decoration-electric">
                  {label} <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>)}
            </div>;
          })()}
        </div>
        {!pilot && model.nextMoment && <a href={`#${model.nextMoment.id}`} className="block rounded-control border border-line bg-surface px-3.5 py-2 no-underline hover:border-electric">
          <span className="block text-micro text-secondary">{model.nextMoment.kind === 'album' ? 'Next album' : model.nextMoment.kind === 'single' ? 'Next key single' : 'Next release'} · {fullDate(model.nextMoment.date)}</span>
          <strong className="block text-body font-extrabold text-ink">{model.nextMoment.name} <span className="text-electric" aria-hidden>↘</span></strong>
        </a>}
      </header>

      {channelActivity && (() => {
        const parts: string[] = [];
        if (channelActivity.lastUploadDaysAgo !== null) parts.push(`${exact(channelActivity.lastUploadDaysAgo)} ${channelActivity.lastUploadDaysAgo === 1 ? 'day' : 'days'} since last upload`);
        if (channelActivity.uploads30d) parts.push(`${exact(channelActivity.uploads30d)} ${channelActivity.uploads30d === 1 ? 'upload' : 'uploads'} in 30 days`);
        if (channelActivity.shorts30d) parts.push(`${exact(channelActivity.shorts30d)} ${channelActivity.shorts30d === 1 ? 'Short' : 'Shorts'}`);
        return <section aria-labelledby="channel-activity" className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-meta ${pilot ? '-mt-2' : 'rounded-card border border-line bg-surface px-4 py-2.5 sm:px-5'}`}>
          <h2 id="channel-activity" className="sr-only">Channel activity</h2>
          {channelActivity.status && (
            <Badge {...stateColors[channelActivity.status === 'ACTIVE' ? 'published' : channelActivity.status === 'OCCASIONAL' ? 'future' : 'not-applicable']}>
              {channelActivity.status}
            </Badge>
          )}
          {parts.length > 0 && <span className="font-semibold text-ink">{parts.join(' · ')}</span>}
          {warmUpRelease && !model.actions.length && <span className="text-ink">
            <span aria-hidden="true" className="text-ink/25 mr-3">·</span>
            <strong className="text-[#814D14]">Needs warm-up:</strong> plan a teaser Short before{' '}
            <a href={`#${warmUpRelease.id}`} className={linkStyle}>{warmUpRelease.name}</a>
          </span>}
          {channelActivity.snapshotDate && <span className={`text-micro text-secondary ${pilot ? '' : 'ml-auto'}`}>{pilot ? 'Checked' : 'Watcher ·'} {fullDate(channelActivity.snapshotDate)}</span>}
        </section>;
      })()}

      {!model.completed && <section aria-labelledby="campaign-direction">
        {!pilot && targets}
        {pilot ? (() => {
          const supports = (action?: LandingAction) => !!action && (action.slotId.endsWith('-follow-up') || action.slotId.endsWith('-video'));
          // The lead card already names the next release when that is what it is about.
          const showNext = !!nextAction || (!!lead && !!model.nextMoment && lead.context !== model.nextMoment.name);
          const evidenceFor = (action?: LandingAction) => followUpReference ? <FormatEvidence reference={followUpReference} artist={model.artist} forRelease={!!action?.slotId.endsWith('-video')} /> : undefined;
          const evidenceOnLead = supports(lead);
          return <div className={`grid items-start gap-3 ${showNext || rest.length ? 'md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : ''}`}>
            <h3 className="sr-only">Do this now</h3>
            {lead ? <PrimaryAction action={lead} controls={controls} metricId={metricIds.get(lead.slotId)} evidence={evidenceOnLead ? evidenceFor(lead) : undefined}
              releaseDate={lead.context === model.nextMoment?.name ? model.nextMoment.date : undefined} />
              : warmUpRelease ? <WarmUpAction release={warmUpRelease} quietDays={channelActivity?.lastUploadDaysAgo ?? null} snapshotDate={channelActivity?.snapshotDate} />
              : <Card className="text-meta"><strong>Nothing due right now</strong><p className="m-0 mt-1 text-secondary">Next up: {model.nextMoment?.name ?? 'no release scheduled'}.</p></Card>}
            {(showNext || rest.length > 0) && <div className="grid gap-3">
              {showNext && <ComingUp action={nextAction} moment={model.nextMoment} controls={controls}
                metricId={nextAction ? metricIds.get(nextAction.slotId) : undefined}
                evidence={!evidenceOnLead && supports(nextAction) ? evidenceFor(nextAction) : undefined} />}
              {rest.length > 0 && <div className="rounded-card border border-line bg-surface p-4">
                <Eyebrow className="mb-1.5">Also open</Eyebrow>
                <ul className="m-0 grid list-none gap-1.5 p-0 text-meta">
                  {rest.map(action => <li key={action.slotId} id={actionAnchor(action.slotId)} tabIndex={-1} className={targetStyle}>
                    <a href={`#${slotAnchor(action.slotId)}`} className={linkStyle}>{actionTitle(action)}</a>
                  </li>)}
                </ul>
              </div>}
            </div>}
          </div>;
        })() : <div className={`mt-3 grid items-stretch gap-3 md:grid-cols-2 ${model.actions.length + (followUpReference ? 1 : 0) >= 3 ? 'lg:grid-cols-3' : ''}`}>
          <div className="contents">
            <h3 className="sr-only">Do this next</h3>
            {model.actions.length ? <ol className="contents list-none p-0 m-0">
              {model.actions.map((action, index) => <li key={action.slotId} id={actionAnchor(action.slotId)} tabIndex={-1} className={`${index === 0 ? 'order-1' : 'order-3'} ${targetStyle}`}>
                <Card className="h-full">
                  <Eyebrow className="mb-2">{action.contextLabel ?? 'Do this next'} · {action.context}</Eyebrow>
                  <ActionDetails action={action} controls={controls} metricId={metricIds.get(action.slotId)} />
                  {index === 0 && warmUpRelease && <DoWhy tone="alert" className="mt-3"
                    action={<>2 Shorts a week until {warmUpRelease.name}.</>}
                    why={<>the channel has gone quiet. They’re already in the plan.</>} />}
                </Card>
              </li>)}
            </ol> : <Card className="text-meta"><strong>Next up</strong><p className="m-0 mt-1 text-secondary">{model.nextMoment?.name ?? 'No action due'}</p></Card>}
          </div>
          {followUpReference && <Card className="order-2 h-full">
            <Eyebrow className="mb-1.5">Artist’s next-best format</Eyebrow>
            <strong className="text-[23px] font-black">{followUpReference.format}</strong>
            <p className="m-0 mt-1 text-meta text-secondary">No music video? Lead with this. If there is one, use this as the follow-up.</p>
            <div className="mt-1 text-meta text-secondary">
              <strong className="text-[26px] leading-none font-black tabular-nums text-ink">{compact(followUpReference.median)}</strong> median lifetime views across {followUpReference.count} channel uploads
            </div>
            <div className="mt-3 border-t border-line pt-2 text-meta">
              <a className={linkStyle} href={videoHref(followUpReference.example.id)} target="_blank" rel="noopener noreferrer">
                {followUpReference.example.title} ↗
              </a>
              <div className="mt-0.5 text-micro text-secondary">{compact(followUpReference.example.views)} lifetime views</div>
            </div>
          </Card>}
        </div>}
        {pilot && targets}
      </section>}

      {(hasPerformance || hasDueCoverage) && <section className="mt-5 scroll-mt-20" aria-labelledby="campaign-health">
        <Card pad={false}>
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <h2 id="campaign-health" className="text-[20px] font-black m-0">{hasPerformance ? pilot ? 'How it’s going' : 'Campaign performance' : 'Release checks'}</h2>
            {planVerdict && <Badge fg={planVerdict.fg} bg={planVerdict.bg}>{planVerdict.text}</Badge>}
          </div>
          {planGaps.length > 0 && <ul className="m-0 list-none border-t border-line-faint px-4 py-3 sm:px-5 grid gap-1.5 text-meta">
            {planGaps.map(gap => <li key={gap.text} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span aria-hidden className={`inline-block h-2 w-2 shrink-0 translate-y-[-1px] rounded-full ${gap.tone === 'bad' ? 'bg-negative' : 'bg-[#C98A3D]'}`} />
              <strong className="text-ink">{gap.text[0].toUpperCase() + gap.text.slice(1)}</strong>
              {gap.links.map(link => <a key={link.href} href={link.href} className={`text-micro ${linkStyle}`}>{link.label} ↘</a>)}
            </li>)}
          </ul>}
          {hasPerformance && <div className={`border-y border-line-faint grid ${pilot ? 'grid-cols-1' : 'grid-cols-2'} sm:grid-cols-3`}>
            {model.figures.map(figure => {
              if (!pilot) return <div key={figure.label} className="min-w-0 px-4 py-3 sm:px-5"><Kpi {...figure} periodClassName="text-secondary" /></div>;
              const since = model.figures.find(f => f.label === 'Campaign views')?.period.match(/since (.+)$/)?.[1];
              const shown = figure.label.startsWith('Channel Shorts')
                ? { value: figure.value, label: 'Shorts published · last 28 days',
                  period: shortsAim && Number.isFinite(shortsPace) ? `${shortsPace}/week · plan is ${shortsAim}/week` : figure.period }
                : figure.label === 'Campaign assets'
                  ? { value: figure.value, label: 'Campaign uploads', period: `${figure.period}${since ? ` · since ${since}` : ''}` }
                  : figure;
              return <div key={figure.label} className="min-w-0 px-4 py-3 sm:px-5"><Kpi {...shown} periodClassName="text-secondary" /></div>;
            })}
          </div>}
          {!!model.metrics.length && <div className={`px-4 pb-4 sm:px-5 ${hasPerformance ? 'pt-3' : ''}`}>
            {hasPerformance && !pilot && <h3 className="m-0 mb-2 text-meta font-bold">Release checks</h3>}
            {hasDueCoverage ? (
              pilot && hasPerformance ? <FoldAway id="release-checks" show="Show release checks" hide="Hide release checks">{checks}</FoldAway> : checks
            ) : (
              <p className="m-0 text-meta text-secondary">
                <strong className="text-ink">No release checks due yet.</strong>
                {model.nextMoment && <> First check on {fullDate(model.nextMoment.date)} for <a className={linkStyle} href={`#${model.nextMoment.id}`}>{model.nextMoment.name}</a>.</>}
              </p>
            )}
          </div>}
        </Card>
      </section>}

      <section id="upload-schedule" className="mt-7 scroll-mt-20" aria-labelledby="timeline-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
          <h2 id="timeline-heading" className="text-[22px] font-black m-0">{model.completed ? 'Release history' : 'Campaign timeline'}</h2>
          {!pilot && <a href="#campaign-now" className={`text-micro ${linkStyle}`}>You are here ↓</a>}
        </div>
        <ol className="relative list-none m-0 p-0 pl-6 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-[2px] before:bg-line">
          {(pilot ? model.timeline.filter(item => item.state !== 'past') : model.timeline).map(renderEntry)}
        </ol>
        {pilot && (() => {
          const earlier = model.timeline.filter(item => item.state === 'past').reverse();
          if (!earlier.length) return null;
          const releases = earlier.filter(item => item.kind === 'single' || item.kind === 'album').length;
          return <FoldAway id="earlier-releases" className="mt-1" show={`Show earlier releases · ${releases || earlier.length}`} hide="Hide earlier releases">
            <ol className="relative list-none m-0 p-0 pl-6 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-[2px] before:bg-line">
              {earlier.map(renderEntry)}
            </ol>
          </FoldAway>;
        })()}
      </section>

      {(model.leading || model.launch || model.fan) && <section className="mt-7" aria-labelledby="evidence">
        <h2 id="evidence" className="text-[22px] font-black m-0 mb-2.5">Campaign evidence</h2>
        <Card className="grid gap-5 md:grid-cols-2">
          <div>
            {model.leading && <>
              <Eyebrow className="mb-2">Most viewed campaign upload</Eyebrow>
              <MediaCard upload={model.leading} inline />
              <p className="text-micro text-secondary mb-0 mt-2">Lifetime views reflect how long each asset has been live.</p>
            </>}
            {model.launch && <div className="mt-3 border-t border-line pt-3 text-meta">
              <Eyebrow>Matched-age launch comparison</Eyebrow>
              <p className="m-0 mt-1 text-secondary"><a className={linkStyle} href={videoHref(model.launch.upload.id)} target="_blank" rel="noopener noreferrer">{model.launch.upload.title}</a></p>
              {model.launch.comparison.ageDays > 1 && model.launch.comparison.firstDayChangePct != null && <p className="m-0 mt-1 text-secondary">Day 1 · {model.launch.comparison.firstDayChangePct > 0 ? '+' : ''}{model.launch.comparison.firstDayChangePct}%</p>}
              <p className="m-0 mt-1 text-secondary"><strong>{model.launch.comparison.changePct > 0 ? '+' : ''}{model.launch.comparison.changePct}%</strong> vs {model.launch.comparison.priorTrack} at day {model.launch.comparison.ageDays}{model.launch.comparison.partial ? ' · reading in progress' : ''}. {compact(model.launch.comparison.currentViews)} vs {compact(model.launch.comparison.priorViews)} views.</p>
            </div>}
          </div>
          <div>
            <Eyebrow className="mb-2">Fan response</Eyebrow>
            {model.fan ? <>
              <p className="text-body font-bold m-0">{model.fan.tone}{model.fan.theme && ` · ${model.fan.theme}`}</p>
              {model.fan.quotes.map(q => <blockquote key={q.videoId + q.text} className="m-0 mt-2 pl-3 border-l-2 border-line-strong">
                <p className="m-0 text-meta text-ink font-semibold">“{q.text}”</p>
                <a href={videoHref(q.videoId)} target="_blank" rel="noopener noreferrer" className={`text-micro ${linkStyle}`}>{q.source ?? 'Source video'} · {compact(q.likes)} likes ↗</a>
              </blockquote>)}
              <p className="text-micro text-secondary m-0 mt-2">{exact(model.fan.comments)} comments sampled across {model.fan.assets} campaign asset{model.fan.assets === 1 ? '' : 's'} on {fullDate(model.fan.date)}. The sample reflects the comments checked.</p>
            </> : <p className="m-0 text-meta text-secondary">Awaiting a reliable comment sample for this campaign.</p>}
          </div>
        </Card>
      </section>}

      {!!model.assets.length && <details className="mt-4 rounded-card border border-line bg-surface px-4 py-3">
        <summary className="cursor-pointer font-bold text-meta">Campaign asset library · {model.assets.length} uploads</summary>
        <div className="mt-3"><MediaStrip uploads={model.assets} limit={8} /></div>
      </details>}
      {!!model.historical.length && <details className="mt-4 rounded-card border border-line bg-surface px-4 py-3">
        <summary className="cursor-pointer font-bold text-meta">Earlier channel uploads</summary>
        <p className="text-meta text-secondary my-2">Published before this campaign’s first scheduled date.</p>
        <MediaStrip uploads={model.historical} limit={6} />
      </details>}
      {!readOnly && timelineEditor}
    </main>
  );
}
