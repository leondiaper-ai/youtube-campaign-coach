'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui';
import AskBar from './AskBar';
import { askIdeas } from '@/lib/coach/askIdeas';
import PlanReel, { MiniReel } from './PlanReel';
import { daysUntil, Gate, LitControls, Row, ShareButton, Sign, Strip, useReveal } from './CoachStage';
import './coach.css';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import type { buildUploadSchedule, TimelineUploadGroup } from '@/lib/coach/uploadSchedule';
import { ASSET_FORMATS, type AssetFormat } from '@/lib/coach/uploadFormats';
import { assetChecklist, FOLLOW_UP_FORMATS, missingWords, plural, shortfall, tally, type Tally } from '@/lib/coach/expected';
import { premiereWords } from '@/lib/coach/premiere';
import { planScenes, type Scene } from '@/lib/coach/planReel';
import type { WatcherActivity } from '@/lib/publishingActivity';
import { color } from '@/lib/design/tokens';
import { getLabelWorkspace } from '@/lib/labels';
import {
  actionAnchor, compact, exact, fullDate, PHASE_LABEL, releasePhase, shortDate, SLOT_LABEL, slotAnchor,
  type CoverageMetric, type Premiere, type LandingAction, type LandingModel, type SlotState, type TimelineItem, type UploadRef,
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
      {short && !inline ? <span className="block mt-1 text-[13px] tabular-nums font-semibold text-ink" title={`${upload.title} · ${fullDate(upload.publishedAt)}`}>
        <span className="sr-only">{upload.title}, </span>{upload.views == null ? '—' : `${compact(upload.views)} views`}
      </span> : <span className={`block min-w-0 ${inline ? '' : 'mt-1.5'}`}>
        <span className="block line-clamp-2 break-words text-micro font-bold leading-snug" title={upload.title}>{upload.title}</span>
        <span className="block text-[13px] leading-snug text-secondary mt-0.5" title={upload.views == null ? undefined : `${exact(upload.views)} lifetime views · ${fullDate(upload.publishedAt)}`}>
          {upload.format} · <span className="tabular-nums font-semibold text-ink">{upload.views == null ? 'views n/a' : `${compact(upload.views)} views`}</span>
        </span>
      </span>}
    </a>
  );
}

/** Due and not there: a dashed space for each. */
function StillToPost({ names, sure }: { names: string[]; sure: boolean }) {
  if (!names.length) return null;
  return <div className="owing"><p>{sure ? 'Still to post' : 'Not found yet'}</p><ul>{names.map(name => <li key={name}>{name}</li>)}</ul></div>;
}

