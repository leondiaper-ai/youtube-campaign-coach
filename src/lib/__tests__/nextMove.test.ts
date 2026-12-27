import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMove, shortName, type Mover, type NextMoveInput } from '../nextMove';
import { groupWeeklyInsights } from '../weeklyInsights';
import { readLately } from '../videoMomentum';
import type { RecentUpload } from '../artists';

const now = Date.parse('2026-12-27T12:00:00Z'), ago = (d: number) => new Date(now - d * 86_400_000).toISOString();
let n = 0;
const up = (title: string, days: number, durationSec = 200, viewCount = 1000) => ({ id: `v${n++}`, title, publishedAt: ago(days), durationSec, viewCount, live: 'none' }) as unknown as RecentUpload;
const moved = (u: RecentUpload, gain: number): Mover => ({ id: u.id, title: u.title, gain, publishedAt: u.publishedAt });
const ask = (uploads: RecentUpload[], movers: Mover[], more: Partial<NextMoveInput> = {}) => nextMove({ artist: 'Elyanna اليانا', uploads, movers, uploads30: 4, now, ...more });

const video = up('Elyanna - Ghazali (Official Music Video)', 50), lyric = up('Elyanna - Ghazali (Official Lyric Video)', 44);
const short = up('33M views on YouTube for the “Ghazali” music video in one month!!!', 12, 20);

test('a song name comes out without the artist or the label on the end, in either spelling of the artist', () => {
  assert.equal(shortName('Elyanna - Ghazali (Official Music Video)', 'Elyanna اليانا'), 'Ghazali');
  assert.equal(shortName('Artist - Song ft. Guest (Official Video) [4K]', 'Artist'), 'Song');
  assert.equal(shortName('So much fun showing everyone the making of our new video', 'Artist'), null);
});

test('it never suggests making something that is already out', () => {
  assert.equal(ask([video], [moved(video, 11_000_000)])?.title, 'Make a Short from “Ghazali”');
  const all = ask([video, lyric, short], [moved(video, 11_000_000), moved(short, 443_000)]);
  assert.equal(all?.title, 'Film a live version of “Ghazali”');
  assert.match(all!.why, /^It gained 11M views this week\./);
  assert.equal(ask([video, lyric, short, up('Elyanna - Ghazali (Live)', 5)], [moved(video, 11_000_000)])?.title, 'Keep “Ghazali” going with a new Short');
});

test('a lyric video is only suggested to a channel that makes them', () => {
  assert.equal(ask([video, short], [moved(video, 9000)])?.title, 'Film a live version of “Ghazali”');
  assert.equal(ask([video, short, up('Elyanna - Bosa (Official Lyric Video)', 90)], [moved(video, 9000)])?.title, 'Make a lyric video for “Ghazali”');
});

test('a new release with no Short found comes first', () => {
  const stack = { song: 'Bosa', formats: ['Video', 'Lyric'], shorts: 0, firstAt: ago(10), latestAt: ago(9) } as NextMoveInput['stack'];
  const bosa = up('Elyanna - Bosa (Official Music Video)', 10);
  const move = ask([video, bosa], [moved(video, 11_000_000)], { stack });
  assert.equal(move?.title, 'Make a Short from “Bosa”');
  assert.equal(move?.video?.id, bosa.id);
});

test('an old song that is moving points at the newest one', () => {
  const old = up('Elyanna - Ala Bali (Official Music Video)', 900);
  assert.equal(ask([video, old], [moved(old, 90_000)])?.title, 'Point viewers to “Ghazali”');
});

test('a quiet channel is told so once, and one with nothing to go on gets no block', () => {
  assert.deepEqual(ask([], [], { uploads30: 0, lastUploadDays: 48, views7: 26_000 }), { title: 'Post a Short this week', why: 'There’s been nothing new for 48 days. The channel still had 26K views this week.' });
  assert.equal(ask([video], []), null);
  assert.equal(ask([video], [moved(video, 40)]), null);
});

test('it only says what the figures show, never why', () => {
  assert.match(ask([video], [moved(video, 9000)], { viewsWoW: -53 })!.why, /^Views are down 53% on last week\. It gained 9K views this week/);
});

test('a week that ended a while ago isn’t called this week', () => {
  const series = (days: number) => ({ observations: [{ ts: ago(days).slice(0, 10), views: 1 }] }) as unknown as Parameters<typeof readLately>[0];
  assert.equal(readLately(series(1), now), true); assert.equal(readLately(series(12), now), false); assert.equal(readLately(null, now), false);
});

test('Channel Health names each artist once and keeps the rest of what it found', () => {
  const groups = groupWeeklyInsights([{ slug: 'a', text: 1 }, { slug: 'b', text: 2 }, { slug: 'a', text: 3 }]);
  assert.equal(groups.length, 2); assert.equal(groups[0].related.length, 1);
});
