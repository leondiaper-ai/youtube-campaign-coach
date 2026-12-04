import type { LiveSnap } from './artists';
import type { CadenceMetrics } from './youtube/normalizeChannelData';

export function publishingActivity(uploads30d: number): 'ACTIVE' | 'OCCASIONAL' | 'INACTIVE' {
  return uploads30d >= 4 ? 'ACTIVE' : uploads30d >= 1 ? 'OCCASIONAL' : 'INACTIVE';
}

export function watcherActivity(
  snap: Pick<LiveSnap, 'uploads30d' | 'shorts30d'> & { cachedAt?: string | null },
  cadence: Pick<CadenceMetrics, 'lastUploadDaysAgo'>,
) {
  const known = (value: number | null | undefined): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const uploads30d = known(snap.uploads30d);
  const shorts30d = known(snap.shorts30d);
  const lastUploadDaysAgo = known(cadence.lastUploadDaysAgo);
  if (uploads30d === null && shorts30d === null && lastUploadDaysAgo === null) return undefined;
  return {
    uploads30d, shorts30d, lastUploadDaysAgo,
    status: uploads30d === null ? null : publishingActivity(uploads30d),
    snapshotDate: snap.cachedAt && Number.isFinite(Date.parse(snap.cachedAt)) ? snap.cachedAt.slice(0, 10) : null,
  };
}

export type WatcherActivity = NonNullable<ReturnType<typeof watcherActivity>>;
