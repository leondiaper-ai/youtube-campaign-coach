import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RecentUpload } from '../../artists';
import { forYouTube } from '../forYouTube';
import type { LandingModel, TimelineItem } from '../landingModel';
import { premiereFor, premiereLine, premiereWords, withPremieres } from '../premiere';

const single = (title: string, date: string, over = {}) => ({ id: 'release-' + title, title, date, state: 'upcoming', kind: 'single', phases: [], ...over }) as TimelineItem;
const song = single('Royal Blue', '2027-01-08'), other = single('Red Sea', '2027-01-09');
const up = (title: string, scheduledStart: string | null, over = {}) => ({ id: title, title, live: 'upcoming', scheduledStart, durationSec: 200, publishedAt: '2026-12-26T10:00:00Z', ...over }) as RecentUpload;
const ask = (today: string, uploads: RecentUpload[] = [], over = {}, item = song) =>
  premiereFor(item, { uploads, others: [song, other], today, now: Date.parse(today + 'T09:00:00Z'), sure: true, subs: 500_000, ...over });
const SET = up('CHVRCHES - Royal Blue (Official Music Video)', '2027-01-08T17:00:00Z');

test('it reminds, then flags, then says today', () => {
  assert.equal(ask('2026-12-24'), undefined);
  assert.equal(ask('2026-12-25')?.state, 'prepare');
  assert.equal(ask('2026-12-31')?.state, 'prepare');
  assert.equal(ask('2027-01-01')?.state, 'due');
  assert.equal(ask('2027-01-07')?.state, 'late');
  assert.equal(ask('2026-12-27')?.setBy, '2027-01-01');
});
test('one that is set says when, in UK time', () => {
  const p = ask('2027-01-02', [SET])!;
  assert.equal(p.state, 'set');
  assert.equal(premiereWords(p, 'Royal Blue').line, 'Fri 8 Jan, 5pm UK time.');
  assert.match(premiereWords(ask('2026-12-27', [up('Royal Blue', '2027-06-01T11:30:00Z')], {}, single('Royal Blue', '2027-06-01'))!, 'x').line, /12:30pm/);
});
test('one set for the wrong day says so', () => assert.match(premiereWords(ask('2027-01-02', [up('Royal Blue', '2027-01-11T17:00:00Z')])!, 'Royal Blue').line, /3 days after release day/));
test('what does not count as the Premiere', () => {
  for (const u of [up('Royal Blue (Trailer)', '2027-01-08T17:00:00Z'), up('Live from Glasgow', '2027-01-08T17:00:00Z', { durationSec: 0 }), up('Red Sea', '2027-01-08T17:00:00Z'),
    up('Royal Blue', '2027-01-02T08:00:00Z'), up('Royal Blue', null), up('Royal Blue', '2027-01-08T17:00:00Z', { live: 'none' })]) assert.equal(ask('2027-01-02', [u])?.state, 'due', u.title);
});
test('an untitled one on the day counts', () => assert.equal(ask('2027-01-02', [up('New video', '2027-01-08T17:00:00Z')])?.state, 'set'));
test('a small channel is not nagged, and is still told when one is set', () => {
  assert.equal(ask('2027-01-02', [], { subs: 9_000 }), undefined);
  assert.equal(ask('2027-01-02', [SET], { subs: 9_000 })?.state, 'set');
});
test('a partial reading never says it is not set', () => {
  const words = premiereWords(ask('2027-01-02', [], { sure: false })!, 'Royal Blue');
  assert.equal(words.head, 'Check the Premiere');
  assert.match(words.line, /we can’t see one yet/);
});

const action = { id: 'a', slotId: song.id + '-video', label: 'Confirm the release video', context: 'Royal Blue', reason: 'x' };
const model = (today: string) => ({ completed: false, today, actions: [action], figures: [], metrics: [], timeline: [{ ...song, phases: [{ phase: 'release', guidance: '', uploads: [], action }] }] }) as unknown as LandingModel;
const run = (today: string, uploads: RecentUpload[] = []) => withPremieres(model(today), { uploads, now: Date.parse(today + 'T09:00:00Z'), sure: true, subs: 500_000 });
test('the next step follows it', () => {
  assert.equal(run('2026-12-27').actions[0].label, 'Confirm the release video');
  assert.equal(run('2026-12-27').actions[0].reason, 'Lock the main video, then set the Premiere by 1 Jan.');
  assert.equal(run('2027-01-03').actions[0].label, 'Set the Premiere');
  assert.equal(run('2027-01-03', [SET]).actions.length, 0);
});
test('YouTube sees one that is set, and never that one is missing', () => {
  assert.equal(forYouTube(run('2027-01-03')).timeline[0].premiere, undefined);
  assert.equal(forYouTube(run('2027-01-03', [SET])).timeline[0].premiere?.state, 'set');
});
test('inside the release it is one short line', () => {
  assert.equal(premiereLine(ask('2026-12-27')!), 'Set it by 1 Jan.');
  assert.equal(premiereLine(ask('2027-01-03', [], { checked: '2027-01-03' })!), 'Not on the channel as of 3 Jan. 5 days to go.');
  assert.equal(premiereLine(ask('2027-01-03', [SET])!), 'Fri 8 Jan, 5pm UK time.');
});
