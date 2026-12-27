import test from 'node:test';
import assert from 'node:assert/strict';
import { freshLine, heldBack, weekLine, type CardFacts } from '../campaignCardWords';

const card = (over: Partial<CardFacts> = {}): CardFacts => ({ campaignSignal: 'NEEDS_SUPPORT', subs7Delta: null, views7Shown: true, stale: false, hasLastKnownGood: true, limited: false, ...over });

test('a hidden subscriber change is not a campaign that needs support', () => {
  assert.equal(weekLine(card()), '');
  assert.equal(weekLine(card({ subs7Delta: -100 })), 'It lost a few subscribers this week.');
  assert.equal(weekLine(card({ campaignSignal: 'CONVERTING', subs7Delta: 20 })), 'Views are turning into subscribers.');
});

test('it only talks about old figures when one is missing or old', () => {
  assert.equal(freshLine(card({ stale: true, lastKnownGoodDaysAgo: 0 })), '');
  assert.equal(freshLine(card({ stale: true, lastKnownGoodDaysAgo: 0, views7Shown: false })), 'This week’s views aren’t in yet.');
  assert.match(freshLine(card({ stale: true, lastKnownGoodDaysAgo: 2 })), /2 days ago/);
});

test('what holds a group back is worded as a problem, and leaves out anyone doing it', () => {
  const b = (name: string, blocker: string, campaignSignal: CardFacts['campaignSignal'] = 'NEEDS_SUPPORT') => ({ name, blocker, campaignSignal });
  assert.equal(heldBack([b('Beth', 'AUDIENCE_CONNECTION_GAP'), b('Tom', 'AUDIENCE_CONNECTION_GAP', 'CONVERTING'), b('Ann', 'NONE')]), null);
  assert.equal(heldBack([b('Beth', 'CADENCE_GAP'), b('Tom', 'CADENCE_GAP', 'CONVERTING')]), 'Holding a few back: not enough is going up. Beth, Tom.');
});
