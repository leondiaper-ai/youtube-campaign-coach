import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveFromLive, subsReadFlat, subsStep } from '../artists';
import { computeConversion } from '../conversion';
import { getCampaignSignal } from '../youtubeGrowthOS';

test('the rounding step matches YouTube’s three significant figures', () => {
  assert.deepEqual([999, 1_900, 80_000, 178_000, 2_600_000, 13_000_000].map(subsStep), [1, 10, 100, 1_000, 10_000, 100_000]);
});

test('a zero on a rounded count is never called flat unless a gain would have shown', () => {
  assert.equal(subsReadFlat(13_000_000, 0, 7_500_000), false);
  assert.equal(subsReadFlat(178_000, -1_000, 152_900), false);
  assert.equal(subsReadFlat(6_000, 0, 12_000), true);
  assert.equal(subsReadFlat(6_000, 20, 12_000), false);
  assert.equal(subsReadFlat(6_000, null, 12_000), false);
});

test('a busy big channel is judged on what we can see', () => {
  const live = { subs: 13_000_000, views: 1, uploads30d: 56, lastUploadAt: new Date().toISOString() } as Parameters<typeof deriveFromLive>[0];
  assert.equal(deriveFromLive(live, { subs7Delta: 0, views7Delta: 7_500_000 })?.status, 'HEALTHY');
  assert.equal(deriveFromLive({ ...live, subs: 6_000 }, { subs7Delta: 0, views7Delta: 12_000 })?.status, 'WEAK CONVERSION');
});

test('conversion is not banded when rounding is bigger than the band', () => {
  const day = (ago: number, subs: number, views: number) => ({ ts: new Date(Date.now() - ago * 86_400_000).toISOString(), subs, views });
  const at = (subs: number, views: number) => computeConversion([day(8, subs, 0), day(0, subs, views)] as Parameters<typeof computeConversion>[0], 7);
  assert.equal(at(13_000_000, 7_500_000).insufficientReason, 'rounded-subs');
  assert.equal(at(6_000, 12_000).band, 'WEAK');
});

test('a campaign is not told it is failing to convert on a missing reading', () => {
  const signal = getCampaignSignal({ hasActiveCampaign: true, views7d: 50_000, subscribers7d: null, uploads30d: 6 } as unknown as Parameters<typeof getCampaignSignal>[0]);
  assert.notEqual(signal.signal, 'WEAK_CONVERSION');
});
