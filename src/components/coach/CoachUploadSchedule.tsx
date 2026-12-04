'use client';

import { useState } from 'react';
import { fullDate, shortDate } from '@/lib/coach/landingModel';
import type { TimelineUploadGroup } from '@/lib/coach/uploadSchedule';
import { ASSET_FORMATS, type AssetFormat } from '@/lib/coach/uploadFormats';

const FORMAT_TONE: Partial<Record<AssetFormat, string>> = {
  musicVideo: 'bg-[#E8E6FF] text-[#2C25B8]', lyric: 'bg-[#F1E6FF] text-[#6B2FB3]', visualiser: 'bg-[#DFF3F1] text-[#14665E]',
  performance: 'bg-[#FDEBD9] text-[#9A4A0C]', short: 'bg-[#FDE4E4] text-[#B4232A]', community: 'bg-[#E2EEFB] text-[#1E5A99]',
};
const DAY = 86_400_000;
const chip = (format: AssetFormat) => `rounded px-1.5 py-0.5 text-micro font-bold ${FORMAT_TONE[format] ?? 'bg-raised text-secondary'}`;

type Item = TimelineUploadGroup['weeks'][number][number]['items'][number] & { date: string };

/** Expected assets for one milestone, read by phase rather than by week:
 *  one-off videos keep their dates, recurring Shorts and posts collapse to a count. */
export default function CoachUploadSchedule({ group, defaultOpen = false, anchorDate }: {
  group: TimelineUploadGroup; today: string; defaultOpen?: boolean; anchorDate?: string;
}) {
  const { weeks, totals } = group;
  const [allDates, setAllDates] = useState(false);
  const days = weeks.flat();
  const items: Item[] = days.flatMap(day => day.items.map(item => ({ ...item, date: day.date })));
  const phaseOf = (date: string) => !anchorDate ? 0
    : date < anchorDate ? 1 : Date.parse(date) - Date.parse(anchorDate) < 7 * DAY ? 2 : 3;
  const names = anchorDate ? ['', 'Warm-up', 'Release week', 'Follow-up'] : ['Planned uploads'];
  const phases = [0, 1, 2, 3].map(phase => ({ phase, items: items.filter(item => phaseOf(item.date) === phase) }))
    .filter(entry => entry.items.length);

  const recurring = (list: Item[], format: AssetFormat) => {
    const hits = list.filter(item => item.assetFormat === format);
    if (!hits.length) return null;
    const first = hits[0].date, last = hits[hits.length - 1].date;
    const spanWeeks = Math.max(1, Math.round((Date.parse(last) - Date.parse(first)) / (7 * DAY)) + 1);
    const perWeek = Math.round(hits.length / spanWeeks);
    const name = ASSET_FORMATS[format][hits.length === 1 ? 'single' : 'plural'];
    return <li key={format} className="flex flex-wrap items-baseline gap-x-2">
      <span className={chip(format)}>{hits.length} {name}</span>
      <span className="text-secondary">
        {hits.length === 1 ? shortDate(first) : `${perWeek >= 2 ? `about ${perWeek} a week, ` : ''}${shortDate(first)} – ${shortDate(last)}`}
      </span>
    </li>;
  };

  return (
    <details open={defaultOpen || undefined} className="mt-3 rounded-control border border-line bg-page px-3 py-2 text-meta">
      <summary className="cursor-pointer font-bold text-ink">
        Expected assets
        <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
          {totals.map(({ format, count }) => (
            <span className={chip(format)} key={format}>{count} {ASSET_FORMATS[format][count === 1 ? 'single' : 'plural']}</span>
          ))}
        </span>
      </summary>
      <div className="mt-2 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        {phases.map(({ phase, items: list }) => (
          <section key={phase} aria-label={names[phase]} className="min-w-0">
            <h5 className="m-0 mb-1.5 text-micro font-bold uppercase tracking-wide text-secondary">{names[phase]}</h5>
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {list.filter(item => item.assetFormat !== 'short' && item.assetFormat !== 'community').map(item => (
                <li key={`${item.date}:${item.title}`} className="flex flex-wrap items-baseline gap-x-2">
                  <span className={chip(item.assetFormat)}>{ASSET_FORMATS[item.assetFormat].single}</span>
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
        className="mt-3 text-micro font-semibold text-electric underline decoration-electric/30 underline-offset-2">
        {allDates ? 'Hide dates' : `Show all ${days.length} upload dates`}
      </button>
      {allDates && <ol className="m-0 mt-2 list-none divide-y divide-line-faint p-0">
        {days.map(({ date, items: dayItems }) => (
          <li key={date} className="grid gap-1 py-2 sm:grid-cols-[5rem_1fr]">
            <time dateTime={date} title={fullDate(date)} className="font-semibold text-secondary">{shortDate(date)}</time>
            <ul className="m-0 list-none space-y-1 p-0">
              {dayItems.map(item => <li key={`${item.format}:${item.title}`}>
                <span className={`mr-2 ${chip(item.assetFormat)}`}>{ASSET_FORMATS[item.assetFormat].single}</span>
                {item.title}
              </li>)}
            </ul>
          </li>
        ))}
      </ol>}
    </details>
  );
}
