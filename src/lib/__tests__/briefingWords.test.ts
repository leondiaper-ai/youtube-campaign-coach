import assert from 'node:assert/strict';
import { inDays, madeLately, releaseKind, spotlightWords } from '../briefingWords';

assert.equal(releaseKind('Amsterdamage - LP Release', 'New Single'), 'Album', 'an LP is not a single, however it was filed');
assert.equal(releaseKind('Album - Blue Reservoir', 'Content Moment'), 'Album');
assert.equal(releaseKind('10 Years Too Far single release, album announce + video', 'New Single'), 'Single');
assert.equal(releaseKind('Album announcement', 'Album Drop'), 'Announcement', 'announcing an album is not releasing one');
assert.equal(releaseKind('Headline dates announce + pre-order', 'Content Moment'), 'Announcement');
assert.equal(releaseKind('Something else', 'Content Moment'), '', 'say nothing rather than something vague');
assert.equal(madeLately(1, 0), '1 Short in the last 30 days');
assert.equal(madeLately(0, 0), '');
assert.equal(inDays(1), 'Tomorrow');

const words = spotlightWords({ uploads30d: 12, shorts30d: 10, longform30d: 2, subs7d: 900, subsPer1kViews: 4.2, recentVideos: [{ title: 'Song', velocity: 5200 }] });
assert(!/ecosystem|signal|momentum|cadence|GROWING/i.test([words.headline, ...words.working].join(' ')), 'YouTube reads this, so no in-house words');
assert.equal(words.working.length, 3);
console.log('briefing words: ok');
