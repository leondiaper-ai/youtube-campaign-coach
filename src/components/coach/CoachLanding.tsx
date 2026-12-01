'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Badge, Card, Eyebrow, Kpi } from '@/components/ui';
import { color } from '@/lib/design/tokens';
import { getLabelWorkspace } from '@/lib/labels';
import {
  actionAnchor, compact, exact, fullDate, PHASE_LABEL, SLOT_LABEL, slotAnchor,
  type CoverageMetric, type LandingAction, type LandingModel, type SlotState, type TimelineItem, type UploadRef,
} from '@/lib/coach/landingModel';

const linkStyle = 'font-semibold text-electric underline decoration-electric/30 underline-offset-2 hover:decoration-electric';
const targetStyle = 'scroll-mt-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-electric target:ring-2 target:ring-electric target:ring-offset-2';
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
      <span className={`block min-w-0 ${inline ? '' : 'mt-1.5'}`}>
        <span className="block line-clamp-2 break-words text-micro font-bold leading-snug" title={upload.title}>{upload.title}</span>
        <span className="block text-[11px] leading-snug text-secondary mt-1">
          {upload.format} · <time dateTime={upload.publishedAt.slice(0, 10)}>{fullDate(upload.publishedAt)}</time>
          <span className="block tabular-nums font-semibold text-ink" title={upload.views == null ? undefined : `${exact(upload.views)} lifetime views`}>
            {upload.views == null ? 'Views unavailable' : `${compact(upload.views)} views`}
          </span>
        </span>
      </span>
    </a>
  );
}

