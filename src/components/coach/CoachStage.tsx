'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { fullDate, shortDate, type LandingAction, type UploadRef } from '@/lib/coach/landingModel';
import type { PlanControls } from './CoachLanding';

/* The parts of a campaign page people remember: the signs, the lit block, the strip and the rows. Styles are in coach.css. */

const step = (i: number) => ({ '--n': i }) as CSSProperties;
export type SignName = 'missing' | 'wake' | 'good';
/** Striped signs shared with the deep dive tool: one hasn't turned up, everything at once, each one beats the last. */
export function Sign({ name }: { name: SignName }) {
  return <svg className={`sign ${name === 'good' ? '' : 'float'}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true" strokeWidth="7">
    {name === 'missing' ? Array.from({ length: 9 }, (_, i) => i === 5
      ? <circle key={i} style={step(3)} cx={86} cy={50} r={12.5} strokeWidth={3} />
      : <circle key={i} className="f" style={step(i % 3 + Math.floor(i / 3))} cx={14 + 36 * (i % 3)} cy={14 + 36 * Math.floor(i / 3)} r={14} />)
      : name === 'good' ? [72, 54, 36, 18, 0].map((y, i) => <path key={y} className="f" style={step(i)} d={`M${i * 22} 100V${y + 6}a6 6 0 0 1 12 0V100z`} />)
        : <><circle className="f" style={step(0)} cx={50} cy={50} r={8} />{Array.from({ length: 20 }, (_, i) => <path key={i} className="f" style={step(1 + i % 2)} transform={`rotate(${i * 18} 50 50)`}
          d={`M48.6 ${i % 2 ? 34 : 36}L45.6 ${i % 2 ? 12 : 0}h8.8L51.4 ${i % 2 ? 34 : 36}z`} />)}</>}
  </svg>;
}
/** The artist's picture in a doorway, with the stripes going out from it. */
export function Gate({ src }: { src: string }) {
  return <span className="gate" aria-hidden="true">
    <svg viewBox="0 0 200 150" strokeWidth="8">{[60, 76, 92].map((r, i) => <path key={r} style={step(i)} d={`M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150`} />)}</svg>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt="" referrerPolicy="no-referrer" />
  </span>;
}

/** Links to something folded away open it first. */
export function useReveal(ref: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1)), box = ref.current;
      const target = id ? document.getElementById(id) : null;
      if (!box || !target || !box.contains(target)) return;
      box.open = true;
      window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    };
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest('a[href^="#"]')) window.setTimeout(reveal, 0);
    };
    reveal();
    window.addEventListener('hashchange', reveal);
    document.addEventListener('click', onClick);
    return () => { window.removeEventListener('hashchange', reveal); document.removeEventListener('click', onClick); };
  }, [ref]);
}

/** One release per line. Open it for the detail. */
export function Row({ id, date, name, tip, tell, missing = false, small = false, plan = false, mini, open = false, children }: {
  id: string; date: string; name: string; tip?: string; tell?: string; missing?: boolean; small?: boolean; open?: boolean; children?: ReactNode;
  /** Still to come: the date leads, and `mini` shows what there is to make. */ plan?: boolean; mini?: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useReveal(ref);
  return <details ref={ref} id={id} className={`row ${small ? 'small' : ''} ${plan ? 'ahead' : ''}`} open={open || undefined}>
    <summary>
      <time dateTime={date} title={fullDate(date)}>{plan ? shortDate(date).split(' ').map((part, i) => i ? <small key={i}> {part}</small> : <b key={i}>{part}</b>) : shortDate(date)}</time>
      <span className="name">{name}{tip && <span className="tip">{tip}</span>}</span>
      <span className={`tell ${missing ? 'miss' : ''}`}>{mini}{tell}</span>
      <span className="plus" aria-hidden="true" />
    </summary>
    <div className="body">{children}</div>
  </details>;
}

/** The buttons on the lit block: put it in the plan, change the date, see it in the plan. */
export function LitControls({ action, controls, planHref }: { action: LandingAction; controls: PlanControls; planHref?: string }) {
  const [editing, setEditing] = useState(false);
  const edit = controls.edits[action.id];
  const inPlan = edit?.patch.status ? edit.patch.status === 'planned' : action.inPlan;
  const date = edit?.patch.targetDate ?? action.targetDate;
  return <div className="do">
    {!controls.readOnly && action.canPlan && <button type="button" className="go" disabled={edit?.saving} aria-pressed={inPlan}
      onClick={() => void controls.save(action, { status: inPlan ? 'suggested' : 'planned' })}>
      {edit?.saving ? 'Saving…' : inPlan ? '✓ In the plan' : 'Add to plan'}
    </button>}
    {!controls.readOnly && action.canPlan && inPlan && (editing ? <form className="flex flex-wrap items-center gap-2" onSubmit={async event => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get('date'));
      if (!value) return;
      setEditing(false);
      await controls.save(action, { targetDate: value });
    }}>
      <input autoFocus aria-label="Target date" name="date" type="date" required defaultValue={date} />
      <button type="submit" className="txt">Save</button><button type="button" className="txt" onClick={() => setEditing(false)}>Cancel</button>
    </form> : <button type="button" className="txt" onClick={() => setEditing(true)}>Aiming for {shortDate(date)}</button>)}
    {controls.readOnly && inPlan && <span>In the plan, aiming for {shortDate(date)}</span>}
    {planHref && <a href={planHref}>See the plan</a>}
    {action.videoId && <a href={`https://www.youtube.com/watch?v=${action.videoId}`} target="_blank" rel="noopener noreferrer">Linked video ↗</a>}
    {action.file?.href && <a href={action.file.href} target="_blank" rel="noopener noreferrer">Team file ↗</a>}
    {edit?.error && <span role="alert">That didn’t save. Try again.</span>}
  </div>;
}

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso.slice(0, 10));
export type Mark = { id: string; name: string; date: string; next?: boolean };
/** The whole campaign on one line: a tick for every day, tall for a video, short for a Short, lit for a release. */
export function Strip({ start, end, today, uploads, marks }: { start?: string; end?: string; today: string; uploads: UploadRef[]; marks: Mark[] }) {
  const dates = [start, end, ...uploads.map(u => u.publishedAt), ...marks.map(m => m.date)].filter((d): d is string => !!d).map(at);
  if (dates.length < 2) return null;
  const now = at(today), last = Math.max(...dates), first = Math.min(...dates, ...(now < last ? [now] : []));
  const days = Math.round((last - first) / DAY) + 1;
  if (days < 7 || days > 800) return null;
  const nth = (iso: string) => Math.round((at(iso) - first) / DAY), n = Math.round((now - first) / DAY);
  const byDay = new Map<number, UploadRef[]>();
  for (const u of uploads) byDay.set(nth(u.publishedAt), [...(byDay.get(nth(u.publishedAt)) ?? []), u]);
  const releases = new Map(marks.map(m => [nth(m.date), m] as const));
  // Names go in only where there's room, and the next release gets first pick.
  const shown: { left: number; mark: Mark }[] = [];
  const place = (left: number, mark: Mark) => { if (shown.every(s => Math.abs(s.left - left) > 7)) shown.push({ left, mark }); };
  const next = marks.find(m => m.next);
  if (next) place(nth(next.date) / days * 100, next);
  for (const m of marks) if (m !== next) place(nth(m.date) / days * 100, m);
  // Each name gets the space up to the next one. Right at the end there is none, so it reads backwards instead.
  const spots = [...shown].sort((a, b) => a.left - b.left).map((s, i, all) => {
    const flip = s.left > 93, room = flip ? s.left - (all[i - 1]?.left ?? 0) - 8 : (all[i + 1]?.left ?? 100) - s.left - 1;
    return { ...s, flip, room };
  });
  const now100 = n / days * 100;
  return <div className="strip">
    <p className="now">{n >= 0 && n < days && <span className={now100 > 90 ? 'end' : ''} style={{ left: `${now100}%` }}>Today</span>}</p>
    <svg viewBox={`0 0 ${days} 46`} preserveAspectRatio="none" role="img" aria-label={`${uploads.length} uploads and ${marks.length} releases between ${fullDate(new Date(first).toISOString())} and ${fullDate(new Date(last).toISOString())}`}>
      {Array.from({ length: days }, (_, i) => {
        const up = byDay.get(i), out = releases.get(i), tall = up?.some(u => u.shape === 'long');
        const h = i === n || out ? 46 : tall ? 34 : up ? 20 : 6;
        const tick = <rect x={i + 0.16} y={46 - h} width={0.68} height={h} fill={out ? 'var(--lit)' : i === n ? '#fff' : up ? 'var(--cream)' : i < n ? '#ffffff52' : '#ffffff2b'}>
          <title>{[shortDate(new Date(first + i * DAY).toISOString()), i === n && 'Today', out?.name, ...(up ?? []).map(u => u.title)].filter(Boolean).join(' · ')}</title>
        </rect>;
        return out ? <a key={i} href={`#${out.id}`}>{tick}</a> : up?.length === 1 ? <a key={i} href={`https://www.youtube.com/watch?v=${up[0].id}`} target="_blank" rel="noopener noreferrer">{tick}</a> : <g key={i}>{tick}</g>;
      })}
    </svg>
    <div className="names">{spots.map(({ left, mark, flip, room }) => {
      return <a key={mark.id} href={`#${mark.id}`} title={mark.name} style={{ left: `${left}%`, '--room': `${room}%` } as CSSProperties} className={`${flip ? 'end' : ''} ${left > 55 ? 'late' : ''} ${mark.next ? '' : 'minor'}`}><b>{mark.name}</b><small>{shortDate(mark.date)}</small></a>;
    })}</div>
    <p className="key">One tick a day. {uploads.length > 0 ? 'Tall is a video, short is a Short, colour is a release.' : 'Colour is a release.'}</p>
  </div>;
}

/** Sends the clean version: the plan without our menus or anything that can change it. */
export function ShareButton({ artist, line }: { artist: string; line: string }) {
  const [said, setSaid] = useState('');
  return <button type="button" className="share" onClick={async () => {
    const url = new URL(window.location.href);
    url.hash = ''; url.searchParams.set('share', '1');
    try {
      if (navigator.share && window.matchMedia('(pointer:coarse)').matches) return void await navigator.share({ title: `${artist} on YouTube`, text: line, url: url.href });
      await navigator.clipboard.writeText(`${line}\n${url.href}`);
      setSaid('Link copied');
    } catch (error) { if ((error as Error).name !== 'AbortError') setSaid('Couldn’t copy it. Try again.'); }
    window.setTimeout(() => setSaid(''), 2600);
  }}><span aria-live="polite">{said || 'Share this plan'}</span></button>;
}

export const daysUntil = (date: string, today: string) => Math.round((at(date) - at(today)) / DAY);
