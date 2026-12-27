import test from 'node:test';
import assert from 'node:assert/strict';
import { allFull, bestFull, called, pace, type KindRow } from '../behaviourWords';

const row = (format: KindRow['format'], count: number, avgViews: number): KindRow => ({ format, meta: { isLongform: format !== 'short' }, count, avgViews, totalViews: count * avgViews });

test('one kind of video on its own is never called the best', () => {
  assert.equal(bestFull([row('bts', 3, 101_000), row('short', 6, 647_000)]), null);
  assert.equal(bestFull([row('bts', 3, 101_000), row('live', 1, 900_000)]), null);
  assert.equal(bestFull([row('bts', 3, 100), row('live', 2, 900)])!.name, 'live videos');
  assert.equal(bestFull([row('longform', 3, 1000), row('live', 2, 900)]), null);
});

test('full videos are averaged together, without the Shorts', () => {
  assert.deepEqual(allFull([row('bts', 3, 100), row('live', 1, 500), row('short', 6, 9000)]), { avg: 200, count: 4 });
  assert.equal(allFull([row('short', 6, 9000)]), null);
});

test('how often counts the quiet days too', () => {
  assert.equal(pace(9, 24), 'About one upload every 3 days');
  assert.equal(pace(24, 24), 'About one upload a day');
  assert.equal(pace(65, 30), 'About 2 uploads a day');
});

test('a long title is cut at a word', () => {
  assert.equal(called('Short one'), '“Short one”');
  assert.equal(called('Bleachers - Merry Christmas, Please Don’t Call (Live From The Stone Pony)'), '“Bleachers - Merry Christmas, Please Don’t Call (Live From…”');
});
