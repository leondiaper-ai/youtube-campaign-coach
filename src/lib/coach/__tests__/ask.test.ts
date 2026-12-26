import assert from 'node:assert/strict';
import { ASK_BUDGET, ASK_HOLD, askCost, askFacts, unbacked } from '../ask';
import { askIdeas } from '../askIdeas';
import type { LandingModel } from '../landingModel';

const upload = (id: string, title: string, views: number | null, shape: 'long' | 'short' = 'long') => ({ id, title, publishedAt: '2026-11-20T00:00:00Z', views, shape, format: shape === 'short' ? 'Short' : 'Lyric video' });
const action = { id: 'secret-id', slotId: 's', label: 'Post a live version', context: 'Second Song', state: 'due', reason: 'Seven days on', window: '7 to 14 days after', targetDate: '2026-12-30', canPlan: true, inPlan: false, unplannedState: 'due', evidence: [] };
const model = {
  completed: false, artist: 'Test Artist', project: 'Album', today: '2026-12-26', phase: 'follow-up', health: 'Behind', healthDetail: '', nextMoment: { name: 'Second Song', date: '2027-01-15', id: 'n' },
  figures: [{ value: '2.3M', label: 'Campaign views', period: 'since 1 Oct' }], metrics: [{ id: 'm', label: 'Release videos', full: { observed: 1, target: 3 }, due: { observed: 1, target: 2 }, review: [], pending: 0, unverified: 0 }],
  actions: [action], timeline: [{ id: 't', title: 'First Song', date: '2026-11-20', state: 'past', kind: 'single', phases: [{ phase: 'release', guidance: '', uploads: [upload('abc123', 'First Song (Lyric Video)', 1_234_567)], action }] }],
  assets: [upload('abc123', 'First Song (Lyric Video)', 1_234_567)], historical: [], leading: null, launch: null, fan: null, coverage: '', trackingComplete: true,
} as unknown as LandingModel;

const facts = askFacts(model, [], { lastUploadDaysAgo: 4, uploads30d: 9 }), text = JSON.stringify(facts);
assert(text.includes('First Song (Lyric Video)') && text.includes('1.2M views') && text.includes('2027-01-15'), 'it knows the song, the views and the date');
assert(text.includes('Post a live version: due now'), 'it knows what is still to come');
assert(!text.includes('abc123') && !text.includes('secret-id'), 'ids stay out: they cost money and mean nothing');

assert.deepEqual(unbacked('It has 1.2M views and 2.3M across the campaign, out on 15 January 2027.', text), []);
assert.deepEqual(unbacked('Aim for 48% more, from 1.2M.', text), ['48%'], 'a figure we never gave is flagged');

// The money: an ordinary question is about a penny and a half, and the most one can cost is what we set aside.
assert(askCost(5000, 600) < 0.02);
assert(askCost(9000, 3500) <= ASK_HOLD, 'the hold covers the longest answer');
assert(ASK_BUDGET <= 6, 'Leon agreed £5. Ask him before raising it.');

assert.equal(askIdeas(model).length, 3);
assert(askIdeas({ ...model, completed: true })[0].includes('next time'));
console.log('Ask: facts, figures and spending checks passed.');
