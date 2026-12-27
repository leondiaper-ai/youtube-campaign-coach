import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import DECKS from '../../../public/intelligence/advice.json';
import { adviceFor } from '../deepDiveAdvice';
import type { RecentUpload } from '../artists';

const up = (title: string, publishedAt = '2026-12-20T12:00:00Z', durationSec = 200) => ({ id: title, title, publishedAt, durationSec, viewCount: 1, live: 'none' }) as unknown as RecentUpload;

test('every deep dive on the hub has its advice, and opens the same deck', () => {
  const hub = readFileSync('public/intelligence/index.html', 'utf8');
  const listed = Array.from(hub.matchAll(/\{ name:'([^']+)',\s*href:'([^']+)'/g));
  assert.ok(listed.length > 25);
  for (const [, name, href] of listed) assert.equal(adviceFor(name)?.href, href, `${name} is on the hub and has no advice, or a different link`);
});

test('the hub is public, so the advice has no figures or dates in it', () => {
  for (const deck of DECKS) for (const tip of deck.do) assert.ok(!/\d|%|£|\$/.test(tip.say) && tip.say.length < 110, tip.say);
});

test('advice goes once it’s been done, and a Short doesn’t count', () => {
  const first = (uploads: RecentUpload[]) => adviceFor('Elyanna اليانا', uploads)!.tips[0];
  assert.match(first([up('Elyanna - Ghazali (Official Music Video)')]), /^Add the Arabic spelling/);
  assert.match(first([up('Elyanna - غزالي', '2026-12-20T12:00:00Z', 20)]), /^Add the Arabic spelling/);
  assert.doesNotMatch(first([up('Elyanna - Ghazali | اليانا - غزالي (Official Music Video)')]), /Arabic spelling/);
  const live = (at: string) => adviceFor('IDLES', [up('IDLES - Danny Nedelko (Live at Brixton)', at)])!.tips.some(t => /full live performance/.test(t));
  assert.equal(live('2026-09-01T12:00:00Z'), true); assert.equal(live('2026-12-01T12:00:00Z'), false);
  assert.ok(adviceFor('KayMuni Official') && adviceFor('Nobody We Know') === null);
});
