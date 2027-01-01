import assert from 'node:assert/strict';
import type { LiveSnap, RecentUpload } from '@/lib/artists';
import { ASK_BRIEF, unbacked } from '@/lib/coach/ask';
import type { MarketMoment } from '@/lib/marketScope';
import { ARTIST_BRIEF, artistFacts, namedIn, ROSTER_BRIEF, rosterFacts, rosterWorst, type Channel } from '../channels';
import { ANGLES, angleOf, tidyTold, TOLD_MAX, withAngle } from '../angles';
import { ARTIST_IDEAS, WORDS_IDEA } from '../ideas';
import { lastReleases, rhythm, songList } from '../intel';
import { lessons, ownDive } from '../know';
import { LEAD_MAX, tidyLead } from '../lead';
import { lookFor } from '../look';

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
const still = { ...busy, history: [14, 7, 0].map(d => ({ ts: ago(d).slice(0, 10), subs: 41_400, views: 9_000_000 })) as unknown as Channel['history'] };
assert(!/\+0 /.test(JSON.stringify(rosterFacts('2026-12-27', [still]))), 'views YouTube hasn’t updated aren’t called flat');
assert(list.channels[1] === 'Quiet Act: no figures yet');
assert(!text.includes('Not theirs') && !text.includes('vid1') && !text.includes('UCsecret'), 'nobody else’s dates, and no ids');

const one = artistFacts('2026-12-27', busy, { gaps: ['Song One: lyric video'] }), oneText = JSON.stringify(one);
assert(oneText.includes('Premiere or stream set for 2027-01-15') && !one.newest.some(v => v.startsWith('Song Two')), 'a Premiere that hasn’t happened isn’t counted as out');
assert.deepEqual(unbacked('Song One is on 1.2M views and Song Two is out on 15 January 2027.', oneText), []);

// A long list is cut to what we set aside for one question, and says so.
const many = Array.from({ length: 400 }, (_, i) => ({ ...busy, name: `Artist number ${i}` })), long = rosterFacts('2026-12-27', many);
assert(long.channels.length < 400 && long.on_this_list_too!.startsWith(`Artist number ${long.channels.length}`), 'the ones that didn’t fit are at least named');
const full: Channel = { ...busy, snap: snap(Array.from({ length: 60 }, (_, i) => up(`f${i}`, `${'A long title that keeps going '.repeat(4)}${i}`, i, 1_000_000 - i))) };
const about = [1, 2].map(() => artistFacts('2026-12-27', full, { short: true, gaps: Array(8).fill('A long title that keeps going for a while: No lyric video found'), next: { title: 'Make a Short', why: 'It gained 9K views this week.' } }));
const asked = rosterFacts('2026-12-27', many, [], about);
assert(asked.asked_about!.length === 2 && asked.channels.length > 20 && rosterWorst(asked, ROSTER_BRIEF), 'naming two artists still fits what we set aside');

// Naming an artist gets their full detail, however people write the name.
const acts = ['IDLES', 'Elyanna اليانا', 'KayMuni Official', 'The Vaccines', 'ROSALÍA', 'bed', 'Defected Records', 'Idlewild'].map(name => ({ name }));
const who = (q: string) => namedIn(q, acts).map(a => a.name).join();
assert.equal(who('What’s missing from IDLES channel'), 'IDLES'); assert.equal(who('how are idles doing?'), 'IDLES');
assert.equal(who('Elyanna’s next video'), 'Elyanna اليانا'); assert.equal(who('kaymuni shorts'), 'KayMuni Official');
assert.equal(who('vaccines or rosalia first?'), 'The Vaccines,ROSALÍA'); assert.equal(who('Who needs us first this week?'), '');
assert(rosterWorst(long, ROSTER_BRIEF) && rosterWorst(one, ARTIST_BRIEF), 'the hold covers the biggest question');
// Labels read these answers too.
for (const brief of [ROSTER_BRIEF, ARTIST_BRIEF]) assert(!/watcher|bloom|\bcoach\b/i.test(brief) && brief.includes('what our tools are called'));
// The box and the page are one voice: whatever the page says to do goes with the question, and the answer starts there.
for (const brief of [ROSTER_BRIEF, ARTIST_BRIEF, ASK_BRIEF]) assert(brief.includes('"on_their_screen"') && brief.includes('one voice'));
assert.equal(tidyLead('  Do this next.\n Film a live version  '), 'Do this next. Film a live version');
assert.equal(tidyLead({ not: 'text' }), ''); assert.equal(tidyLead('a'.repeat(9000)).length, LEAD_MAX);
assert(JSON.stringify(artistFacts('2026-12-27', busy, { moving: [{ title: 'Song One', gain: 11_000_000 }] })).includes('Song One | 11M more views'));

