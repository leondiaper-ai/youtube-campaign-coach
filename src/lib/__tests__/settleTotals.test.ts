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

/** 24 days up to `from`, then the last eight as given. */
const climb = (from: number, a: number, rest: number[]) => saved([...Array.from({ length: 24 }, (_, i) => from - (23 - i) * a), ...rest]);

test('Silica Gel: videos coming off a channel isn’t a bad week, and no week is counted across it', () => {
  const on = [44_392_176, 44_422_970, 44_422_970, 44_447_138, 44_468_779, 44_500_000, 44_542_055];
  const h = settleTotals(saved([...Array.from({ length: 20 }, (_, i) => 170 * M + i * 800_000), ...still(8, 185_251_464), ...on])), nc = normalizeChannelData(snapOf(h), h);
  assert.equal(h[28].fell, 185_251_464 - 44_392_176);
  assert.equal(rawDelta(nc.views7d), null, 'six days since the fall isn’t a week');
  assert.equal(nc.lastKnownGood.views7d == null || nc.lastKnownGood.views7d > 0, true, 'and never a minus');
  assert.equal(observedViewsWoW(h, 150_000), null);
  // A week on from the fall it counts again, without waiting for anything.
  const later = settleTotals(saved([...still(3, 184 * M), 185 * M, ...on, 44_600_000].map(v => v)));
  assert.equal(deltaOver(later, 7, 'views')!.delta, 44_600_000 - 44_392_176);
  assert.equal(deltaOver(later, 14, 'views'), null);
  assert.equal(channelDeltaSince(later, back(20), 'views')!.delta >= 0, true, 'since a date, views that happened still count');
});

test('a hidden fall can’t make a busy week look quiet, and YouTube tidying up a few views is nothing', () => {
  const masked = settleTotals(climb(300 * M, M, [301 * M, 302 * M, 303 * M, 300 * M, 301 * M, 302 * M, 303 * M]));
  assert.equal(deltaOver(masked, 7, 'views'), null);
  const tidied = settleTotals(climb(300 * M, M, [301 * M, 302 * M, 303 * M, 302_999_000, 304 * M, 305 * M, 306 * M]));
  assert.equal(deltaOver(tidied, 7, 'views')!.delta, 6 * M);
});

test('a missed morning doesn’t stretch the week', () => {
  const full = climb(300 * M, M, [301, 302, 303, 304, 305, 306, 307].map(n => n * M)), holed = full.filter(h => h.ts !== back(7));
  assert.equal(deltaOver(settleTotals(holed), 7, 'views')!.delta, 7 * M);
  const long = full.filter(h => h.ts < back(12) || h.ts === back(0));
  assert.equal(deltaOver(settleTotals(long), 7, 'views')!.delta, 7 * M, 'nor does a long gap');
  assert.equal(deltaOver(long, 7, 'subs')?.delta ?? null, null, 'subscribers can’t be shared out, so they wait');
});

test('a channel we stopped getting readings for never passes old figures off as this week', () => {
  const old = climb(50 * M, M, [51 * M, 52 * M]).map(h => ({ ...h, ts: new Date(Date.parse(h.ts) - 56 * 86_400_000).toISOString().slice(0, 10) })), h = settleTotals(old);
  const nc = normalizeChannelData(snapOf(old), h);
  assert.equal(rawDelta(nc.views7d), null); assert.equal(rawDelta(nc.subs7d), null);
  assert.equal(nc.viewDataFreshness, 'stale'); assert.equal(nc.lastKnownGood.daysAgo, 56);
});

test('two days of a channel we’ve just added isn’t a week', () => {
  const h = settleTotals(saved([10 * M, 10.1 * M, 10.2 * M, 10.3 * M]));
  assert.equal(rawDelta(normalizeChannelData(snapOf(h), h).views7d), null);
});

test('Harry Styles: a total that vanishes and comes straight back was a bad reading', () => {
  const B = 1000 * M, h = settleTotals(saved([...Array.from({ length: 20 }, (_, i) => 8.8 * B + i * 3.5 * M), ...still(2, 8.8 * B + 19 * 3.5 * M), 98 * M, 98 * M, 98.01 * M, 98.01 * M, 8.8 * B + 25 * 3.5 * M, 8.8 * B + 26 * 3.5 * M], 20 * M));
  assert.equal(h.some(d => d.fell), false);
  assert.equal(deltaOver(h, 7, 'views')!.delta, 21.5 * M, 'six days of the 21M that came in over seven, then 3.5M');
  const real = settleTotals(saved([...still(8, 185 * M), ...Array.from({ length: 12 }, (_, i) => 44 * M + i * 30_000)]));
  assert.equal(real.filter(d => d.fell).length, 1, 'one that stays down is real');
});
