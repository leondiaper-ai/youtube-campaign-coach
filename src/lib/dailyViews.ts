/**
 * Views a day, from readings of a channel's running total.
 *
 * YouTube doesn't move that total every day. Kings of Leon's sat still for 17 days in July 2026, then went up 11.8M at once.
 * Read day by day that's two weeks of nobody watching and one enormous Wednesday. So a rise belongs to every day since the
 * total last moved, and the days after its last move aren't zero: they aren't in yet.
 */
export type Reading = { ts: string; views: number | null };
export type Day = { date: string; views: number | null };
const DAY = 86_400_000;
const day = (ts: string) => Date.parse(ts.slice(0, 10));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** One row for every day between the first and last time the total moved. Null is a day YouTube took views back, so we can't say. */
export function dailyViews(readings: Reading[]): Day[] {
  const seen = readings.filter((r): r is { ts: string; views: number } => r.views != null && Number.isFinite(day(r.ts))).sort((a, b) => day(a.ts) - day(b.ts));
  const out: Day[] = [];
  // Until it has moved once we don't know how long the first rise took to build up, so that one is left out.
  let moved: number | null = null, last = seen[0]?.views;
  for (const r of seen.slice(1)) {
    const gain = r.views - last, at = day(r.ts);
    if (!gain) continue;
    if (moved != null && at > moved) {
      const days = Math.round((at - moved) / DAY);
      for (let i = 1; i <= days; i++) out.push({ date: iso(moved + i * DAY), views: gain > 0 ? gain / days : null });
    }
    moved = at; last = r.views;
  }
  return out;
}

/** Each day with the average of the week up to it, once there are four days to average. */
export function weekly(days: Day[]): (Day & { week: number | null })[] {
  return days.map((d, i) => {
    const known = days.slice(Math.max(0, i - 6), i + 1).flatMap(x => x.views == null ? [] : [x.views]);
    return { ...d, week: known.length >= 4 ? known.reduce((a, b) => a + b, 0) / known.length : null };
  });
}

/** What `count` days from `from` added up to. Null unless every one of them is in. */
export function gained(days: Day[], from: string, count: number): number | null {
  const byDate = new Map(days.map(d => [d.date, d.views]));
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const v = byDate.get(iso(day(from) + i * DAY));
    if (v == null) return null;
    sum += v;
  }
  return Math.round(sum);
}
