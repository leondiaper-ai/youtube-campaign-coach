import { ALBUM_OUT, generatePlan, generatePlanFromEvents, parseTimeline } from '../planEngine';
import type { SavedPlan } from '../planStore';

const SLUG = 'the-vaccines-can-t-kill-a-fire-with-kindness';
// The six yearless entries in the saved Coach editor, with the campaign year
// confirmed by the team on 30 Nov 2026. The deep dive confirms the order and
// spring album, but does not supply calendar dates.
const SCHEDULE = [
  ['01-15', '10 Years Too Far single release, album announce + Video'],
  ['02-19', 'single - The Dirt / Outstores announce / new variant for retail instores & new signed variant on D2C'],
  ['04-02', 'single - Jean Goodsprings + new D2C store variants'],
  ['04-30', 'announce headline dates and pre-order for presale push + new D2C store variants'],
  ['05-04', 'artist presale'],
  ['05-07', 'album release + general tour on sale'],
];
const normalise = (title: string) => title.toLowerCase().replace(/\s+/g, ' ').trim();

/** Repair only the observed legacy schedule. Later edits and other campaigns
 * retain their saved dates. Reading a campaign never writes to its record. */
export function repairVaccinesSchedule(saved: SavedPlan): SavedPlan {
  if (saved.slug !== SLUG || !saved.timelineText || /\b20\d{2}\b/.test(saved.timelineText)) return saved;
  const previous = parseTimeline(saved.timelineText, new Date('2026-01-01T00:00:00Z'));
  if (previous.length !== SCHEDULE.length || !SCHEDULE.every(([day, title], index) =>
    previous[index].dateISO === `2026-${day}` && normalise(previous[index].title) === normalise(title)
    && saved.plan.events.some(event => event.dateISO === `2026-${day}` && normalise(event.title) === normalise(title))
  )) return saved;

  const timelineText = SCHEDULE.map(([day, title]) => `2027-${day} - ${title}`).join('\n');
  const plan = generatePlan(timelineText, saved.artist, saved.channelCtx, null, saved.campaignName);
  if (!plan) return saved;
  const original = new Map(saved.plan.events.map(event => [`${event.dateISO}:${normalise(event.title)}`, event]));
  const replaced = new Set(previous.map(event => `${event.dateISO}:${normalise(event.title)}`));
  for (const event of plan.events) {
    const id = original.get(`2026-${event.dateISO.slice(5)}:${normalise(event.title)}`)?.videoId;
    if (id) event.videoId = id;
  }
  plan.events.push(...saved.plan.events.filter(event => !replaced.has(`${event.dateISO}:${normalise(event.title)}`)));
  plan.events.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return { ...saved, timelineText, plan };
}

/** Plans saved before forward-year parsing could land a coming single in the
 * year the plan was written (a January single typed in September became last
 * January). No campaign plans a release six months before it was created, so
 * those dates move forward a year. Reading never writes to the record. */
export function repairPastYearlessSchedule(saved: SavedPlan): SavedPlan {
  if (!saved.createdAt) return saved;
  const cutoff = new Date(Date.parse(saved.createdAt) - 180 * 86_400_000).toISOString().slice(0, 10);
  const nextYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;
  const stale = saved.plan.events.filter(event => event.dateISO < cutoff && !event.videoId);
  if (!stale.length) return saved;
  const staleSet = new Set(stale);
  const events = saved.plan.events.map(event => staleSet.has(event) ? { ...event, dateISO: nextYear(event.dateISO) } : event)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const timelineText = events.map(event => `${event.dateISO} - ${event.title}`).join('\n');
  const plan = generatePlan(timelineText, saved.artist, saved.channelCtx, null, saved.campaignName);
  if (!plan) return saved;
  const byKey = new Map(events.map(event => [`${event.dateISO}:${normalise(event.title)}`, event]));
  for (const event of plan.events) {
    const id = byKey.get(`${event.dateISO}:${normalise(event.title)}`)?.videoId;
    if (id) event.videoId = id;
  }
  return { ...saved, timelineText, plan };
}

/** Plans saved while "LP Release" was read as a single had no album in them, so
 * they stopped two weeks after it came out. The line is read again and the weeks
 * rebuilt around it, keeping what the team added or ticked off. Reading never
 * writes to the record. */
export function repairLpAsSingle(saved: SavedPlan): SavedPlan {
  if (!saved.plan?.events?.length) return saved;
  const reread = (event: SavedPlan['plan']['events'][number]) => event.kind === 'singleRelease' && ALBUM_OUT.test(event.title)
    ? parseTimeline(`${event.dateISO} - ${event.title}`)[0] : undefined;
  const events = saved.plan.events.map(event => {
    const now = reread(event);
    return now?.kind === 'albumRelease' ? { ...event, kind: now.kind, scale: now.scale } : event;
  });
  if (events.every((event, i) => event === saved.plan.events[i])) return saved;
  const plan = generatePlanFromEvents(events, saved.artist, saved.channelCtx, null, saved.campaignName);
  if (!plan) return saved;
  const id = (action: SavedPlan['plan']['weeks'][number]['actions'][number]) => `${action.dateISO}:${normalise(action.title)}`;
  const before = saved.plan.weeks.flatMap(week => week.actions.map(action => ({ action, weekNum: week.weekNum })));
  const done = new Set(before.filter(({ action }) => action.completed).map(({ action }) => id(action)));
  for (const week of plan.weeks) {
    week.actions = [...week.actions.map(action => done.has(id(action)) ? { ...action, completed: true } : action),
      ...before.filter(({ action, weekNum }) => action.custom && (weekNum === week.weekNum || (week === plan.weeks[plan.weeks.length - 1] && weekNum > week.weekNum))).map(({ action }) => action)];
  }
  return { ...saved, plan };
}
