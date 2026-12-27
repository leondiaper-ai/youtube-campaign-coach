import type { RecentUpload } from '../artists';
import { shortDate, type LandingAction, type LandingModel, type Premiere, type TimelineItem } from './landingModel';
import { focusTrackName, isPlaceholderName, trackMention, trackName } from './roadmap';

/*
 * Is the Premiere set for what's coming? A Premiere's page is public the moment it's scheduled, so the channel tells us.
 * An ordinary scheduled upload is private and we can't see it. Get it ready two weeks out, set it a week out (our advice),
 * and never later than the day before: YouTube asks for 24 hours, support.google.com/youtube/answer/12356784.
 */
const DAY = 86_400_000;
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const gap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
/** The Planner only suggests a Premiere above this, because it needs people there to watch. */
export const PREMIERE_SUBS = 25_000;
const NOT_THE_VIDEO = /\b(?:trailer|teaser|live\s?stream|listening party|after\s?party)\b/i;

const london = (at: string) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(at)).map(part => [part.type, part.value]));
  const hour = Number(parts.hour), date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, label: `${parts.weekday} ${shortDate(date)}, ${hour % 12 || 12}${parts.minute === '00' ? '' : `:${parts.minute}`}${hour < 12 ? 'am' : 'pm'} UK time` };
};
const namesOf = (item: TimelineItem) => (item.kind === 'album' ? [focusTrackName(item.title), trackName(item.title)] : [item.title])
  .filter((name): name is string => !!name && !isPlaceholderName(name));

/** Scheduled and still to come. A cached one whose time has passed isn't waiting any more. */
export const waiting = (uploads: RecentUpload[], now: number) => uploads.filter(u =>
  u.live === 'upcoming' && !!u.scheduledStart && Date.parse(u.scheduledStart) > now && !NOT_THE_VIDEO.test(u.title));

export function premiereFor(item: TimelineItem, { uploads, others = [], today, now, sure, subs, checked }: {
  uploads: RecentUpload[]; /** The campaign's other releases, so one song's Premiere isn't taken for another's. */ others?: TimelineItem[];
  today: string; now: number; sure: boolean; subs?: number | null; checked?: string | null;
}): Premiere | undefined {
  if (item.state !== 'upcoming' || (item.kind !== 'single' && item.kind !== 'album')) return undefined;
  const near = waiting(uploads, now).map(u => ({ u, off: gap(item.date, london(u.scheduledStart!).date) }));
  const mentions = (title: string, release: TimelineItem) => namesOf(release).some(name => trackMention(title, name));
  const named = near.filter(({ u, off }) => off >= -21 && off <= 28 && mentions(u.title, item)).sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  // Not named after the song, but the only video premiering that day. No length means it's a stream.
  const sameDay = near.filter(({ u, off }) => Math.abs(off) <= 1 && u.durationSec > 60 && !others.some(other => other.id !== item.id && mentions(u.title, other)));
  const found = named[0] ?? (sameDay.length === 1 ? sameDay[0] : undefined);
  const days = gap(today, item.date), setBy = shift(item.date, -7);
  if (found) return { state: 'set', days, setBy, sure: true, videoId: found.u.id, when: london(found.u.scheduledStart!).label, off: found.off, checked: checked ?? undefined };
  if (days < 1 || days > 14 || item.unnamedFocus || (subs != null && subs <= PREMIERE_SUBS)) return undefined;
  return { state: days > 7 ? 'prepare' : days > 1 ? 'due' : 'late', days, setBy, sure, checked: checked ?? undefined };
}

/** The same few words wherever it's said. */
export function premiereWords(p: Premiere, name: string): { head: string; line: string } {
  if (p.state === 'set') return { head: 'Premiere set', line: `${p.when}.${p.off && Math.abs(p.off) > 1 ? ` That’s ${Math.abs(p.off)} days ${p.off > 0 ? 'after' : 'before'} release day, so check the date.` : ''}` };
  if (p.state === 'prepare') return { head: 'Get the Premiere ready', line: `Set it by ${shortDate(p.setBy)}, a week before ‘${name}’.` };
  const when = p.days === 1 ? 'is out tomorrow' : `is ${p.days} days away`;
  return { head: p.sure ? p.state === 'late' ? 'Set the Premiere today' : 'Premiere not set' : 'Check the Premiere',
    line: `‘${name}’ ${when} and ${p.sure ? 'there isn’t one on the channel yet' : 'we can’t see one yet'}.` };
}

/** The one line inside the release, where the song and date are already on show. */
export function premiereLine(p: Premiere): string {
  if (p.state === 'set') return premiereWords(p, '').line;
  if (p.state === 'prepare') return `Set it by ${shortDate(p.setBy)}.`;
  const left = p.days === 1 ? 'Out tomorrow.' : `${p.days} days to go.`;
  return p.sure ? `Not on the channel${p.checked ? ` as of ${shortDate(p.checked)}` : ' yet'}. ${left}` : `We can’t see one yet, so check the label’s channel too. ${left}`;
}

/** Puts the Premiere on each release, and keeps the next step in line with it. */
export function withPremieres(model: LandingModel, input: Omit<Parameters<typeof premiereFor>[1], 'today' | 'others'>): LandingModel {
  if (model.completed) return model;
  const releases = model.timeline.filter(item => item.kind === 'single' || item.kind === 'album');
  const found = new Map(releases.flatMap(item => { const premiere = premiereFor(item, { ...input, today: model.today, others: releases }); return premiere ? [[item.id + '-video', { item, premiere }] as const] : []; }));
  const step = (action: LandingAction): LandingAction | undefined => {
    const hit = found.get(action.slotId);
    if (!hit) return action;
    // Same job, same line, so it isn't a second thing to read.
    if (hit.premiere.state === 'prepare') return action.videoId ? action : { ...action, reason: `Lock the main video, then set the Premiere by ${shortDate(hit.premiere.setBy)}.` };
    // It's scheduled, so there's nothing left to confirm.
    if (hit.premiere.state === 'set') return undefined;
    return { ...action, label: hit.premiere.sure ? 'Set the Premiere' : 'Check the Premiere is set', reason: premiereWords(hit.premiere, hit.item.title).line };
  };
  return {
    ...model,
    actions: model.actions.map(step).filter((action): action is LandingAction => !!action),
    timeline: model.timeline.map(item => ({ ...item, premiere: found.get(item.id + '-video')?.premiere, phases: item.phases.map(phase => phase.action ? { ...phase, action: step(phase.action) } : phase) })),
  };
}
