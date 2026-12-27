import assert from 'node:assert/strict';
import type { LiveSnap, RecentUpload } from '@/lib/artists';
import { ASK_BRIEF, unbacked } from '@/lib/coach/ask';
import type { MarketMoment } from '@/lib/marketScope';
import { ARTIST_BRIEF, artistFacts, ROSTER_BRIEF, rosterFacts, rosterWorst, type Channel } from '../channels';
import { LEAD_MAX, tidyLead } from '../lead';

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const up = (id: string, title: string, days: number, viewCount: number, durationSec = 200, extra: Partial<RecentUpload> = {}) =>
  ({ id, title, description: '', publishedAt: ago(days), durationSec, live: 'none', scheduledStart: null, actualStart: null, captions: true, viewCount, likeCount: 1, commentCount: 1, ...extra }) as RecentUpload;
const snap = (uploads: RecentUpload[]): LiveSnap => ({ channelId: 'UCsecret', subs: 41_400, views: 9_000_000, uploads30d: uploads.length, shorts30d: 1, lastUploadAt: ago(3), recentUploads: uploads });
const moment = (artist: string, title: string, daysFromNow: number) => ({ artist, title, daysFromNow, dateISO: '2027-01-15', planSlug: 'p', campaignName: 'c', kind: 'single' }) as MarketMoment;

const quiet: Channel = { name: 'Quiet Act', snap: null, history: [] };
const busy: Channel = { name: 'Busy Act', snap: snap([up('vid1', 'Song One (Official Video)', 5, 1_234_567), up('vid2', 'Song One teaser', 3, 900, 20), up('vid3', 'Song Two', -5, 0, 0, { live: 'upcoming', scheduledStart: '2027-01-15T18:00:00Z' })]), history: [], active: true, campaign: 'Album' };

const list = rosterFacts('2026-12-27', [quiet, busy], [moment('BUSY act', 'Song Two', 19), moment('Someone Else', 'Not theirs', 4)]), text = JSON.stringify(list);
assert(list.channels[0].startsWith('Busy Act: active campaign (Album)'), 'the ones being worked come first');
assert(text.includes('Song One (Official Video) | video') && text.includes('1.2M views') && text.includes('2027-01-15: Song Two'));
assert(text.includes('not measured yet'), 'a week we haven’t measured isn’t called flat');
const still = { ...busy, history: [14, 7, 0].map(d => ({ date: ago(d).slice(0, 10), ts: Date.now() - d * 86_400_000, subs: 41_400, views: 9_000_000 })) as unknown as Channel['history'] };
assert(!/\+0 /.test(JSON.stringify(rosterFacts('2026-12-27', [still]))), 'views YouTube hasn’t updated aren’t called flat');
assert(list.channels[1] === 'Quiet Act: no figures yet');
assert(!text.includes('Not theirs') && !text.includes('vid1') && !text.includes('UCsecret'), 'nobody else’s dates, and no ids');

const one = artistFacts('2026-12-27', busy, { gaps: ['Song One: lyric video'] }), oneText = JSON.stringify(one);
assert(oneText.includes('Premiere or stream set for 2027-01-15') && !one.newest.some(v => v.startsWith('Song Two')), 'a Premiere that hasn’t happened isn’t counted as out');
assert.deepEqual(unbacked('Song One is on 1.2M views and Song Two is out on 15 January 2027.', oneText), []);

// A long list is cut to what we set aside for one question, and says so.
const many = Array.from({ length: 400 }, (_, i) => ({ ...busy, name: `Artist number ${i}` })), long = rosterFacts('2026-12-27', many);
assert(long.left_out! > 0 && long.left_out! + long.channels.length === 400);
assert(rosterWorst(long, ROSTER_BRIEF) && rosterWorst(one, ARTIST_BRIEF), 'the hold covers the biggest question');
// Labels read these answers too.
for (const brief of [ROSTER_BRIEF, ARTIST_BRIEF]) assert(!/watcher|bloom|\bcoach\b/i.test(brief) && brief.includes('what our tools are called'));
// The box and the page are one voice: whatever the page says to do goes with the question, and the answer starts there.
for (const brief of [ROSTER_BRIEF, ARTIST_BRIEF, ASK_BRIEF]) assert(brief.includes('"on_their_screen"') && brief.includes('one voice'));
assert.equal(tidyLead('  Do this next.\n Film a live version  '), 'Do this next. Film a live version');
assert.equal(tidyLead({ not: 'text' }), ''); assert.equal(tidyLead('a'.repeat(9000)).length, LEAD_MAX);
assert(JSON.stringify(artistFacts('2026-12-27', busy, { moving: [{ title: 'Song One', gain: 11_000_000 }] })).includes('Song One | +11M views'));
console.log('Ask: channel lists and artists passed.');
