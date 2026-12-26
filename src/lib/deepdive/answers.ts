import type { Answers, Planned } from './types';

const one = <T extends string>(v: unknown, ok: readonly T[], or: T): T => (ok.includes(v as T) ? v as T : or);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[<>\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || undefined : undefined);

/** Whatever arrives, only answers we asked for get through. */
export function cleanAnswers(raw: unknown): Answers {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const have = (Array.isArray(r.have) ? r.have : []).filter((h): h is Answers['have'][number] => ['live', 'bts', 'phone', 'archive', 'none'].includes(h as string));
  const said = Array.isArray(r.planned) ? r.planned : null, planned = said?.filter((p): p is Planned => ['omv', 'lyric', 'visualiser', 'live', 'bts', 'shorts'].includes(p as string));
  // A planned live or backstage shoot counts as footage they'll have.
  for (const k of ['live', 'bts'] as const) if (planned?.includes(k) && !have.includes(k)) have.push(k);
  const date = text(r.nextDate, 10);
  return {
    job: one(r.job, ['fix', 'good', 'fans', 'audit', 'plan', 'after', 'moment', 'all'] as const, r.out === true ? 'after' : 'all'), ...(r.out === true || r.job === 'after' ? { out: true } : {}),
    who: one(r.who, ['artist', 'manager', 'label', 'youtube'] as const, 'label'), next: one(r.next, ['album', 'single', 'tour', 'none'] as const, 'none'),
    nextName: text(r.nextName, 60), nextDate: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined,
    singles: r.next === 'album' && ['0', '1', '2', '3'].includes(r.singles as string) ? r.singles as Answers['singles'] : undefined, moment: r.next === 'album' && ['show', 'film', 'none'].includes(r.moment as string) ? r.moment as Answers['moment'] : undefined,
    ...(['song', 'live', 'people', 'look', 'fans'].includes(r.asset as string) ? { asset: r.asset as Answers['asset'] } : {}),
    era: text(r.era, 12), eraName: text(r.eraName, 60), have: have.includes('none') ? [] : have, focus: text(r.focus, 12), look: text(r.look, 12), ...(r.job === 'moment' && typeof r.clip === 'string' && /^[\w-]{11}$/.test(r.clip) ? { clip: r.clip } : {}), ...(planned ? { planned } : {}),
  };
}
