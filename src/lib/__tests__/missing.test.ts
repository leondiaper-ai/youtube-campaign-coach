import test from 'node:test';
import assert from 'node:assert/strict';
import { kindsOut, whatsMissing } from '../missing';
import type { RecentUpload } from '../artists';

const now = Date.parse('2026-12-27T12:00:00Z');
let n = 0;
const up = (title: string, days: number, durationSec = 200) => ({ id: `v${n++}`, title, publishedAt: new Date(now - days * 86_400_000).toISOString(), durationSec, viewCount: 1000, live: 'none' }) as unknown as RecentUpload;
const clips = (title: string) => Array.from({ length: 6 }, (_, i) => up(`${title} ${i}`, 10 + i * 12, 30));
const says = (list: RecentUpload[], whole = true) => whatsMissing(list, whole, now)?.says;

test('a band whose Shorts come from shows, with no full live video lately, is missing live', () => {
  const list = [...clips('Live from NPR Tiny Desk'), up('IDLES - DANCER (Official Video)', 400), up('IDLES - Mother (Live at Le Bataclan)', 2500)];
  assert.equal(says(list), 'Live. There are Shorts from shows, but we can’t find a full live video since February 2020');
  assert.match(says(list.slice(0, 7))!, /we can’t find a full live video$/);
  assert.match(says(list.slice(0, 7), false)!, /in the uploads we can see$/);
});

test('nothing but Shorts, and a kind that stopped while the songs kept coming', () => {
  assert.equal(says([...clips('Hello'), up('A - Song (Official Video)', 200)]), 'Full-length videos. It’s been nothing but Shorts since June 2026');
  const songs = [20, 60, 100].map((d, i) => up(`A - Song ${i} (Official Video)`, d));
  assert.equal(says([...clips('Hello'), ...songs, up('A - Old (Lyric Video)', 300), up('A - Older (Lyric Video)', 400)]), 'Lyric videos. The last one we can find is from March 2026, and 3 songs have come out since');
  const stopped = [...clips('Hello'), ...songs, up('A - Old (Lyric Video)', 300), up('A - Older (Lyric Video)', 400)];
  assert.match(whatsMissing(stopped, true, now, 'LYRIC_VIDEO')!.says, /^Lyric videos, which do well here\. The last one/);
  assert.match(whatsMissing(stopped, true, now, 'LIVE')!.says, /^Lyric videos\. The last one/);
});

test('a channel with nothing obvious missing is told nothing, and so is one we barely know', () => {
  assert.equal(says([...clips('Hello'), up('A - Song (Official Video)', 20), up('A - Song (Live at Home)', 30)]), undefined);
  assert.equal(says([up('A - Song (Official Video)', 900)]), undefined);
});

test('it counts each kind and finds the newest', () => {
  const live = kindsOut([up('A - One (Live at Home)', 90), up('A - Two (Live at Home)', 30), up('Live clip', 5, 20)]).kinds.find(k => k.kind === 'live')!;
  assert.equal(live.count, 2); assert.match(live.newest!.title, /Two/);
});
