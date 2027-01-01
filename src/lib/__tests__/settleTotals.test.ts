import test from 'node:test';
import assert from 'node:assert/strict';
import { deltaOver, detectViewFreshness, settleTotals, channelDeltaSince, type ChannelSnapshot } from '../snapshots';
import { computeWoW, normalizeChannelData, observedViewsWoW, rawDelta } from '../youtube/normalizeChannelData';
import type { LiveSnap } from '../artists';

const today = new Date().toISOString().slice(0, 10), back = (n: number) => new Date(Date.parse(today) - n * 86_400_000).toISOString().slice(0, 10);
/** `views` runs from the oldest day to today. */
const saved = (views: (number | null)[], subs = 447_000): ChannelSnapshot[] => views.map((v, i) => ({ ts: back(views.length - 1 - i), subs, views: v, uploads30d: 0, shorts30d: 0, upcomingCount: 0, lastUploadAt: null }));
const still = (n: number, v: number) => Array.from({ length: n }, () => v);
const snapOf = (h: ChannelSnapshot[]) => ({ channelId: 'UC', subs: h[h.length - 1].subs, views: h[h.length - 1].views, uploads30d: 0, shorts30d: 0, recentUploads: [], cachedAt: new Date().toISOString() }) as unknown as LiveSnap;
const M = 1_000_000;

test('Pendulum: five weeks arriving at once isn’t one week', () => {
  // Up 4.1M, then nothing for 36 days, then up 4.14M today.
  const raw = saved([406 * M, ...still(36, 410 * M), 414.14 * M]), h = settleTotals(raw), week = deltaOver(h, 7, 'views')!;
  assert.equal(Math.round(week.delta / 1000), 805);
  assert.equal(raw[20].views, 410 * M, 'what was saved isn’t touched');
  const nc = normalizeChannelData(snapOf(raw), h);
  assert.equal(rawDelta(nc.views7d), week.delta);
  assert.equal(computeWoW(nc.views7d, deltaOver(h, 14, 'views')), null, 'one jump covers both weeks, so how they compare is unknown, not 0%');
  assert.equal(observedViewsWoW(h, week.delta), null);
  const real = settleTotals(saved([414_433_900 - 8_279_250, ...still(3, 414_433_900 - 8_279_000), ...still(36, 410_294_274), 414_433_900]));
  assert.equal(observedViewsWoW(real, deltaOver(real, 7, 'views')!.delta), null, 'and rounding doesn’t turn it back into 0%');
});

test('two days behind is still this week', () => {
  const h = settleTotals(saved([...Array.from({ length: 20 }, (_, i) => 50 * M + i * 100_000), ...still(2, 51.9 * M)])), nc = normalizeChannelData(snapOf(h), h);
  assert.equal(rawDelta(nc.views7d), 700_000);
  assert.equal(detectViewFreshness(h), 'fresh');
});

test('Kings of Leon: ten days behind gives the last full week, and says when it ended', () => {
  const h = settleTotals(saved([...Array.from({ length: 30 }, (_, i) => 2570 * M + i * M), ...still(10, 2599 * M)], 2 * M)), nc = normalizeChannelData(snapOf(h), h);
  assert.equal(rawDelta(nc.views7d), null, 'never zero');
  assert.equal(nc.viewDataFreshness, 'stale');
  assert.equal(nc.lastKnownGood.views7d, 7 * M); assert.equal(nc.lastKnownGood.daysAgo, 10);
  assert.equal(channelDeltaSince(h, back(39), 'views')!.delta, 28 * M, 'since a date still counts everything that’s in');
});

test('a small channel can have a quiet week, and a missed reading is filled from either side', () => {
  const quiet = settleTotals(saved([100, 200, 300, ...still(9, 300)], 800));
  assert.equal(deltaOver(quiet, 7, 'views')?.delta, 0);
  const gap = settleTotals(saved([M * 2, M * 3, null, M * 5]));
  assert.deepEqual(gap.map(d => d.views), [null, 3 * M, 4 * M, 5 * M]);
  assert.deepEqual(settleTotals([]), []);
  assert.equal(deltaOver(settleTotals(saved([M * 2, M * 3, null])), 7, 'views'), null, 'a failed reading today is never a zero');
});
