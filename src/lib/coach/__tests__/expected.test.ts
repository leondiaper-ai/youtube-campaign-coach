import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missingWords, shortfall, tally } from '../expected';
import type { TimelineItem, UploadRef } from '../landingModel';
import type { TimelineUploadGroup } from '../uploadSchedule';

const TODAY = '2026-12-27';
const up = (id: string, shape: 'short' | 'long', format: string, publishedAt: string) => ({ id, title: id, shape, format, publishedAt, views: 1 }) as UploadRef;
const day = (date: string, assetFormat: string, purpose?: string) => ({ date, items: [{ dateISO: date, title: 'x', format: 'video', assetFormat, purpose }] });
const days = [day('2026-11-17', 'short', 'teaser'), day('2026-11-20', 'musicVideo', 'launch'), day('2026-11-23', 'short', 'short'), day('2026-11-27', 'lyric', 'follow-up'),
  day('2026-12-04', 'visualiser', 'follow-up'), day('2026-12-05', 'community'), day('2026-12-08', 'short'), day(TODAY, 'short'), day('2027-01-03', 'performance', 'follow-up')];
const group = { weeks: [days], launchFormat: 'musicVideo', totals: [{ format: 'musicVideo', count: 1 }, { format: 'lyric', count: 1 }, { format: 'visualiser', count: 1 }, { format: 'performance', count: 1 }, { format: 'short', count: 4 }, { format: 'community', count: 1 }] } as unknown as TimelineUploadGroup;
const main = up('main', 'long', 'Music video', '2026-11-20');
const song = (extra: UploadRef[] = [], nearby: UploadRef[] = []) => ({ id: 's', title: 'Song', date: '2026-11-20', state: 'past', kind: 'single', releaseVideoId: 'main', phases: [
  { phase: 'release', guidance: '', uploads: [main] }, { phase: 'follow-up', guidance: '', uploads: extra, channelUploads: nearby },
] }) as TimelineItem;

test('a release says what is due and not there', () => {
  assert.equal(missingWords(shortfall(song(), group, TODAY)), 'lyric video, visualiser and 3 Shorts');
});
test('what is dated today or later is not late', () => {
  const short = shortfall(song(), group, TODAY);
  assert(!short.videos.includes('performance'));
  assert.equal(short.shortsDue, 3);
});
test('what went up comes off the list, named after the song or not', () => {
  const short = shortfall(song([up('l', 'long', 'Lyric video', '2026-11-28')], [up('a', 'short', 'Short', '2026-11-24'), up('b', 'short', 'Short', '2026-12-01')]), group, TODAY);
  assert.equal(missingWords(short), 'visualiser and 1 Short');
});
test('the tally adds up the campaign', () => {
  const t = tally({ timeline: [song()], assets: [main, up('a', 'short', 'Short', '2026-11-24')], today: TODAY }, { s: group })!;
  assert.deepEqual([t.releases.got, t.releases.due], [1, 1]);
  assert.deepEqual([t.followUps.got, t.followUps.due], [0, 2]);
  assert.deepEqual([t.shorts.got, t.shorts.due, t.posts], [1, 3, 1]);
  assert.deepEqual(t.shorts.missing.map(song => song.count), [3]);
});
test('no plan to compare with, no tally', () => assert.equal(tally({ timeline: [], assets: [], today: TODAY }, undefined), null));
