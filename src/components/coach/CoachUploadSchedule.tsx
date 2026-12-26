'use client';

import { useState } from 'react';
import { fullDate, PHASE_LABEL, releasePhase, shortDate } from '@/lib/coach/landingModel';
import type { TimelineUploadGroup } from '@/lib/coach/uploadSchedule';
import { ASSET_FORMATS, type AssetFormat } from '@/lib/coach/uploadFormats';

const DAY = 86_400_000;
const chip = 'font-bold text-ink';

type Item = TimelineUploadGroup['weeks'][number][number]['items'][number] & { date: string };

/** Expected assets for one milestone, read by phase rather than by week:
 *  one-off videos keep their dates, recurring Shorts and posts collapse to a count. */
export default function CoachUploadSchedule({ group, anchorDate }: { group: TimelineUploadGroup; anchorDate?: string }) {
  const { weeks } = group;
  const [allDates, setAllDates] = useState(false);
  const days = weeks.flat();
  const items: Item[] = days.flatMap(day => day.items.map(item => ({ ...item, date: day.date })));
  const phases = anchorDate
    ? (['warm-up', 'release', 'follow-up'] as const).map(phase => ({
      name: PHASE_LABEL[phase], items: items.filter(item => releasePhase(item.date, anchorDate) === phase),
    }))
    : [{ name: 'Planned uploads', items }];

  const recurring = (list: Item[], format: AssetFormat) => {
    const hits = list.filter(item => item.assetFormat === format);
    if (!hits.length) return null;
    const first = hits[0].date, last = hits[hits.length - 1].date;
    const spanWeeks = Math.max(1, Math.round((Date.parse(last) - Date.parse(first)) / (7 * DAY)) + 1);
    const perWeek = Math.round(hits.length / spanWeeks);
    const name = ASSET_FORMATS[format][hits.length === 1 ? 'single' : 'plural'];
    return <li key={format} className="flex flex-wrap items-baseline gap-x-2">
      <span className={chip}>{hits.length} {name}</span>
      <span className="text-secondary">
        {hits.length === 1 ? shortDate(first) : `${perWeek >= 2 ? `about ${perWeek} a week, ` : ''}${shortDate(first)} – ${shortDate(last)}`}
      </span>
    </li>;
  };

  return (
    <div className="text-body">
      <div className="grid gap-5 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        {phases.map(({ name, items: list }) => (
          <section key={name} aria-label={`Planned · ${name}`} className="min-w-0">
            <h3 className="m-0 mb-2 text-bodyLg font-bold text-ink">{name}</h3>
            {!list.length && <p className="m-0 text-meta text-secondary">No assets planned</p>}
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {list.filter(item => item.assetFormat !== 'short' && item.assetFormat !== 'community').map(item => (
                <li key={`${item.date}:${item.title}`} className="flex flex-wrap items-baseline gap-x-2">
                  <span className={chip}>{ASSET_FORMATS[item.assetFormat].single}</span>
                  <span className="text-secondary">{shortDate(item.date)}</span>
                </li>
              ))}
              {recurring(list, 'short')}
              {recurring(list, 'community')}
            </ul>
          </section>
        ))}
      </div>
      <button type="button" onClick={() => setAllDates(!allDates)} aria-expanded={allDates}
        className="mt-3 text-meta font-semibold text-electric underline decoration-electric/30 underline-offset-2">
        {allDates ? 'Hide dates' : `Show all ${days.length} upload dates`}
      </button>
      {allDates && <ol className="m-0 mt-2 list-none divide-y divide-line-faint p-0">
        {days.map(({ date, items: dayItems }) => (
          <li key={date} className="grid gap-1 py-2 sm:grid-cols-[5rem_1fr]">
            <time dateTime={date} title={fullDate(date)} className="font-semibold text-secondary">{shortDate(date)}</time>
            <ul className="m-0 list-none space-y-1 p-0">
              {dayItems.map(item => <li key={`${item.format}:${item.title}`}>
                <span className={`mr-2 ${chip}`}>{ASSET_FORMATS[item.assetFormat].single}</span>
                {item.title}
              </li>)}
            </ul>
          </li>
        ))}
      </ol>}
    </div>
  );
}
