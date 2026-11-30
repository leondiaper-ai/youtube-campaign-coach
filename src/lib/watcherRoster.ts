import { getLabelWorkspace } from './labels';

export type WatcherRosterMode = 'uk' | 'regional' | 'unified';

export function watcherRosterMode(market: string): WatcherRosterMode {
  if (market === 'uk') return 'uk';
  return getLabelWorkspace(market) ? 'unified' : 'regional';
}

/** Only the UK Watcher uses ownership to split its mixed roster. Other
 * Watchers already receive the artists scoped to their workspace. */
export function splitWatcherRoster<T extends { isVirgin: boolean }>(rows: T[], mode: WatcherRosterMode) {
  if (mode !== 'uk') return { managedRows: rows, marketRows: [] as T[] };
  return {
    managedRows: rows.filter(row => row.isVirgin),
    marketRows: rows.filter(row => !row.isVirgin),
  };
}
