import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPerformance, kindOf } from '../formatPerformance';
import { isStale, nextHistories } from '../catalogueCollect';
import type { RecentUpload } from '../artists';

test('real titles land in the right kind', () => {
  const real: [string, ReturnType<typeof kindOf>][] = [
    ['Pendulum - Witchcraft (Official Video)', 'OFFICIAL_VIDEO'],
    ['Pendulum & Armin van Buuren - Sound of You, Live at Tomorrowland (Official Video)', 'OFFICIAL_VIDEO'],
    ['Pendulum Live @ Reading Festival 2022', 'LIVE'], ['Pendulum DJ Set @ Rampage 2022', 'LIVE'],
    ['Pendulum - \'The Catalyst\' (Live Lounge Performance)', 'LIVE'], ['The Vaccines - Blow It Up (Later Live With Jools Holland)', 'LIVE'],
    ['Pendulum - Hold Your Colour (Noisia remix)', 'REMIX'], ['Pendulum & Scarlxrd - \'Mercy Killing\' (Live Visualiser)', 'VISUALIZER'],
    ['Pendulum & AWOLNATION - Guiding Lights (Official Lyric Video)', 'LYRIC_VIDEO'], ['Pendulum - The Making of Witchcraft', 'BTS'],
    ['Rianne Downey - Once (Live Acoustic Cover)', 'ACOUSTIC'],
    ['Geese - Cobra (Official Audio)', null], ['Pendulum Live DVD Brixton Trailer', null], ['Pendulum - Driver', null],
  ];
  for (const [title, kind] of real) assert.equal(kindOf(title), kind, title);
});

let n = 0;
const up = (title: string, viewCount: number, days = 30) => ({ id: `f${n++}`, title, viewCount, durationSec: 200, publishedAt: new Date(Date.now() - days * 86_400_000).toISOString() }) as unknown as RecentUpload;

test('audio never drags down the main video, and two videos can\'t lead a kind with more behind it', () => {
  const p = formatPerformance([
    ...[900, 1000, 1100].map(v => up('A - Song (Official Video)', v)), ...Array.from({ length: 9 }, () => up('A - Track (Official Audio)', 5)),
    ...[80, 90].map(v => up('A - Song (Lyric Video)', v)), ...[50, 60, 70].map(v => up('A - Song (Live at Brixton)', v)),
  ]);
  assert.equal(p.hero?.median, 1000);
  assert.equal(p.bestSupport?.type, 'LIVE');
  assert.equal(p.clear, false, 'the page names both, because the thinner one is ahead');
});

test('histories: the missing come first, then the oldest, and a fresh one is left alone', () => {
  const now = Date.parse('2027-01-01T12:00:00Z'), ago = (d: number) => new Date(now - d * 86_400_000).toISOString();
  const held = (slug: string, d: number) => ({ slug, handle: '@' + slug, retrieved: 1, capped: false, fetchedAt: ago(d) });
  const who = ['fresh', 'old', 'older', 'pendulum'].map(slug => ({ slug, channelHandle: '@' + slug }));
  assert.deepEqual(nextHistories([...who, { slug: 'nochannel', channelHandle: undefined }], [held('fresh', 3), held('old', 40), held('older', 90)], now).map(a => a.slug), ['pendulum', 'older', 'old']);
  assert.ok(isStale(null, now) && isStale(ago(29), now) && !isStale(ago(27), now));
});