// It knows what we concluded about an artist, never that week's figures, and never whose idea another one was.
const dive = ownDive('IDLES')!;
assert(dive.made === 'October 2026' && dive.ideas!.length > 3 && !/\d{3}/.test(JSON.stringify({ ...dive, made: '' })));
assert(dive.main_point!.startsWith('The central strategic gap') && /live/.test(dive.main_point!) && !/\d{2}/.test(dive.main_point!), 'the conclusion that matters comes through first');
assert(one.full_videos_by_kind.some(k => k.startsWith('live video: none')) && one.full_videos_by_kind.some(k => k.startsWith('music video: 1, newest Song One')), 'it can see which kinds of video are missing');
assert(ownDive('Nobody We Know') === undefined);
assert(!/IDLES|Elyanna|CHVRCHES|Palaye/.test(JSON.stringify(lessons())) && lessons('IDLES').ideas_from_other_deep_dives.length === lessons().ideas_from_other_deep_dives.length - 1);

// Every button is a different job, so four taps don't get one plan four times.
const keys = [...ARTIST_IDEAS, WORDS_IDEA].map(i => angleOf(i)?.key);
assert.deepEqual(keys, ['release', 'working', 'songs', 'rhythm', 'words']);
assert.equal(angleOf('how should we release our next video')?.key, 'release'); assert.equal(angleOf('What’s missing from this channel?')?.key, 'missing');
assert.equal(angleOf('What should we post this week?'), undefined, 'what to do next is still the page’s own answer');
for (const a of ANGLES) { assert(!/watcher|bloom|\bcoach\b/i.test(a.job)); assert(rosterWorst(asked, withAngle(ROSTER_BRIEF, a))); }
assert.deepEqual(tidyTold(['a  b', 3, 'c'.repeat(5000)])!.map(t => t.length), [3, TOLD_MAX / 3]); assert.equal(tidyTold('no'), undefined);

// What a channel's own history says, counted for it.
const past = [up('a1', 'Busy Act - Big Night (Official Music Video)', 60, 66_000), up('a2', 'Busy Act - Big Night (Official Lyric Video)', 46, 12_000), up('a3', 'big night out now', 63, 900, 20), up('a4', 'on tour', 50, 400, 20),
  up('b1', 'Busy Act - Old Flame (Official Music Video)', 400, 900_000), up('b2', 'Busy Act - Old Flame (Live at Brixton)', 380, 90_000)];
const [latest] = lastReleases('Busy Act', past);
assert.equal(latest.song, 'Big Night'); assert.deepEqual(latest.full_videos, ['music video, release day, 66K views so far', 'lyric video, 14 days after, 12K views so far']);
assert.equal(latest.shorts, '1 in the three weeks before, 1 in the six weeks from release day');
const [top] = songList('Busy Act', past, [{ title: 'Busy Act - Old Flame (Official Music Video)', gain: 3000 }]);
assert(top.startsWith('Old Flame: 990K views in all') && top.includes('+3K views this week') && top.includes('We can’t find: lyric video, acoustic version, Short'));
const beat = rhythm(past); assert.equal(beat.posting_by_month!.length, 6); assert(beat.longest_gap!.includes('days with nothing new'));
assert.deepEqual(rhythm(past.slice(0, 4)), {}, 'a channel we haven’t got six months of isn’t called quiet');

// What an answer names can be opened, and only if it's really there.
const live = up('live1', 'Tove Lo - Blood In Your Eyes (Live in Stockholm 2026)', 20, 2_600_000), teaser = up('sh1', 'BLOOD IN YOUR EYES OUT NOW', 30, 9_000_000, 20), other = up('omv1', 'Tove Lo - Blood In Your Eyes (Official Video)', 60, 5_000_000);
const places = { artists: ['Tove Lo', 'CHVRCHES', 'bed', 'KayMuni Official', 'The Vaccines'].map(name => ({ name, href: `/watcher/${name}` })), videos: [{ artist: 'Tove Lo', uploads: [teaser, other, live] }, { artist: 'CHVRCHES', uploads: [up('ch1', 'CHVRCHES - Evil (Official Music Video)', 40, 445_000)] }, { artist: 'bed', uploads: [up('bed1', 'bed - Royal Blue', 9, 5)] }] };
const seen = lookFor('Tove Lo\'s live song is flying; try CHVRCHES next\nAmong the busiest channels, "Blood In Your Eyes" live in Stockholm stands out, with 2.6M views.\n- Check footage: look for a CHVRCHES performance of "Royal Blue" before bed.', places);
assert.deepEqual(seen.artists.map(a => a.name), ['Tove Lo', 'CHVRCHES']);
assert.deepEqual(seen.videos.map(v => v.id), ['live1'], 'the live one they meant, and nothing for a song that isn’t out');
assert.deepEqual(lookFor('KayMuni and Vaccines are both close.', places).artists.map(a => a.name), ['KayMuni Official', 'The Vaccines']);
const cardiff = { videos: [{ artist: 'The Vaccines', uploads: [up('r18', 'The Vaccines - I Always Knew (Live from Reading Festival, 2018)', 900, 11_000), up('cdf', 'I Always Knew live from Cardiff', 20, 4_000, 30)] }] };
assert.equal(lookFor('Ask for all of "I Always Knew" live from Cardiff.', cardiff).videos[0].id, 'cdf', 'the clip they’re talking about, not an older one');
assert.deepEqual(lookFor('Make a Short from "Evil".', { videos: [places.videos[1]] }).videos.map(v => v.id), ['ch1']);
console.log('Ask: channel lists and artists passed.');