function MediaStrip({ uploads, limit = 4, heroId, showDate = false }: { uploads: UploadRef[]; limit?: number; heroId?: string; showDate?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  if (!uploads.length) return null;
  return (
    <div>
      <ul className="media flex flex-wrap gap-x-2 gap-y-3 list-none m-0 p-0 items-start">
        {(expanded ? uploads : uploads.slice(0, limit)).map(upload => (
          <li key={upload.id} className={upload.shape === 'short' ? 'w-[76px] min-w-0' : upload.id === heroId ? 'hero w-[200px] sm:w-[230px] min-w-0 max-w-full' : 'wide w-[160px] sm:w-[180px] min-w-0 max-w-full'}>
            {upload.id === heroId && <span className="mb-1 inline-block rounded bg-ink px-1.5 py-0.5 text-[13px] font-bold text-white">Main video</span>}
            <MediaCard upload={upload} />
            {showDate && <time className="mt-0.5 block text-[13px] text-secondary" dateTime={upload.publishedAt}>{shortDate(upload.publishedAt)}</time>}
          </li>
        ))}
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
export type PlanControls = { readOnly: boolean; edits: Record<string, PlanEdit>; save: (action: LandingAction, patch: PlanPatch) => Promise<void> };

/** A decision inside a release: when, what, and a way to put it in the plan. */
function SlotAction({ action, controls, metricId, compact = false }: { action: LandingAction; controls: PlanControls; metricId?: string; compact?: boolean }) {
  const override = controls.edits[action.id];
  const inPlan = override?.patch.status ? override.patch.status === 'planned' : action.inPlan;
  const state = inPlan ? 'planned' : override?.patch.status === 'suggested' ? action.unplannedState : action.state;
  return (
    <>
      {!compact && <>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1.5">
          <Badge {...stateColors[state]}>{state === action.unplannedState && action.timingLabel ? action.timingLabel : SLOT_LABEL[state]}</Badge>
          <span className="text-meta font-medium text-secondary">{action.window}</span>
        </div>
        <h4 className="m-0 text-h4 font-extrabold text-ink">{action.label}</h4>
      </>}
      {action.videoId && <a href={videoHref(action.videoId)} target="_blank" rel="noopener noreferrer" className={`block mt-2 text-meta ${linkStyle}`}>Open team-linked video ↗</a>}
      {action.file && <p className="my-2 break-words text-meta text-secondary">
        Team file available · {action.file.href ? <a href={action.file.href} target="_blank" rel="noopener noreferrer" className={linkStyle}>{action.file.name}</a> : action.file.name}
      </p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-3 text-meta">
        {!controls.readOnly && action.canPlan && <button type="button" disabled={override?.saving} aria-pressed={inPlan}
          onClick={() => void controls.save(action, { status: inPlan ? 'suggested' : 'planned' })}
          className={`min-h-[40px] rounded-full border px-4 font-bold ${inPlan ? 'border-positive text-positive bg-surface' : 'border-ink bg-ink text-white'} disabled:opacity-60`}>
          {override?.saving ? 'Saving…' : inPlan ? '✓ In the plan' : 'Add to plan'}
        </button>}
        {inPlan && <span className="text-secondary">Aiming for {fullDate(override?.patch.targetDate ?? action.targetDate)}</span>}
        {metricId && <a href={`#health-${metricId}`} className={linkStyle}>Release checks</a>}
      </div>
      {override?.error && <p className="text-negative mt-2 mb-0 text-meta" role="alert">Couldn’t save the plan. Try again.</p>}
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


/** The Premiere, at the top of what's coming: set, or what to have ready. */
function PremiereNote({ premiere, name, outside }: { premiere: Premiere; name: string; outside: boolean }) {
  const { head, line } = premiereWords(premiere, name), set = premiere.state === 'set';
  return <div className={`prem ${set ? 'set' : premiere.state}`}>
    <h3>{set && <span aria-hidden="true">✓ </span>}{head}</h3>
    <p>{line}{set && <> <a href={videoHref(premiere.videoId!)} target="_blank" rel="noopener noreferrer">See it ↗</a></>}</p>
    {!outside && (set ? <p>Now share it. Fans can tap for a reminder from the Premiere page or from your Shorts.</p> : <>
      <ul aria-label="Have these ready">{['Final video', 'Thumbnail', 'Title and description', 'A Short to point fans to it'].map(thing => <li key={thing}>{thing}</li>)}</ul>
      <p>Once it’s set, YouTube adds a reminder button to your Shorts.</p>
      <small>{premiere.checked && `Channel checked ${shortDate(premiere.checked)}. `}{premiere.sure ? 'A Premiere set since then shows after the next check.' : 'It could be on another channel, such as the label’s.'}</small>
    </>)}
  </div>;
}

/** What opens under a release: what's delivered, what's missing and what's planned. */
function ReleaseDetail({ item, metricIds, controls, scenes, name, today, expected, expectedGroup, biggest, launchFormat, trackingComplete = true, leadSlot, outside = false }: {
  item: TimelineItem; metricIds: Map<string, string>; controls: PlanControls; today: string;
  /** What's still to make, and what's already up. */ scenes?: Scene[]; name: string;
  /** What a past release should have had. */ expected?: TimelineUploadGroup['totals']; expectedGroup?: TimelineUploadGroup;
  biggest?: UploadRef; launchFormat?: AssetFormat; trackingComplete?: boolean;
  /** Already on the lit block, so it isn't asked twice. */ leadSlot?: string;
  /** YouTube is reading it, so the advice stays out. */ outside?: boolean;
}) {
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
  const short = expected && expectedGroup ? shortfall(item, expectedGroup, today) : null;
  // Missing placeholders follow the expected-assets row, so the two always agree.
  const dueAssets = expectedGroup?.weeks.flatMap(week => week.flatMap(day => day.date < today ? day.items : [])) ?? [];
  const planGaps = checklist.filter(entry => !entry.label && FOLLOW_UP_FORMATS.includes(entry.format)
    && dueAssets.filter(asset => asset.assetFormat === entry.format).length > entry.got + Number(entry.format === launchFormat))
    .map(entry => ASSET_FORMATS[entry.format].single);
  const ghostNames = expected ? planGaps
    : missedPhase ? missingKinds.map(kind => ASSET_NAME[kind][0].toUpperCase() + ASSET_NAME[kind].slice(1)) : [];
  const anchor = item.releaseAnchor ?? (isRelease ? item.date : undefined);
  // Nothing has happened in an upcoming phase until there's an upload or a decision in it.
  const ahead = item.state === 'upcoming';
  // Its uploads are in the storyboard already, when there is one.
  const phases = !ahead ? item.phases : (scenes ? item.phases.map(phase => ({ ...phase, uploads: [], channelUploads: [] })) : item.phases)
    .filter(phase => phase.uploads.length || phase.channelUploads?.length || phase.note || (phase.action && phase.action.slotId !== leadSlot));
  return (
    <>
      {item.premiere && <PremiereNote premiere={item.premiere} name={name} outside={outside} />}
      {item.note && <p className="m-0 mb-3 text-bodyLg text-secondary">{item.note}</p>}
      {biggest && <p className="m-0 mb-3 text-bodyLg"><strong>The biggest video so far, {compact(biggest.views ?? 0)} views.</strong>{!outside && ' Pin it, point end screens at it and cut more Shorts from it.'}</p>}
      {checklist.length > 0 && <ul className="m-0 mb-4 flex list-none flex-wrap gap-1.5 p-0 text-meta font-semibold">
        {[...checklist].sort((a, b) => entryGroup(a) - entryGroup(b)).map(({ format, count, got, tone, label }) => {
          const name = ASSET_FORMATS[format][count === 1 ? 'single' : 'plural'];
          const style = tone === 'done' ? 'bg-[#E6F2EA] text-[#1F6B3A]' : tone === 'part' ? 'bg-[#FBF0DF] text-[#814D14]'
            : tone === 'missing' ? 'bg-[#FBE7E2] text-[#9B2C14]' : 'bg-raised text-secondary';
          const later = !!short && !label && tone === 'missing' && format !== 'short' && !short.videos.includes(format);
          const said = label ?? (tone === 'neutral' ? plural(count, ASSET_FORMATS[format].single.toLowerCase())
            : later ? `${name} to come` : tone === 'missing' && format !== 'short' ? `${name} ${trackingComplete ? 'missing' : 'not found'}` : `${got} of ${count} ${ASSET_FORMATS[format].plural}`);
          return <li key={`${format}:${label ?? ''}`} className={`rounded-full px-3 py-1 ${later ? 'bg-raised text-secondary' : style}`}>
            {tone === 'done' && <span aria-hidden>✓ </span>}{said}
          </li>;
        })}
      </ul>}
      {scenes && <PlanReel scenes={scenes} name={name} />}
      {!!phases.length && (
        <div className={`stages flex flex-wrap gap-5 ${scenes ? 'mt-5' : ''}`}>
            {phases.map((phase, index) => {
              const expectedShorts = anchor ? dueAssets.filter(asset =>
                asset.assetFormat === 'short' && releasePhase(asset.dateISO, item.date) === phase.phase).length : 0;
              const actualShorts = [...phase.uploads, ...(phase.channelUploads ?? [])].filter(upload => upload.shape === 'short').length;
              const ghosts = phase.phase === 'follow-up' ? ghostNames : [];
              const dateLabel = anchor ? phase.phase === 'warm-up' ? `Before ${shortDate(anchor)}`
                : phase.phase === 'release' ? shortDate(anchor) : `After ${shortDate(anchor)}` : undefined;
              return (
              <section key={phase.phase + index} aria-label={phase.label ?? PHASE_LABEL[phase.phase]} className={`min-w-0 ${hasCompactSlots ? 'flex-[1_1_0%] min-w-[220px]' : 'w-full'}`}>
                <h3 className={`m-0 font-bold text-bodyLg text-ink ${ahead ? 'mb-2' : ''}`}>{ahead && !phase.action ? 'Posted so far' : phase.label ?? PHASE_LABEL[phase.phase]}</h3>

                {dateLabel && !ahead && <p className="mb-2 mt-0 text-meta text-secondary">{dateLabel}</p>}
                {expectedShorts > 0 && <p className={`mb-2 mt-0 text-meta ${actualShorts < expectedShorts ? 'font-semibold text-[#9B2C14]' : 'text-secondary'}`}>
                  {actualShorts} of {expectedShorts} planned Shorts {trackingComplete ? 'posted' : 'found'}
                </p>}
                {anchor && !phase.uploads.length && !phase.channelUploads?.length && !ghosts.length && !phase.action &&
                  <p className="m-0 text-meta text-secondary">{item.state === 'upcoming' ? 'Upcoming' : 'No uploads found'}</p>}
                {phase.note && <p className="text-meta text-secondary m-0"><Badge {...stateColors[phase.note.state]}>{SLOT_LABEL[phase.note.state]}</Badge> {phase.note.label}</p>}
                <MediaStrip uploads={phase.uploads} limit={phase.action ? 2 : 3}
                  showDate={!!anchor}
                  heroId={phase.phase === 'release' && isRelease ? lead?.id : undefined} />
                {!!phase.channelUploads?.length && <div className="mt-4">
                  {!ahead && <p className="mb-1 mt-0 text-meta font-semibold text-secondary">Also posted around then</p>}
                  <MediaStrip uploads={phase.channelUploads} limit={3} showDate />
                </div>}
                <StillToPost sure={trackingComplete} names={[...ghosts, ...(expectedShorts > actualShorts ? [plural(expectedShorts - actualShorts, 'Short')] : [])]} />
                {phase === missedPhase && phase.action && <div id={slotAnchor(phase.action.slotId)} tabIndex={-1} className={`mt-2 ${targetStyle}`}>
                  <p className="m-0 text-meta text-secondary">Why: {leadKind ? `it only has a ${ASSET_NAME[leadKind]}. Each new format is another way for fans to discover the song.` : 'one video so far. Each new format is another way for fans to discover the song.'}</p>
                  <SlotAction action={phase.action} controls={controls} compact />
                </div>}
                {phase.action && phase !== missedPhase && phase.action.slotId !== leadSlot && (
                  <div id={slotAnchor(phase.action.slotId)} tabIndex={-1}
                    className={`rounded-control border-2 border-dashed p-3 ${phase.uploads.length ? 'mt-3' : ''} ${['due', 'unverified', 'overdue'].includes(phase.action.state) ? 'bg-[#FFFAF2] border-[#D8AA71]' : 'bg-white border-line-strong'} ${targetStyle}`}>
                    <SlotAction action={phase.action} controls={controls} metricId={metricIds.get(phase.action.slotId)} />
                  </div>
                )}
              </section>
              );
            })}
          </div>
        )}
      {!scenes && !phases.length && !checklist.length && !item.note && <p className="m-0 text-bodyLg text-secondary">{outside ? `${fullDate(item.date)}.` : 'No uploads planned around this date.'}</p>}
    </>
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

/** What the plan expected by today against what's up: a solid block for each one posted, a dashed gap for each one that isn't. */
function TallyBoard({ so, sure, name, pace, extra }: { so: Tally; sure: boolean; name: (title: string) => string; pace: string; /** Follow-ups that went up in a format the plan didn't ask for. */ extra: string }) {
  const rows = [
    { key: 'main', label: 'Release videos', shape: 'wide', ...so.releases, songs: so.releases.missing.map(song => ({ ...song, wants: '' })), note: '' },
    { key: 'follow', label: 'Follow-up videos', shape: 'wide', ...so.followUps, songs: so.followUps.missing.map(song => ({ ...song, wants: missingWords({ videos: song.formats, videosDue: 0, shorts: 0, shortsDue: 0 }) })), note: extra },
    { key: 'shorts', label: 'Shorts', shape: 'tall', ...so.shorts, songs: so.shorts.missing.map(song => ({ ...song, wants: `${plural(song.count, 'Short')} under` })), note: pace },
  ].filter(row => row.due > 0);
  if (!rows.length) return null;
  return <div className="tally">
    <p className="lead">What should be up by now{sure ? '' : '. We can’t see every upload today, so check before chasing'}.</p>
    <ul>{rows.map(({ key, label, shape, got, due, songs, note }) => {
      const gap = Math.max(0, due - got);
      return <li key={key} className={gap ? 'gap' : 'full'}>
        <p className="score"><span className="big">{got}<small> of {due}</small></span><strong>{label}</strong></p>
        <div>
          <p className="pips" aria-hidden="true">{Array.from({ length: due }, (_, i) => <i key={i} className={`${shape} ${i < got ? 'on' : ''}`} />)}</p>
          <p className="say">{gap ? <b>{gap} {sure ? 'missing' : 'not found'}.</b> : <b>✓ All there.</b>} {gap ? note : ''}</p>
          {songs.length > 0 && <ul className="songs">{songs.map(song => <li key={song.id}><a href={`#${song.id}`}>{name(song.title)}</a>{song.wants && <span>{song.wants}</span>}</li>)}</ul>}
          {key === 'shorts' && songs.reduce((sum, song) => sum + ('count' in song ? Number(song.count) : 0), 0) > gap && <p className="say aside">Other weeks had more than planned, which is why it’s {gap ? `only ${gap}` : 'on track'} overall.</p>}
        </div>
      </li>;
    })}</ul>
    {so.posts > 0 && <p className="posts">{plural(so.posts, 'community post')} should be up too. YouTube doesn’t share those with us, so check them on the channel.</p>}
  </div>;
}

/** Detail stays one click away; links into it open it. */
function FoldAway({ id, show, hide, className = '', children }: { id: string; show: string; hide: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useReveal(ref);
  return (
    <details ref={ref} id={id} className={`group ${className}`}>
      <summary className="mb-3 inline-flex min-h-[44px] cursor-pointer list-none items-center rounded-full border-2 border-ink px-5 text-body font-bold text-ink hover:bg-ink hover:text-white">
        <span className="group-open:hidden">{show}</span>
        <span className="hidden group-open:inline">{hide}</span>
      </summary>
      {children}
    </details>
  );
}

export default function CoachLanding({ model, slug, timelineEditor, timelineUploads, expectedAssets, channelActivity, channel, scheduleScope, scheduleTotals, followUpReference, readOnly = false, shared = false, outside = false, market, look, picture, ask }: {
  model: LandingModel; slug: string; timelineEditor?: ReactNode; timelineUploads?: Record<string, TimelineUploadGroup>;
  channelActivity?: WatcherActivity;
  expectedAssets?: Record<string, TimelineUploadGroup>;
  channel?: { handle?: string | null; id?: string | null };
  scheduleScope?: ReturnType<typeof buildUploadSchedule>['scope'];
  scheduleTotals?: ReturnType<typeof buildUploadSchedule>['totals'];
  followUpReference?: ReturnType<typeof buildUploadSchedule>['followUpReference'];
  readOnly?: boolean; market?: string;
  /** The version people are sent: no menus, no way to change it. Tidier, not locked. */ shared?: boolean;
  /** YouTube is reading it. `forYouTube` has already taken our notes out of the model. */ outside?: boolean;
  look?: CampaignLook | null; picture?: string | null;
  /** Whether to offer the Ask bar. */ ask?: boolean;
}) {
  const router = useRouter();
  const label = getLabelWorkspace(market);
  const regionalQuery = market && market !== 'uk' ? `?market=${encodeURIComponent(market)}` : '';
  const watcherHref = label ? `/labels/${label.slug}` : readOnly ? '/youtube-uk' : `/growth${regionalQuery}`;
  const campaignsHref = readOnly ? '/youtube-uk/coach' : `/coach${regionalQuery}`;
  const activityAge = channelActivity?.snapshotDate
    ? (Date.parse(model.today) - Date.parse(channelActivity.snapshotDate)) / 86_400_000
    : null;
  const warmUpRelease = !outside && channelActivity?.status === 'INACTIVE' && activityAge !== null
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
  const planGaps: { tone: 'bad' | 'warn'; /** Already said by the tally. */ counted?: boolean; text: string; links: { label: string; href: string }[] }[] = [];
  if (followOverride && followGot < followTarget) {
    const n = followTarget - followGot;
    planGaps.push({ tone: model.trackingComplete ? 'bad' : 'warn', counted: true, text: `${n} planned ${n === 1 ? 'follow-up' : 'follow-ups'} ${model.trackingComplete ? 'not posted yet' : 'we can’t find'}${followSeen > followGot ? `, though ${followSeen - followGot} other ${followSeen - followGot === 1 ? 'follow-up' : 'follow-ups'} did go up` : ''}`, links: followLinks });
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
    planGaps.push({ tone: 'warn', counted: true, text: `${shortsPace} ${shortsPace === 1 ? 'Short' : 'Shorts'} a week. The plan is ${shortsAim}`, links: [] });
  }
  const soFar = outside ? null : tally(model, expectedAssets);
  const shortsOwed = soFar ? Math.max(0, soFar.shorts.due - soFar.shorts.got) : 0, videosOwed = soFar ? soFar.followUps.due - soFar.followUps.got : 0;
  if (shortsOwed) planGaps.push({ tone: model.trackingComplete ? 'bad' : 'warn', counted: true, text: `${plural(shortsOwed, 'Short')} behind`, links: [] });
  const owed = [videosOwed && plural(videosOwed, 'follow-up video'), shortsOwed && plural(shortsOwed, 'Short')].filter(Boolean).join(' and ');
  const otherGaps = planGaps.filter(gap => !(soFar && gap.counted));
  const planVerdict = !hasDueCoverage ? null : planGaps.some(gap => gap.tone === 'bad') ? { text: 'Behind plan', ...stateColors.overdue }
    : planGaps.length ? { text: 'Gaps to check', ...stateColors.due } : { text: 'On track with the plan', ...stateColors.published };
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
  const others = model.actions.filter(action => action !== lead);
  const controls = { readOnly, edits, save };

  const next = model.nextMoment;
  const days = next ? daysUntil(next.date, model.today) : null;
  // The date already says it's a release.
  const plain = (name: string) => name.replace(/\s*[-–—]\s*(album|single|EP) release$/i, '').replace(/^(?:\d{4}\s*[-–—]\s*)?(?:album|single|EP)(?:\s+release)?\s*[:–—-]\s*(?=\S)/i, '');
  const project = model.project !== `${model.artist} Campaign` && model.project !== model.artist ? model.project : null;
  const channelUrl = channel?.id && /^UC[A-Za-z0-9_-]{22}$/.test(channel.id) ? `https://www.youtube.com/channel/${channel.id}`
    : channel?.handle && /^@[A-Za-z0-9._-]+$/.test(channel.handle) ? `https://www.youtube.com/${channel.handle}` : null;
  const activity = channelActivity ? [
    channelActivity.lastUploadDaysAgo === null ? '' : channelActivity.lastUploadDaysAgo === 0 ? 'Posted today'
      : `Last posted ${exact(channelActivity.lastUploadDaysAgo)} ${channelActivity.lastUploadDaysAgo === 1 ? 'day' : 'days'} ago`,
    channelActivity.uploads30d ? `${exact(channelActivity.uploads30d)} ${channelActivity.uploads30d === 1 ? 'upload' : 'uploads'} in 30 days` : '',
  ].filter(Boolean).join(' · ') : '';
  const figure = (label: string) => model.figures.find(f => f.label.startsWith(label));
  const views = figure('Campaign views'), uploaded = figure('Campaign assets');
  const since = views?.period.match(/since (.+)$/)?.[1];
  const figures = [
    ...(views ? [{ value: views.value, label: 'Views on campaign videos', note: views.period }] : []),
    ...(uploaded ? [{ value: uploaded.value, label: 'Campaign uploads', note: `${uploaded.period}${since ? ` · since ${since}` : ''}` }] : []),
    ...(shortsFigure && !soFar?.shorts.due ? [{ value: shortsFigure.value, label: 'Shorts in the last 28 days', note: shortsAim && Number.isFinite(shortsPace) ? `${shortsPace} a week` : shortsFigure.period }] : []),
  ];

  // Said once: when setting it is the next step, the lit block has it.
  const nextItem = model.timeline.find(item => item.id === next?.id), premiere = nextItem?.premiere;
  const premiereLed = !!lead && lead.slotId === `${next?.id}-video` && (premiere?.state === 'due' || premiere?.state === 'late');
  const premiereSays = premiere && !premiereLed && nextItem ? premiereWords(premiere, plain(nextItem.title)) : null;
  // Nothing else to do next, but the campaign is behind: that's the next step.
  const catchUp = !lead && !warmUpRelease && !model.completed && !outside && !!owed;

  // The one thing this page is for.
  const follow = !!lead?.slotId.endsWith('-follow-up');
  const block = outside && !model.completed ? next ? { eye: days === 0 ? 'Out today' : next.kind === 'album' ? 'Next, the album' : 'Next release', title: plain(next.name), sign: null, why: days === 0 ? 'It’s out now.' : `Out ${fullDate(next.date)}.` }
      : { eye: 'Coming up', title: 'No dates yet', sign: null, why: 'The next release shows here once it has a date.' }
    : warmUpRelease ? { eye: 'Do this now', title: `Post 2 Shorts a week until ‘${warmUpRelease.name}’`, sign: 'wake' as const,
      why: `${channelActivity?.lastUploadDaysAgo != null ? `${exact(channelActivity.lastUploadDaysAgo)} days since the last upload. ` : ''}Fans need to be back before it lands.` }
    : lead ? { eye: lead.state === 'future' ? 'Do this next' : 'Do this now', title: actionTitle(lead), sign: follow ? 'missing' as const : null, why: lead.timingLine ?? lead.reason }
    : model.completed ? { eye: 'That’s a wrap', title: views && views.value !== '—' ? `${views.value} views` : 'Campaign finished', sign: 'good' as const,
      why: [uploaded && `${uploaded.value} uploads`, since && `since ${since}`].filter(Boolean).join(', ') + '. Still counting.' }
    : catchUp ? { eye: 'Do this now', title: model.trackingComplete ? 'Catch up on what’s missing' : 'Check what we can’t find', sign: 'missing' as const, why: `${owed[0].toUpperCase()}${owed.slice(1)} ${model.trackingComplete ? 'still to post' : 'we can’t find'}.` }
    : { eye: 'You’re up to date', title: 'Nothing due right now', sign: 'good' as const, why: next ? `Next up: ${next.name}, ${fullDate(next.date)}.` : 'No release scheduled yet.' };
  const best = biggest ? model.timeline.find(item => item.id === biggest.id) : null;
  const supports = !!lead && (follow || lead.slotId.endsWith('-video'));
  const topAssets = headlineAssets.length ? headlineAssets : supportingAssets;

  const past = model.timeline.filter(item => item.state === 'past' && item.kind !== 'now').reverse();
  const isRelease = (item: TimelineItem) => item.kind === 'single' || item.kind === 'album';
  const ahead = model.timeline.filter(item => item.state !== 'past' && item.kind !== 'now');
  const out = past.filter(isRelease), alsoPast = past.filter(item => !isRelease(item));
  const row = (item: TimelineItem) => {
    const group = expectedAssets?.[item.id], release = isRelease(item), done = item.state === 'past';
    const todo = done ? undefined : timelineUploads?.[item.id], totals = todo?.totals ?? [];
    const scenes = todo && planScenes(todo, { anchor: release ? item.date : undefined, weekly: item.kind === 'post-album',
      posted: item.phases.flatMap(phase => [...phase.uploads, ...(phase.channelUploads ?? [])]) });
    const count = (match: (format: AssetFormat) => boolean) => totals.filter(t => match(t.format)).reduce((sum, t) => sum + t.count, 0);
    const videos = count(format => FOLLOW_UP_FORMATS.includes(format)), shorts = count(format => format === 'short');
    const short = done && release && !outside && group ? shortfall(item, group, model.today) : null, lacks = short ? missingWords(short) : '';
    const missing = !!lacks;
    return <Row key={item.id} id={item.id} date={item.date} name={plain(item.title)} small={!release && !scenes} plan={!done} mini={scenes && <MiniReel scenes={scenes} />} open={item.id === next?.id && !!next}
      tip={item.id === next?.id ? 'Next' : item.state === 'today' ? 'Today' : biggest?.id === item.id ? 'Biggest so far' : undefined}
      missing={missing}
      tell={done ? lacks ? `${model.trackingComplete ? 'Missing' : 'Can’t find'}: ${lacks}` : short && short.videosDue + short.shortsDue ? '✓ Everything planned so far is up' : undefined
        : [videos && `${videos} ${videos === 1 ? 'video' : 'videos'}`, shorts && `${shorts} ${shorts === 1 ? 'Short' : 'Shorts'}`].filter(Boolean).join(' · ') || undefined}>
      <ReleaseDetail item={item} metricIds={metricIds} controls={controls} today={model.today} scenes={scenes} name={plain(item.title)}
        expected={done && release ? group?.totals : undefined} expectedGroup={done ? group : undefined} launchFormat={group?.launchFormat}
        biggest={biggest?.id === item.id ? biggest.top : undefined} outside={outside} trackingComplete={model.trackingComplete} leadSlot={lead?.slotId} />
    </Row>;
  };
  const checks = <div className="grid gap-2.5 sm:grid-cols-3">
    {model.metrics.map(metric => <Coverage key={metric.id} metric={metric} priorities={priorities} override={metric.id === 'follow-up-videos' ? followOverride : undefined} />)}
  </div>;
  const quotes = model.fan?.quotes ?? [];

  return (
    <main className="cst" style={look ? { '--lit': look.lit, '--lift': look.lift } as CSSProperties : undefined}>
      <div className="stage"><div className="in">
        {!shared && <nav aria-label="Coach navigation" className="nav">
          <a href={watcherHref}>{outside ? '← Channel Health' : '← Back to Watcher'}</a>
          {!label && <a href={campaignsHref}>All campaigns</a>}
          {!readOnly && <ShareButton artist={model.artist} line={`${model.artist}. ${block.eye}: ${block.title}`} />}
        </nav>}

        <header className="who">
          <h1 className={model.artist.length > 13 ? 'long' : undefined} style={{ '--len': Math.max(...model.artist.split(/\s+/).map(word => word.length), Math.ceil(model.artist.length / (model.artist.length > 13 ? 2 : 1))) } as CSSProperties}>{model.artist}</h1>
          {next && days !== null && days >= 0 && <a className="count" href={`#${next.id}`}>
            <b>{days === 0 ? 'Today' : exact(days)}</b>{days === 0 ? <span>{plain(next.name)} is out</span> : <span>{days === 1 ? 'day' : 'days'} to {plain(next.name)}</span>}
          </a>}
        </header>
        <p className="meta">
          {project && <strong>{project}</strong>}
          {activity && <span>{activity}</span>}
          {channelUrl && <a href={channelUrl} target="_blank" rel="noopener noreferrer">YouTube channel ↗</a>}
          {!shared && model.deepDive && <a href={model.deepDive} target="_blank" rel="noopener noreferrer">Deep dive ↗</a>}
          {!shared && model.channelHome && <a href={model.channelHome} target="_blank" rel="noopener noreferrer">Channel mock-ups ↗</a>}
        </p>

        <div className="duo">
          <section id={lead ? actionAnchor(lead.slotId) : undefined} tabIndex={-1} aria-labelledby="next-move" className={`lit ${block.sign || !picture ? 'has-sign' : 'has-gate'} ${model.completed ? 'done' : ''}`}>
            <p className="eye">{block.eye}</p>
            <h2 id="next-move">{block.title}</h2>
            <p className="why">{block.why}</p>
            {lead?.related && <a className="after" href={videoHref(lead.related.id)} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${lead.related.id}/mqdefault.jpg`} alt="" />
              <span>{lead.related.title}{lead.related.views != null && <><br />{compact(lead.related.views)} views</>}</span>
            </a>}
            {(lead || outside) && !follow && best && biggest?.top?.views != null && <p className="far">Biggest so far: {best.title}, {/^[aeiou]/i.test(biggest.top.format) ? 'an' : 'a'} {biggest.top.format.toLowerCase()} with {compact(biggest.top.views)} views.</p>}
            {supports && followUpReference && <details>
              <summary>{follow ? `Why ${followUpReference.format.toLowerCase()}?` : `No music video? Lead with ${/^[aeiou]/i.test(followUpReference.format) ? 'an' : 'a'} ${followUpReference.format.toLowerCase()}`}</summary>
              <p>It’s this channel’s strongest second format: {compact(followUpReference.median)} median lifetime views across {followUpReference.count} uploads. <a href={videoHref(followUpReference.example.id)} target="_blank" rel="noopener noreferrer">See one ↗</a></p>
            </details>}
            {lead ? <LitControls action={lead} controls={controls} planHref="#plan" />
              : catchUp ? <div className="do"><a className="go" href="#campaign-health">See what’s missing</a></div>
              : (warmUpRelease ?? next) && <div className="do"><a className="go" href={`#${(warmUpRelease ?? next)!.id}`}>See the plan</a></div>}
            {block.sign || !picture ? <Sign name={block.sign ?? 'good'} /> : <Gate src={picture} />}
          </section>

          {!model.completed && topAssets.length > 0 && <section className="make" aria-labelledby="make">
            <h2 id="make">{outside ? 'What’s planned' : 'What to make'}</h2>
            {scheduleScope?.start && scheduleScope.end && <p>{shortDate(scheduleScope.start)} to {fullDate(scheduleScope.end)}</p>}
            <dl>{topAssets.map(({ format, count }) => <div key={format}>
              <dt>{ASSET_FORMATS[format][count === 1 ? 'single' : 'plural']}{format === 'short' && scheduleScope ? <small>{scheduleScope.shortsPerWeek} a week</small> : null}</dt><dd>{exact(count)}</dd>
            </div>)}</dl>
          </section>}
        </div>
        {(premiereSays || (owed && !model.completed && !catchUp)) && <div className="flags">
        {owed && !model.completed && !catchUp && <a className="owed" href="#campaign-health"><b>{model.trackingComplete ? 'Behind plan' : 'Worth checking'}</b><span>{owed} {model.trackingComplete ? 'still to post' : 'we can’t find'}</span></a>}
        {premiereSays && premiere && <a className={`owed ${premiere.state === 'set' ? 'ok' : premiere.state === 'prepare' ? '' : 'hot'}`} href={`#${next!.id}`}><b>{premiere.state === 'set' && <span aria-hidden="true">✓ </span>}{premiereSays.head}</b><span>{premiereSays.line}</span></a>}
        </div>}
        {others.length > 0 && <ul className="then">{others.map(action => <li key={action.slotId} id={actionAnchor(action.slotId)} tabIndex={-1}>
          <b>Then</b><a href={`#${slotAnchor(action.slotId)}`}>{actionTitle(action)}</a>
        </li>)}</ul>}

        {ask && !readOnly && <AskBar slug={slug} artist={model.artist} ideas={askIdeas(model)} market={market} />}

        <Strip start={scheduleScope?.start ?? undefined} end={scheduleScope?.end ?? undefined} today={model.today} uploads={model.assets}
          marks={model.timeline.filter(isRelease).map(item => ({ id: item.id, name: plain(item.title), date: item.date, next: item.id === next?.id }))} />
      </div></div>

      <div className="in">
        {((!model.completed && hasPerformance) || hasDueCoverage || planGaps.length > 0) && <section className="part" aria-labelledby="campaign-health">
          <header><h2 id="campaign-health">{model.completed ? 'Worth checking' : 'How it’s going'}</h2>{planVerdict && <Badge fg={planVerdict.fg} bg={planVerdict.bg}>{planVerdict.text}</Badge>}</header>
          {soFar && <TallyBoard extra={followSeen > followGot ? `${plural(followSeen - followGot, 'other video')} went up instead.` : ''} so={soFar} sure={model.trackingComplete} name={plain} pace={shortsAim && Number.isFinite(shortsPace) && !model.completed ? `${shortsPace} a week lately. The plan is ${shortsAim}.` : ''} />}
          {otherGaps.length > 0 && <ul className="gaps">{otherGaps.map(gap => <li key={gap.text}>
            <span>{gap.text[0].toUpperCase() + gap.text.slice(1)}</span>
            {gap.links.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
          </li>)}</ul>}
          {hasPerformance && !model.completed && <div className="nums">{figures.map(f => <p key={f.label} className="m-0"><span className="big">{f.value}</span><strong>{f.label}</strong><small>{f.note}</small></p>)}</div>}
          {!!model.metrics.length && hasDueCoverage && <FoldAway id="release-checks" className="mt-6" show="Show release checks" hide="Hide release checks">{checks}</FoldAway>}
        </section>}

        {ahead.length > 0 && <section id="plan" className="part" aria-labelledby="plan-heading">
          <header><h2 id="plan-heading">The plan</h2></header>
          <div className="rows">{ahead.map(row)}</div>
        </section>}
        {(out.length > 0 || alsoPast.length > 0) && <section className="part" aria-labelledby="out-heading">
          <header><h2 id="out-heading">Already out</h2></header>
          {out.length > 0 && <div className="rows">{out.map(row)}</div>}
          {alsoPast.length > 0 && <FoldAway id="also-past" className="mt-5" show={`Show ${alsoPast.length} other ${alsoPast.length === 1 ? 'date' : 'dates'}`} hide="Hide other dates"><div className="rows">{alsoPast.map(row)}</div></FoldAway>}
        </section>}
      </div>

      {(quotes.length > 0 || model.leading) && <section className="fans" aria-label="Fans and the biggest video"><div className="in">
        {quotes.length > 0 && model.fan && <div>
          <h2>What fans are saying</h2>
          {quotes.map(q => <blockquote key={q.videoId + q.text}><p className="big">“{q.text}”</p>
            <a href={videoHref(q.videoId)} target="_blank" rel="noopener noreferrer">{q.source ?? 'See the video'} · {compact(q.likes)} likes ↗</a></blockquote>)}
          <p className="note">{model.fan.tone}{model.fan.theme && `, mostly about ${model.fan.theme.toLowerCase()}`}. From {exact(model.fan.comments)} comments on {model.fan.assets} campaign {model.fan.assets === 1 ? 'video' : 'videos'}, read {fullDate(model.fan.date)}.</p>
        </div>}
        {model.leading && <a className={`top ${quotes.length ? '' : 'solo'}`} href={videoHref(model.leading.id)} target="_blank" rel="noopener noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${model.leading.id}/hqdefault.jpg`} alt="" loading="lazy" />
          <span className="say">{!quotes.length && model.leading.views != null && <span className="big">{compact(model.leading.views)} views</span>}<b>{model.leading.title}</b>Most viewed in the campaign{quotes.length > 0 && model.leading.views != null ? `, ${compact(model.leading.views)} lifetime views` : ''} ↗</span>
        </a>}
      </div></section>}

      <div className="in rest">
        {model.launch && <p className="m-0 mb-4 text-bodyLg text-secondary">
          <a className={linkStyle} href={videoHref(model.launch.upload.id)} target="_blank" rel="noopener noreferrer">{model.launch.upload.title}</a> is <strong className="text-ink">{model.launch.comparison.changePct > 0 ? '+' : ''}{model.launch.comparison.changePct}%</strong> against {model.launch.comparison.priorTrack} at the same age, day {model.launch.comparison.ageDays}{model.launch.comparison.partial ? ' (still counting)' : ''}: {compact(model.launch.comparison.currentViews)} views against {compact(model.launch.comparison.priorViews)}.
        </p>}
        {!!model.assets.length && <FoldAway id="asset-library" show={`Every campaign upload · ${model.assets.length}`} hide="Hide campaign uploads"><MediaStrip uploads={model.assets} limit={12} /></FoldAway>}
        {!!model.historical.length && !shared && <FoldAway id="earlier-uploads" show="Uploads from before the campaign" hide="Hide earlier uploads"><MediaStrip uploads={model.historical} limit={6} /></FoldAway>}
        {channelActivity?.snapshotDate && <p className="m-0 mt-3 text-meta text-secondary">YouTube figures read {fullDate(channelActivity.snapshotDate)}.</p>}
        {!readOnly && !shared && timelineEditor}
      </div>
    </main>
  );
}
