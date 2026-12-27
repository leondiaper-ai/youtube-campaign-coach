import type { RowData, TopVideo } from '@/components/ChannelHealthBoard';
import { daysSince, type LiveSnap, type RecentUpload } from './artists';
import { classifyUploadFormat } from './formatClassifier';
import { bestFormatStack } from './formatStack';
import { nextMove, type NextMove } from './nextMove';
import { rankByMomentum, type RankedGrid } from './videoMomentum';
import { splitWatcherRoster, type WatcherRosterMode } from './watcherRoster';
import { computeInsights, groupWeeklyInsights } from './weeklyInsights';

export type Grids = { longform: RankedGrid; shorts: RankedGrid };

/** What's moving on a channel this week, full videos and Shorts apart. */
export async function rankGrids(uploads: RecentUpload[]): Promise<Grids> {
  const rank = (short: boolean) => rankByMomentum(uploads.filter(u => (classifyUploadFormat(u) === 'short') === short)
    .map(u => ({ id: u.id, title: u.title, views: u.viewCount, publishedAt: u.publishedAt })), { windowDays: 7, limit: 4 });
  const [longform, shorts] = await Promise.all([rank(false), rank(true)]);
  return { longform, shorts };
}

/** The channel's one next move. Its own page and every list it's on ask here, so they can't disagree. */
export function channelMove({ name, uploads, lastUploadAt, grids, movementConfidence, views7, viewsWoW, uploads30 }: {
  name: string; uploads: RecentUpload[]; lastUploadAt?: string | null; grids: Grids; movementConfidence?: string | null; views7?: number | null; viewsWoW?: number | null; uploads30: number;
}): NextMove | null {
  return nextMove({
    artist: name, uploads, stack: bestFormatStack(uploads, name), views7, viewsWoW, uploads30, lastUploadDays: lastUploadAt ? daysSince(lastUploadAt) : null,
    // Only videos with about a week of readings can say what moved this week.
    movers: movementConfidence === 'stale' || movementConfidence === 'limited' ? [] : [...grids.longform.items, ...grids.shorts.items]
      .flatMap(v => v.recentGain != null && v.spanDays != null && v.spanDays >= 5 && v.spanDays <= 9 ? [{ id: v.id, title: v.title, gain: v.recentGain, publishedAt: v.publishedAt }] : []),
  });
}

/** The next move for the channels a list starts with. Past these, the list says what it found and the page has the move. */
const LEADS = 12;
export async function leadMoves(rows: RowData[], topVideos: TopVideo[] | undefined, mode: WatcherRosterMode, snapOf: (row: RowData) => LiveSnap | null | undefined): Promise<Record<string, NextMove>> {
  const leads = groupWeeklyInsights(computeInsights(splitWatcherRoster(rows, mode).managedRows, topVideos)).slice(0, LEADS);
  const found = await Promise.all(leads.map(async ({ slug }) => {
    const row = rows.find(r => r.slug === slug), snap = row && snapOf(row);
    if (!row || !snap || snap.error) return [];
    const uploads = snap.recentUploads ?? [], grids = await rankGrids(uploads).catch(() => null);
    const move = grids && channelMove({ name: row.name, uploads, lastUploadAt: snap.lastUploadAt, grids, movementConfidence: row.movementConfidence, views7: row.views7Delta, viewsWoW: row.viewsWoW, uploads30: row.uploads30d });
    return move ? [[slug, move] as const] : [];
  }));
  return Object.fromEntries(found.reduce<(readonly [string, NextMove])[]>((all, one) => all.concat(one), []));
}
