import assert from 'node:assert/strict';
import { channelSnapshot, mostWatched, namedCampaign, snapshotPlan } from '../channelSnapshot';

const day = new Date('2026-12-27T12:00:00Z');
const busy = channelSnapshot({ name: 'Test Artist', subs: 79_600, subs7: 200, views7: 329_591, uploads30: 10, shorts30: 9,
  top: { title: 'Test Artist - Song (Official Audio)', views: 69_279, kind: 'Video', daysAgo: 1 }, campaign: namedCampaign('Album', 24, 2_300_000) }, day);
assert.equal(busy, `Test Artist on YouTube
27 December 2026

• 80K subscribers, up 200 this week
• 330K views this week
• 10 uploads in 30 days, 9 Shorts
• Most watched lately: “Song (Official Audio)”, 69K views, posted yesterday
• Album so far: 24 uploads, 2.3M views

Next: Follow up “Song (Official Audio)” while it’s fresh.`);

assert(channelSnapshot({ name: 'A', uploads30: 9, shorts30: 4, top: { title: 'Older', views: 10, kind: 'Video', daysAgo: 26 } }, day).endsWith('Next: Build on “Older”, the most watched of the last month.'));

// A reading YouTube hasn't updated is left out, not reported as nothing.
const quiet = channelSnapshot({ name: 'Quiet', subs: 1000, subs7: 0, views7: 0, uploads30: 0, shorts30: 0, lastUploadDays: 37 }, day);
assert(quiet.includes('• 1K subscribers\n') && !quiet.includes('views') && quiet.includes('The last upload was 37 days ago.'));
assert(channelSnapshot({ name: 'A', subs: 96_000, subs7: -100, uploads30: 1, shorts30: 1 }, day).includes('down 100 this week\n• 1 upload in 30 days, a Short'));
assert.equal(namedCampaign('Tracking', 9, 100), null);
assert.equal(mostWatched([]), null);

// It gets sent to people, so none of our own words for things and nothing we can't see.
for (const uploads30 of [0, 1, 2, 5, 12]) for (const shorts30 of [0, uploads30]) assert(!/algorithm|recommend|cadence|conversion|cold|at risk|watcher|coach/i.test(channelSnapshot({ name: 'A', uploads30, shorts30 }, day)));
// Hashtags stay on YouTube.
assert(channelSnapshot({ name: 'A', uploads30: 1, shorts30: 1, top: { title: 'Present day me #newartist #newmusic', views: 1400, kind: 'Short', daysAgo: 13 } }, day).includes('“Present day me”, 1.4K views'));

// A written plan is set out like the rest, and anything else falls back to the plain next step.
assert.equal(snapshotPlan('What’s happening\nFans keep asking for “Song” live.\n\n**The plan**\n- This week: film it.\n- Next week: cut a Short.'), 'What’s happening\nFans keep asking for “Song” live.\n\nThe plan\n• This week: film it.\n• Next week: cut a Short.');
assert.equal(snapshotPlan('I can’t tell you that.'), null);
console.log('Channel snapshot: passed.');
