import { generatePlan, parseTimeline } from '../planEngine';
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

/** Yearless schedules saved before forward-year parsing landed in the year
 * they were written, e.g. a January single typed in October became last
 * January. Re-read them against the plan's creation date. Reading never
 * writes to the record, and only a whole-schedule one-year shift is repaired. */
export function repairPastYearlessSchedule(saved: SavedPlan): SavedPlan {
  if (!saved.timelineText || !saved.createdAt || /\b20\d{2}\b/.test(saved.timelineText)) return saved;
  const corrected = parseTimeline(saved.timelineText, new Date(saved.createdAt));
  if (!corrected.length) return saved;
  const key = (iso: string, title: string) => `${iso}:${normalise(title)}`;
  const lastYear = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`;
  const savedKeys = new Set(saved.plan.events.map(event => key(event.dateISO, event.title)));
  const moved = corrected.filter(event => !savedKeys.has(key(event.dateISO, event.title)));
  if (!moved.length || moved.length !== corrected.length
    || !moved.every(event => savedKeys.has(key(lastYear(event.dateISO), event.title)))) return saved;

  const timelineText = corrected.map(event => `${event.dateISO} - ${event.title}`).join('\n');
  const plan = generatePlan(timelineText, saved.artist, saved.channelCtx, null, saved.campaignName);
  if (!plan) return saved;
  const original = new Map(saved.plan.events.map(event => [key(event.dateISO, event.title), event]));
  const replaced = new Set(corrected.map(event => key(lastYear(event.dateISO), event.title)));
  for (const event of plan.events) {
    const id = original.get(key(lastYear(event.dateISO), event.title))?.videoId;
    if (id) event.videoId = id;
  }
  plan.events.push(...saved.plan.events.filter(event => !replaced.has(key(event.dateISO, event.title))));
  plan.events.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return { ...saved, timelineText, plan };
}
