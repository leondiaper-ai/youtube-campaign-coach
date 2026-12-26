import test from 'node:test';
import assert from 'node:assert/strict';
import { frameWords, planScenes } from '../planReel';
import type { TimelineUploadGroup } from '../uploadSchedule';

const single = { date: '2027-01-08', title: 'Royal Blue' };
const group = { totals: [], weeks: [[
  { date: '2027-01-05', items: [{ title: 'Royal Blue · teaser cut', format: 'short', dateISO: '2027-01-05', assetFormat: 'short', purpose: 'teaser', single }] },
  { date: '2027-01-08', items: [
    { title: 'Royal Blue · release announcement', format: 'community', dateISO: '2027-01-08', assetFormat: 'community', single },
    { title: 'Royal Blue · music video', format: 'video', dateISO: '2027-01-08', assetFormat: 'musicVideo', purpose: 'launch', single }] },
], [
  { date: '2027-01-15', items: [{ title: 'Royal Blue · lyric video', format: 'video', dateISO: '2027-01-15', assetFormat: 'lyric', purpose: 'follow-up', single }] },
]] } as TimelineUploadGroup;

test('a frame never repeats the song or the format', () => {
  assert.deepEqual(frameWords(group.weeks[0][0].items[0]), { title: 'Teaser cut', note: 'Short' });
  assert.deepEqual(frameWords(group.weeks[0][1].items[1]), { title: 'Music video', note: 'The main video' });
  assert.deepEqual(frameWords({ title: 'Album focus track · visualiser', assetFormat: 'visualiser' }), { title: 'Visualiser', note: 'Album focus track' });
  assert.deepEqual(frameWords({ title: 'Weekly Short · keep the channel moving', assetFormat: 'short' }), { title: 'Keep the channel moving', note: 'Weekly Short' });
  assert.deepEqual(frameWords({ title: 'Weekly community post', assetFormat: 'community' }), { title: 'Weekly community post', note: 'Community post' });
});

test('every planned upload gets one frame, in stage order, with only the release video lit', () => {
  const posted = [{ id: 'a', title: 'Hello', publishedAt: '2026-12-16T10:00:00Z', views: 5, shape: 'short' as const, format: 'Short' }];
  const scenes = planScenes(group, { anchor: '2027-01-08', posted });
  assert.deepEqual(scenes.map(s => [s.name, s.frames.length]), [['Already up', 1], ['Warm-up', 1], ['Release', 2], ['Follow-up', 1]]);
  assert.deepEqual(scenes.flatMap(s => s.frames).filter(f => f.lit).map(f => f.title), ['Music video']);
  assert.equal(scenes[2].frames[0].shape, 'wide');
  assert.deepEqual(planScenes(group, { weekly: true }).map(s => s.name), ['Week 1', 'Week 2']);
});
