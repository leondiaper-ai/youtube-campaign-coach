import { PHASE_LABEL, releasePhase, type UploadRef } from './landingModel';
import type { TimelineUploadGroup } from './uploadSchedule';
import { ASSET_FORMATS, type AssetFormat } from './uploadFormats';

/** One picture still to make, or one already up. The shape is the shape of the thing itself. */
export type Frame = { key: string; date: string; shape: 'tall' | 'wide' | 'square'; format: AssetFormat | null; title: string; note: string; lit?: boolean; upload?: UploadRef };
export type Scene = { name: string; frames: Frame[] };

const shapeOf = (format: AssetFormat): Frame['shape'] => format === 'short' ? 'tall' : format === 'community' ? 'square' : 'wide';
const ORDER = { wide: 0, tall: 1, square: 2 };
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const same = (a: string, b?: string) => !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

type Item = TimelineUploadGroup['weeks'][number][number]['items'][number];
/** Titles arrive as “Song · idea”. The song is already the heading and the format is always in the note, so neither is said twice. */
export function frameWords(item: Pick<Item, 'title' | 'assetFormat' | 'single' | 'purpose'>): { title: string; note: string } {
  const format = ASSET_FORMATS[item.assetFormat].single;
  const parts = item.title.split(' · ').map(part => part.trim()).filter(part => part && !same(part, item.single?.title));
  if (shapeOf(item.assetFormat) === 'wide') {
    const about = parts.filter(part => !same(part, format));
    return { title: format, note: about.length ? about.map(capital).join(', ') : item.purpose === 'launch' ? 'The main video' : item.purpose === 'follow-up' ? 'Follow-up' : '' };
  }
  const title = capital((parts[parts.length - 1] ?? format).replace(/^Community — /, '')), lead = parts.length > 1 ? parts[0] : '';
  return { title, note: lead.toLowerCase().includes(format.toLowerCase()) ? capital(lead) : [format, lead].filter(Boolean).join(', ') };
}

/** A release's plan as scenes in order: what's up, then warm-up, release and follow-up. After an album it goes week by week. */
export function planScenes(group: TimelineUploadGroup, { anchor, weekly = false, posted = [] }: { anchor?: string; weekly?: boolean; posted?: UploadRef[] } = {}): Scene[] {
  const frames = (days: TimelineUploadGroup['weeks'][number]): Frame[] => days.flatMap(day => day.items.map((item, i) => ({
    key: `${day.date}:${i}:${item.title}`, date: day.date, shape: shapeOf(item.assetFormat), format: item.assetFormat, ...frameWords(item),
    ...(anchor && item.purpose === 'launch' && day.date === anchor ? { lit: true } : {}),
  })).sort((a, b) => ORDER[a.shape] - ORDER[b.shape]));
  const days = group.weeks.flat(), up = [...posted].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)).slice(-3);
  const scenes: Scene[] = anchor
    ? (['warm-up', 'release', 'follow-up'] as const).map(phase => ({ name: PHASE_LABEL[phase], frames: frames(days.filter(day => releasePhase(day.date, anchor) === phase)) }))
    : weekly ? group.weeks.map((week, i) => ({ name: `Week ${i + 1}`, frames: frames(week) }))
      : [{ name: 'Planned', frames: frames(days) }];
  return [{ name: 'Already up', frames: up.map(u => ({ key: u.id, date: u.publishedAt.slice(0, 10), shape: u.shape === 'short' ? 'tall' as const : 'wide' as const, format: null, title: u.title, note: u.format, upload: u })) }, ...scenes]
    .filter(scene => scene.frames.length > 0);
}
