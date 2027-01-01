import test from 'node:test';
import assert from 'node:assert/strict';
import { rankWeeklyVideoGains } from '../weeklyVideoRanking';
import { isQuotaError } from '../youtube';
import type { TopVideo } from '@/components/ChannelHealthBoard';
import type { VideoSeries } from '../videoSnapshots';

const today = new Date().toISOString().slice(0, 10), back = (n: number) => new Date(Date.parse(today) - n * 86_400_000).toISOString();
/** `views` runs from the oldest day to today. */
const video = (id: string, age: number, views: number[]) => ({
  v: { videoId: id, title: id, artistName: 'A', artistSlug: 'a', views: views[views.length - 1], velocity: 0, publishedAt: back(age), daysAgo: age, isShort: false } as TopVideo,
  s: { videoId: id, publishedAt: back(age), observations: views.map((n, i) => ({ ts: back(views.length - 1 - i).slice(0, 10), views: n, likes: null, comments: null })) } as VideoSeries,
});
const rank = (all: ReturnType<typeof video>[]) => rankWeeklyVideoGains(all.map(x => x.v), new Map(all.map(x => [x.v.videoId, x.s])));

test('this week’s release is in the week’s best, with every view it has', async () => {
  const [first, second, ...rest] = await rank([video('old', 40, Array.from({ length: 15 }, (_, i) => 900_000 + i * 1000)), video('new', 3, [200_000, 500_000, 700_000])]);
  assert.deepEqual([first.videoId, first.velocity, first.newEntry], ['new', 700_000, true]);
  assert.deepEqual([second.videoId, second.velocity, second.newEntry], ['old', 7000, undefined]);
  assert.equal(rest.length, 0);
});

test('an older video with one reading is left out: we can’t know its week', async () => {
  assert.deepEqual(await rank([video('old', 40, [5_000_000])]), []);
});

test('only running out of YouTube allowance stops the morning', () => {
  assert.equal(isQuotaError('403 {"error":{"errors":[{"reason":"quotaExceeded"}]}}'), true);
  assert.equal(isQuotaError('403 {"error":{"message":"The request cannot access user rating information.","errors":[{"domain":"youtube.video","reason":"forbidden"}]}}'), false);
  assert.equal(isQuotaError('404 no channel UCx403abc'), false);
});