function MediaStrip({ uploads, limit = 4 }: { uploads: UploadRef[]; limit?: number }) {
  const [expanded, setExpanded] = useState(false);
  if (!uploads.length) return null;
  return (
    <div>
      <ul className="flex flex-wrap gap-x-3 gap-y-4 list-none m-0 p-0 items-start">
        {(expanded ? uploads : uploads.slice(0, limit)).map(upload => (
          <li key={upload.id} className={upload.shape === 'short' ? 'w-[82px] sm:w-[92px] min-w-0' : 'w-[165px] sm:w-[210px] min-w-0 max-w-full'}>
            <MediaCard upload={upload} />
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
type PlanControls = { readOnly: boolean; edits: Record<string, PlanEdit>; save: (action: LandingAction, patch: PlanPatch) => Promise<void> };

function ActionDetails({ action, controls, metricId, priority, timeline = false }: {
  action: LandingAction; controls: PlanControls; metricId?: string; priority?: boolean; timeline?: boolean;
}) {
  const override = controls.edits[action.id];
  const inPlan = override?.patch.status ? override.patch.status === 'planned' : action.inPlan;
  const date = override?.patch.targetDate ?? action.targetDate;
  const state = inPlan ? 'planned' : override?.patch.status === 'suggested' ? action.unplannedState : action.state;
  const [editing, setEditing] = useState(false);
  const Heading = timeline ? 'h5' : 'h3';

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
        <Badge {...stateColors[state]}>{SLOT_LABEL[state]}</Badge>
        <span className="text-micro font-medium text-secondary">{action.window}</span>
      </div>
      <Heading className="font-extrabold text-[17px] text-ink leading-snug m-0">{action.label}</Heading>
      <p className="mt-1.5 mb-0 text-meta leading-relaxed text-secondary">{action.reason}</p>
      {!timeline && action.related && <div className="mt-3 rounded-control border border-line bg-page p-2"><MediaCard upload={action.related} inline /></div>}
      {action.videoId && <a href={videoHref(action.videoId)} target="_blank" rel="noopener noreferrer" className={`block mt-2 text-micro ${linkStyle}`}>Open team-linked video ↗</a>}
      {action.file && (
        <p className="my-2 break-words text-micro text-secondary">
          Team file available · {action.file.href ? <a href={action.file.href} target="_blank" rel="noopener noreferrer" className={linkStyle}>{action.file.name}</a> : action.file.name}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-3 text-micro">
        {!controls.readOnly && action.canPlan && (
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
        {timeline && priority && <a href={`#${actionAnchor(action.slotId)}`} className={linkStyle}>Priority action ↑</a>}
        {!timeline && <a href={`#${slotAnchor(action.slotId)}`} className={linkStyle}>Timeline slot ↓</a>}
        {metricId && <a href={`#health-${metricId}`} className={linkStyle}>Campaign health ↑</a>}
      </div>
      {override?.error && <p className="text-negative mt-2 mb-0 text-micro" role="alert">Couldn’t save the plan. Try again.</p>}
      <details className="mt-3 border-t border-line pt-2.5">
        <summary className={`cursor-pointer w-fit text-micro ${linkStyle}`}>Why this?</summary>
        <div className="mt-2 space-y-2 text-micro leading-relaxed text-secondary">
          {action.evidence.map(item => <p key={item.heading} className="m-0">
            <strong className="text-ink">{item.heading}.</strong> {item.body}{item.href && <> <a href={item.href} target="_blank" rel="noopener noreferrer" className={linkStyle}>YouTube’s guide ↗</a></>}
          </p>)}
        </div>
      </details>
    </>
  );
}

function Coverage({ metric, priorities }: { metric: CoverageMetric; priorities: Set<string> }) {
  const progress = metric.due.target ? metric.due.observed / metric.due.target * 100 : 0;
  return (
    <div id={`health-${metric.id}`} tabIndex={-1} className={`rounded-control border border-line bg-page p-3 sm:p-4 ${targetStyle}`}>
      <h3 className="text-meta font-bold m-0 text-ink">{metric.label}</h3>
      <p className="text-[23px] leading-tight font-black tabular-nums m-0 mt-1">
        {metric.due.observed}{metric.due.target > 0 && <span className="text-secondary font-normal text-[17px]">/{metric.due.target}</span>}
        <span className="font-medium text-micro text-secondary ml-2"> due to date</span>
      </p>
      <div aria-hidden className="h-1 my-2 rounded bg-line overflow-hidden">
        <div className="h-full rounded bg-positive" style={{ width: `${progress}%` }} />
      </div>
      <p className="text-micro text-secondary m-0">Full campaign guide <strong>{metric.full.observed}/{metric.full.target}</strong></p>
      <p className={`text-micro m-0 mt-1 font-semibold ${metric.review.length ? 'text-[#814D14]' : 'text-secondary'}`}>
        {metric.review.length ? `${metric.review.length} to review${metric.unverified ? ` · ${metric.unverified} with unverified coverage` : ''}`
          : metric.pending ? `${metric.pending} awaiting publication evidence` : metric.due.target ? 'Covered to date' : 'Not due yet'}
      </p>
      {metric.observedNote && <p className="text-micro text-secondary m-0 mt-1">{metric.observedNote}</p>}
      {metric.review.length > 0 && <ul className="flex flex-wrap gap-x-2 gap-y-1 list-none p-0 m-0 mt-2 text-micro">
        {metric.review.map(action => <li key={action.slotId}>
          <a className={linkStyle} href={`#${priorities.has(action.slotId) ? actionAnchor(action.slotId) : slotAnchor(action.slotId)}`}
            aria-label={`Review ${action.context} · ${metric.label}`}>{action.context} ↘</a>
        </li>)}
      </ul>}
    </div>
  );
}

function TimelineEntry({ item, priorities, metricIds, controls }: {
  item: TimelineItem; priorities: Set<string>; metricIds: Map<string, string>; controls: PlanControls;
}) {
  const isNow = item.kind === 'now';
  const hasCompactSlots = item.phases.length > 0 && item.kind === 'single';
  const label = item.state === 'upcoming' ? 'Upcoming' : item.state === 'today' ? 'Today' : item.kind === 'uploads' ? 'Published uploads'
    : item.phases.some(phase => phase.uploads.length) ? 'Published evidence' : 'Past date';
  return (
    <li className="relative mb-3 min-w-0">
      <span aria-hidden className={`absolute -left-[21px] top-5 rounded-full border-2 w-3 h-3 ${isNow ? 'bg-signal border-signal' : item.state === 'upcoming' ? 'bg-surface border-line-strong' : 'bg-positive border-positive'}`} />
      <article id={item.id} tabIndex={-1} className={`rounded-card border p-3 sm:p-4 bg-surface ${isNow ? 'border-[#DA674A] bg-[#FFF7F2]' : 'border-line shadow-card'} ${targetStyle}`}>
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <time dateTime={item.date} className="text-micro font-bold text-secondary">{fullDate(item.date)}{item.end && item.end !== item.date ? ` – ${fullDate(item.end)}` : ''}</time>
          <h3 className="text-[19px] sm:text-[21px] leading-snug font-black text-ink m-0">{item.title}</h3>
          {isNow ? item.phases[0] && <Badge fg="#8F331C" bg={color.signalSoft}>{item.phases[0].label ?? PHASE_LABEL[item.phases[0].phase]}</Badge>
            : <Badge {...stateColors[item.state === 'past' ? 'not-applicable' : item.state === 'today' ? 'due' : 'future']}>{label}</Badge>}
        </header>
        {item.note && <p className="text-meta font-medium text-secondary m-0 mt-1">{item.note}</p>}
        {isNow && item.phases[0] && <p className="text-micro text-secondary m-0 mt-1.5">{item.phases[0].guidance}</p>}
        {!isNow && !!item.phases.length && (
          <div className={`mt-3 grid gap-2.5 ${hasCompactSlots ? 'lg:grid-cols-2' : ''}`}>
            {item.phases.map((phase, index) => (
              <section key={phase.phase + index} aria-label={phase.label ?? PHASE_LABEL[phase.phase]} className="min-w-0 rounded-control bg-page/70 border border-line px-3 py-2.5">
                <h4 className="m-0 font-bold text-meta text-ink">{phase.label ?? PHASE_LABEL[phase.phase]}</h4>
                <p className="m-0 mt-0.5 mb-2 text-micro text-secondary">{phase.guidance}</p>
                {phase.note && <p className="text-micro text-secondary m-0"><Badge {...stateColors[phase.note.state]}>{SLOT_LABEL[phase.note.state]}</Badge> {phase.note.label}</p>}
                <MediaStrip uploads={phase.uploads} limit={phase.action ? 2 : 4} />
                {phase.action && (
                  <div id={slotAnchor(phase.action.slotId)} tabIndex={-1}
                    className={`flex gap-2.5 rounded-control border-2 border-dashed p-3 ${phase.uploads.length ? 'mt-3' : ''} ${['due','unverified','overdue'].includes(phase.action.state) ? 'bg-[#FFFAF2] border-[#D8AA71]' : 'bg-white border-line-strong'} ${targetStyle}`}>
                    <span aria-hidden className="w-7 h-6 shrink-0 rounded border border-current grid place-items-center text-[#8C6645] text-micro">+</span>
                    <div className="min-w-0 flex-1">
                      <ActionDetails action={phase.action} controls={controls} timeline priority={priorities.has(phase.action.slotId)} metricId={metricIds.get(phase.action.slotId)} />
                    </div>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </article>
    </li>
  );
}

export default function CoachLanding({ model, slug, timelineEditor, readOnly = false, market }: {
  model: LandingModel; slug: string; timelineEditor?: ReactNode; readOnly?: boolean; market?: string;
}) {
  const router = useRouter();
  const label = getLabelWorkspace(market);
  const regionalQuery = market && market !== 'uk' ? `?market=${encodeURIComponent(market)}` : '';
  const watcherHref = label ? `/labels/${label.slug}` : readOnly ? '/youtube-uk' : `/growth${regionalQuery}`;
  const campaignsHref = readOnly ? '/youtube-uk/coach' : `/coach${regionalQuery}`;
  const priorities = new Set(model.actions.map(action => action.slotId));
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
  const controls = { readOnly, edits, save };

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
        </div>
        {model.nextMoment && <a href={`#${model.nextMoment.id}`} className="block rounded-control border border-line bg-surface px-3.5 py-2 no-underline hover:border-electric">
          <span className="block text-micro text-secondary">Next {model.nextMoment.kind ?? 'release'} · {fullDate(model.nextMoment.date)}</span>
          <strong className="block text-body font-extrabold text-ink">{model.nextMoment.name} <span className="text-electric" aria-hidden>↘</span></strong>
        </a>}
      </header>

      <section aria-labelledby="campaign-health">
        <Card pad={false}>
          <div className="px-4 sm:px-5 pt-4 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="campaign-health" className="text-[22px] font-black m-0">Campaign health</h2>
              <Badge {...stateColors[model.completed ? 'published' : model.health.includes('review') || model.health.includes('verify') ? 'unverified' : 'future']}>{model.health}</Badge>
            </div>
            <p className="text-meta text-secondary m-0 mt-1">{model.healthDetail}</p>
          </div>
          {model.channel && <div className="border-t border-line-faint px-4 sm:px-5 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="m-0 text-body font-extrabold">Channel snapshot</h3>
              {model.channel.observedAt && <span className="text-micro text-secondary">Watcher · {fullDate(model.channel.observedAt)}</span>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
              {model.channel.figures.map(figure => <Kpi key={figure.label} {...figure} periodClassName="text-secondary" />)}
            </div>
            {model.channel.growth.length > 0 && <div className="mt-3 border-t border-line-faint pt-2 text-micro">
              <strong>Whole-channel change</strong>
              <ul className="m-0 mt-1 flex flex-wrap gap-x-5 gap-y-1 list-none p-0 text-secondary">
                {model.channel.growth.map(metric => <li key={metric}>{metric}</li>)}
              </ul>
            </div>}
          </div>}
          {model.campaignStartsOn && <p className="m-0 border-t border-line-faint px-4 sm:px-5 py-2.5 text-meta text-secondary">
            Campaign tracking starts {fullDate(model.campaignStartsOn)}.
          </p>}
          {!model.campaignStartsOn && model.figures.length > 0 && <div className="border-y border-line-faint grid grid-cols-2 sm:grid-cols-3">
            {model.figures.map(figure => <div key={figure.label} className="min-w-0 border-line-faint sm:border-r last:border-r-0 px-4 sm:px-5 py-3"><Kpi {...figure} periodClassName="text-secondary" /></div>)}
          </div>}
          {!!model.metrics.length && <div className="px-4 sm:px-5 pt-3.5 pb-4">
            <div className="mb-2.5 flex flex-wrap justify-between items-center gap-2">
              <h3 className="m-0 text-body font-extrabold">Release support</h3>
              <a href="#campaign-now" className={`text-micro ${linkStyle}`}>Jump to today ↓</a>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {model.metrics.map(metric => <Coverage key={metric.id} metric={metric} priorities={priorities} />)}
            </div>
            <details className="mt-3 text-micro text-secondary">
              <summary className="cursor-pointer font-semibold text-ink">How the guide and coverage work</summary>
              <p className="m-0 mt-2">The guide shows where a main video, one useful follow-up or song-associated Shorts could support each single. The full view includes future releases. Due to date counts launches that have arrived and follow-up windows that have opened. Use the guide to plan around your dates and capacity. Shorts count by song association. Related-video links are checked in Studio.</p>
            </details>
          </div>}
          <p className="m-0 border-t border-line-faint px-4 sm:px-5 py-2.5 text-micro text-secondary">{model.coverage}</p>
        </Card>
      </section>

      {!model.completed && <section className="mt-6" aria-labelledby="do-next">
        <h2 id="do-next" className="text-[22px] font-black m-0 mb-2.5">Do next</h2>
        {model.actions.length ? <ol className="grid gap-3 md:grid-cols-2 list-none p-0 m-0">
          {model.actions.map(action => <li key={action.slotId} id={actionAnchor(action.slotId)} tabIndex={-1} className={`rounded-card min-w-0 ${targetStyle}`}>
            <Card className="h-full">
              <Eyebrow className="mb-2">{action.context}</Eyebrow>
              <ActionDetails action={action} controls={controls} metricId={metricIds.get(action.slotId)} />
            </Card>
          </li>)}
        </ol> : <p className="text-meta text-secondary m-0">No action needs attention now. The timeline shows the next planning window.</p>}
      </section>}

      <section className="mt-7" aria-labelledby="timeline-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
          <h2 id="timeline-heading" className="text-[22px] font-black m-0">{model.completed ? 'Release history' : 'Campaign timeline'}</h2>
          <a href="#campaign-now" className={`text-micro ${linkStyle}`}>You are here ↓</a>
        </div>
        <ol className="relative list-none m-0 p-0 pl-6 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-[2px] before:bg-line">
          {model.timeline.map(item => <TimelineEntry key={item.id} item={item} priorities={priorities} metricIds={metricIds} controls={controls} />)}
        </ol>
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
        <p className="text-meta text-secondary my-2">Published before the campaign window.</p>
        <MediaStrip uploads={model.historical} limit={6} />
      </details>}
      {model.deepDive && <p className="mt-4 text-micro"><a href={model.deepDive} className={linkStyle}>Artist deep dive ↗</a></p>}
      {!readOnly && timelineEditor}
    </main>
  );
}
