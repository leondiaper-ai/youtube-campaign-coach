'use client';

import { useState } from 'react';
import { fullDate, shortDate } from '@/lib/coach/landingModel';
import type { TimelineUploadGroup } from '@/lib/coach/uploadSchedule';
import type { ContentAction } from '@/lib/planEngine';

const formatNames: Record<ContentAction['format'], string> = {
  video: 'Video', premiere: 'Premiere', short: 'Short',
  live: 'Live', community: 'Community', post: 'Community',
};

export default function CoachUploadSchedule({ group, today }: { group: TimelineUploadGroup; today: string }) {
  const { weeks, totals } = group;
  const [selected, setSelected] = useState<string>();
  const active = weeks.find(week => week[0].date === selected)
    ?? weeks.find(week => week.some(day => day.date >= today))
    ?? weeks[weeks.length - 1];

  return (
    <details className="mt-3 rounded-control border border-line bg-page px-3 py-2 text-meta">
      <summary className="cursor-pointer font-bold text-ink">
        Suggested uploads
        <span className="ml-2 inline-flex flex-wrap gap-1 align-middle text-micro">
          {([
            [totals.videos, 'video', 'videos'], [totals.shorts, 'Short', 'Shorts'],
            [totals.community, 'Community post', 'Community posts'], [totals.live, 'livestream', 'livestreams'],
          ] as const).filter(([count]) => count > 0).map(([count, singular, plural]) => (
            <span className="rounded bg-raised px-1.5 py-0.5 text-secondary" key={singular}>{count} {count === 1 ? singular : plural}</span>
          ))}
        </span>
      </summary>
      {weeks.length > 1 && (
        <label className="mt-3 flex flex-wrap items-center gap-2 text-micro font-semibold">
          Upload dates
          <select value={active[0].date} onChange={event => setSelected(event.target.value)}
            className="rounded-control border border-line-strong bg-surface px-2 py-1.5 text-meta">
            {weeks.map(week => {
              const first = week[0].date;
              const last = week[week.length - 1].date;
              return <option value={first} key={first}>{first === last ? fullDate(first) : `${shortDate(first)} – ${fullDate(last)}`}</option>;
            })}
          </select>
        </label>
      )}
      <ol className="m-0 mt-2 list-none divide-y divide-line-faint p-0">
        {active.map(({ date, items }) => (
          <li key={date} className="grid gap-1 py-2 sm:grid-cols-[5rem_1fr]">
            <time dateTime={date} title={fullDate(date)} className="font-semibold text-secondary">{shortDate(date)}</time>
            <ul className="m-0 list-none space-y-1 p-0">
              {items.map(item => <li key={`${item.format}:${item.title}`}>
                <span className="mr-2 rounded bg-raised px-1.5 py-0.5 text-micro font-bold text-secondary">{formatNames[item.format]}</span>
                {item.title}
              </li>)}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  );
}
