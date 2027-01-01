import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyViews, gained, weekly } from '../dailyViews';
import { groups, labels, nameOf, namesApart, scale, ticks } from '../behaviourGraph';
import type { ClassifiedUpload } from '../formatClassifier';

const readings = (rows: [string, number][]) => rows.map(([ts, views]) => ({ ts, views }));
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));

test('a total that sits still and then jumps is spread over the days it covers', () => {
  // Kings of Leon, July 2026: still from the 12th, then up 11.8M on the 29th.
  const still = range('2026-07-12', 17).map(d => [d, 100_000_000] as [string, number]);
  const days = dailyViews(readings([['2026-07-10', 98_000_000], ['2026-07-11', 98_000_000], ...still, ['2026-07-29', 111_780_751], ['2026-07-30', 111_780_751]]));
  assert.equal(days[0].date, '2026-07-13'); assert.equal(days.length, 17);
  assert.ok(days.every(d => Math.round(d.views!) === 692_985), 'never zero, never a spike');
  assert.equal(days[days.length - 1].date, '2026-07-29', 'the 30th isn’t in yet, which isn’t the same as nobody watching');
});

test('the first rise is left out, and a total that goes down is a gap', () => {
  const days = dailyViews(readings([['2026-11-24', 10], ['2026-11-25', 4_000_010], ['2026-11-26', 4_000_110], ['2026-11-27', 4_000_050], ['2026-11-28', 4_000_150]]));
  assert.deepEqual(days, [{ date: '2026-11-26', views: 100 }, { date: '2026-11-27', views: null }, { date: '2026-11-28', views: 100 }]);
  assert.deepEqual(dailyViews([]), []);
});

test('a week is only added up once all of it is in', () => {
  const days = range('2026-10-01', 9).map(date => ({ date, views: 10 }));
  assert.equal(gained(days, '2026-10-01', 7), 70); assert.equal(gained(days, '2026-10-05', 7), null);
  assert.deepEqual(weekly(days).map(d => d.week).slice(0, 4), [null, null, null, 10]);
});

const up = (title: string, date: string, viewCount: number) => ({ id: title + date, title, publishedAt: date, viewCount, formatMeta: { label: /live/i.test(title) ? 'Live Performance' : 'Visualiser' } }) as unknown as ClassifiedUpload;
test('round lines, months along the bottom, and names that never touch', () => {
  assert.deepEqual(scale(1_500_000).lines, [500_000, 1_000_000, 1_500_000]);
  for (const max of [7, 90, 1234, 642_000, 9_900_000]) assert.ok(scale(max).lines.length >= 2 && scale(max).lines.length <= 4, String(max));
  assert.deepEqual(ticks('2026-07-02', '2027-01-01', 900).map(t => t.label), ['Aug', 'Sept', 'Oct', 'Nov', 'Dec', 'Jan']);
  assert.ok(ticks('2026-12-02', '2027-01-01', 300).length <= 6);
  const x = (d: string) => (Date.parse(d) - Date.parse('2026-09-01')) / 86_400_000 * 5;
  const marks = groups([up('A - Rose (Visualizer)', '2026-11-06', 900), up('A - The Hand (Visualizer)', '2026-11-06', 50), up('A - Rose (Live)', '2026-11-09', 1000), up('A - Koysar', '2026-10-16', 3000), up('A - Cold Blue Dawn', '2026-10-20', 2000)], x, 12);
  assert.deepEqual(marks.map(m => m.uploads.length), [1, 1, 2, 1]);
  assert.deepEqual(labels(marks, 'A', 400).map(l => l.text), ['Koysar', 'Rose'], 'one name each, most watched first, and none on top of another');
});

test('a video is called by its song, or by the start of its own title', () => {
  const name = (title: string) => nameOf(up(title, '2026-07-05', 1), 'Kings of Leon');
  assert.equal(name('Kings of Leon - Cold Blue Dawn (Visualizer)'), 'Cold Blue Dawn');
  assert.equal(name('Kins of Leon - Forever Endeavor (Visualizer)'), 'Forever Endeavor');
  assert.equal(name('Happy Birthday USA! And thank you Manchester - what a night!'), 'Happy Birthday USA!…');
  assert.equal(name('Kings Of Leon Live from Apple Music Hall | Apple Music'), 'Live from Apple…');
  assert.deepEqual(namesApart([up('A - Rose (Live)', '2026-11-09', 2), up('A - Rose (Visualizer)', '2026-11-06', 1), up('A - Koysar', '2026-11-06', 1)], 'A'), ['Rose, live performance', 'Rose, visualiser', 'Koysar']);
});
