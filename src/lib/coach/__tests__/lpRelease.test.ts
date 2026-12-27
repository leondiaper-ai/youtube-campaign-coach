import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatePlan, parseTimeline } from '../../planEngine';
import type { SavedPlan } from '../../planStore';
import { repairLpAsSingle } from '../repairVaccinesSchedule';
import { isAlbumRelease, isSingleRelease, trackName } from '../roadmap';
import { buildUploadSchedule } from '../uploadSchedule';

const TIMELINE = '2026-10-02 - First Song - Single + LP Announce\n2026-11-20 - Second Song - Single, 7", Music Video\n2027-01-08 - Third Song - Single\n2027-01-22 - The Record - LP Release';
const kinds = (text: string) => parseTimeline(text).map(event => event.kind);

test('an LP is an album, and a single that announces one is still a single', () => {
  assert.deepEqual(kinds(TIMELINE), ['singleRelease', 'singleRelease', 'singleRelease', 'albumRelease']);
  assert.deepEqual(kinds('2027-02-01 - Chalk single release & LP announce'), ['singleRelease']);
  const lp = { kind: 'singleRelease', title: 'The Record - LP Release' };
  assert(isAlbumRelease(lp) && !isSingleRelease(lp));
  assert.equal(trackName(lp.title), 'The Record');
});

// As it was saved before: the LP filed as a single.
const plan = generatePlan(TIMELINE, 'Band', null, null, 'Band Campaign')!;
const old = JSON.parse(JSON.stringify({ slug: 'band', artist: 'Band', campaignName: 'Band Campaign', channelCtx: null, timelineText: TIMELINE, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z',
  plan: { ...plan, events: plan.events.map((event, i) => i === 3 ? { ...event, kind: 'singleRelease', scale: 'major', videoId: 'abc' } : event) } })) as SavedPlan;
old.plan.weeks[1].actions.push({ title: 'Our own idea', format: 'short', day: 0, dateISO: '2026-10-03', custom: true });
const ticked = old.plan.weeks.flatMap(week => week.actions).find(action => !action.custom)!;
ticked.completed = true;

test('an older plan gets its album back, with what the team added', () => {
  const copy = JSON.stringify(old), fixed = repairLpAsSingle(old);
  assert.equal(JSON.stringify(old), copy, 'the saved plan is left alone');
  assert.equal(fixed.plan.events[3].kind, 'albumRelease');
  assert.equal(fixed.plan.events[3].videoId, 'abc');
  assert.deepEqual(fixed.plan.events.map(event => event.dateISO), old.plan.events.map(event => event.dateISO));
  const actions = fixed.plan.weeks.flatMap(week => week.actions);
  assert.equal(actions.filter(action => action.title === 'Our own idea').length, 1);
  assert(actions.some(action => action.completed && action.title === ticked.title));
  assert.equal(repairLpAsSingle(fixed), fixed, 'once is enough');
});
test('and runs six weeks past the record', () => {
  const { scope } = buildUploadSchedule({ plan: repairLpAsSingle(old).plan });
  assert.equal(scope.albumDate, '2027-01-22');
  assert.equal(scope.postAlbum?.end, '2027-03-05');
});
