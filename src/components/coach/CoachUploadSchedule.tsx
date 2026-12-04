import { Card } from '@/components/ui';
import { shortDate } from '@/lib/coach/landingModel';
import type { buildUploadSchedule } from '@/lib/coach/uploadSchedule';
import type { ContentAction } from '@/lib/planEngine';

const formatNames: Record<ContentAction['format'], string> = {
  video: 'Video',
  premiere: 'Premiere',
  short: 'Short',
  live: 'Live',
  community: 'Community',
  post: 'Community',
};

export default function CoachUploadSchedule({
  schedule, today,
}: {
  schedule: ReturnType<typeof buildUploadSchedule>;
  today: string;
}) {
  const upcoming = schedule.days.filter(day => day.date >= today);
  const visible = (upcoming.length ? upcoming : schedule.days).slice(0, 5);
  if (!visible.length) return null;

  function renderDays(days: typeof visible) {
    return <ol className="m-0 list-none p-0 divide-y divide-line-faint">
      {days.map(({ date, items }) => (
        <li key={date} className="grid gap-1 py-2.5 sm:grid-cols-[5rem_1fr]">
          <time dateTime={date} className="font-semibold text-ink">{shortDate(date)}</time>
          <ul className="m-0 list-none p-0 space-y-1">
            {items.map(item => <li key={`${item.format}:${item.title}`}>
              <span className="mr-2 inline-block rounded bg-raised px-1.5 py-0.5 text-micro font-bold text-secondary">{formatNames[item.format]}</span>
              {item.title}
            </li>)}
          </ul>
        </li>
      ))}
    </ol>;
  }

  const remaining = upcoming.slice(visible.length);
  const earlier = upcoming.length ? schedule.days.filter(day => day.date < today) : schedule.days.slice(visible.length);
  return (
    <section id="upload-schedule" aria-labelledby="upload-schedule-heading" className="mt-6 scroll-mt-20">
      <h2 id="upload-schedule-heading" className="text-[22px] font-black m-0 mb-2.5">Upload schedule</h2>
      <Card className="text-meta">
        {renderDays(visible)}
        {remaining.length > 0 && <details className="mt-2 border-t border-line pt-2">
          <summary className="cursor-pointer font-semibold">Show {remaining.length} more upcoming dates</summary>
          {renderDays(remaining)}
        </details>}
        {earlier.length > 0 && <details className="mt-2 border-t border-line pt-2">
          <summary className="cursor-pointer font-semibold">Show earlier suggestions</summary>
          {renderDays(earlier)}
        </details>}
      </Card>
    </section>
  );
}
