import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forYouTube } from '../forYouTube';
import type { LandingModel } from '../landingModel';

const late = { id: 'a', slotId: 'song-follow-up', state: 'overdue', label: 'Plan a follow-up video', context: 'Song', reason: 'SECRET NOTE' };
const model = {
  completed: false, artist: 'X', project: 'P', today: '2026-12-27', phase: null, health: 'SECRET NOTE', healthDetail: 'SECRET NOTE', coverage: 'SECRET NOTE',
  nextMoment: { name: 'Next song', date: '2027-01-08', id: 'n' },
  figures: [{ value: '2M', label: 'Campaign views', period: 'since 17 Sept' }, { value: '3', label: 'Channel Shorts, last 28 days', period: 'SECRET NOTE' }],
  metrics: [{ id: 'm', label: 'SECRET NOTE', review: [late] }], actions: [late],
  timeline: [{ id: 's', title: 'Song', date: '2026-11-20', state: 'past', kind: 'single', note: 'SECRET NOTE', phases: [
    { phase: 'release', guidance: 'SECRET NOTE', uploads: [{ id: 'v1' }], note: { label: 'SECRET NOTE', state: 'overdue' } },
    { phase: 'follow-up', guidance: 'SECRET NOTE', uploads: [], action: late },
  ] }],
  assets: [{ id: 'v1' }], historical: [], leading: { id: 'v1' }, launch: { comparison: { note: 'SECRET NOTE' } }, fan: null, trackingComplete: true,
} as unknown as LandingModel;

test('what YouTube is sent holds none of our notes', () => {
  assert(!JSON.stringify(forYouTube(model)).includes('SECRET NOTE'));
});
test('it still holds the campaign', () => {
  const out = forYouTube(model);
  assert.equal(out.nextMoment?.name, 'Next song');
  assert.deepEqual(out.figures.map(f => f.label), ['Campaign views']);
  assert.deepEqual(out.timeline[0].phases.map(p => p.uploads.length), [1], 'a stage with only a note in it goes');
  assert.equal(out.assets.length, 1);
});
test('the team’s own page is untouched', () => {
  forYouTube(model);
  assert.equal(model.actions.length, 1);
  assert.equal(model.timeline[0].phases.length, 2);
});
