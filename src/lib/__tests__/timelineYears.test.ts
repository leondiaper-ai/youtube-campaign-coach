import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTimeline } from '../planEngine';

const read = (typed: string, ...lines: string[]) =>
  parseTimeline(lines.map(line => `${line} - Single release`).join('\n'), new Date(`${typed}T00:00:00Z`)).map(event => event.dateISO);

test('a yearless plan stays together in one campaign', () => {
  const spring = ['Jan 15', 'Feb 19', 'April 2', 'April 30', 'May 4', 'May 7'];
  const expected = ['2027-01-15', '2027-02-19', '2027-04-02', '2027-04-30', '2027-05-04', '2027-05-07'];
  for (const typed of ['2026-09-15', '2026-10-01', '2026-10-20', '2026-11-15', '2026-12-23', '2027-01-05'])
    assert.deepEqual(read(typed, ...spring), expected, typed);
  assert.deepEqual(read('2026-12-23', 'June 11', 'July 16', 'Sep 3'), ['2027-06-11', '2027-07-16', '2027-09-03']);
});

test('a plan typed in January can run to the end of the year', () => {
  assert.deepEqual(read('2027-01-05', 'Mar 5', 'June 11', 'Sep 3', 'Nov 5'), ['2027-03-05', '2027-06-11', '2027-09-03', '2027-11-05']);
  assert.deepEqual(read('2027-01-05', 'Sep 3'), ['2027-09-03']);
});

test('singles already out stay in the past and the plan crosses New Year', () => {
  assert.deepEqual(read('2026-12-04', 'Sep 10', 'Oct 15', 'Jan 8', 'Mar 5'), ['2026-09-10', '2026-10-15', '2027-01-08', '2027-03-05']);
  assert.deepEqual(read('2027-01-05', 'Nov 6', 'Jan 22', 'Mar 12'), ['2026-11-06', '2027-01-22', '2027-03-12']);
  assert.deepEqual(read('2026-12-23', 'Nov 20', 'Dec 11'), ['2026-11-20', '2026-12-11']);
});

test('a stated year is always kept and guides the lines around it', () => {
  assert.deepEqual(read('2026-12-23', '2026-06-11', '2026-07-16'), ['2026-06-11', '2026-07-16']);
  assert.deepEqual(read('2026-12-23', '3 Dec', '15 Jan 2027', '19 Feb'), ['2026-12-03', '2027-01-15', '2027-02-19']);
  assert.deepEqual(read('2026-10-01', '20 Nov 2026', '3 Dec', 'Jan 15'), ['2026-11-20', '2026-12-03', '2027-01-15']);
});

test('a list typed slightly out of order keeps one year', () => {
  assert.deepEqual(read('2026-12-23', 'May 7', 'April 2', 'Feb 19'), ['2027-02-19', '2027-04-02', '2027-05-07']);
});

test('impossible dates and blank timelines are ignored', () => {
  assert.deepEqual(read('2026-12-23', 'Feb 31', 'March 5'), ['2027-03-05']);
  assert.deepEqual(read('2026-12-23', 'Feb 29', 'March 5'), ['2027-03-05']);
  assert.deepEqual(parseTimeline('', new Date('2026-12-23T00:00:00Z')), []);
});
