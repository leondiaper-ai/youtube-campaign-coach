import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildChannelAudit } from '../../channelAudit';
import { buildRoadmap, focusTrackName, isPlaceholderName, trackNames, uploadTrack, type Decisions } from '../roadmap';
import { buildCoachStatus } from '../status';
import { coachUploadFormat } from '../assetFormat';
import { buildLandingModel } from '../landingSource';
import { buildUploadSchedule, scheduleByTimeline } from '../uploadSchedule';
import type { RecentUpload } from '../../artists';
import type { GeneratedPlan, ParsedEvent } from '../../planEngine';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const DAY = 86_400_000;
const at = (date: string, hour = 12) => new Date(Date.parse(date) + hour * 3_600_000).toISOString();
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

function upload(id: string, title: string, publishedAt: string, durationSec = 220): RecentUpload {
  return {
    id, title, description: '', publishedAt, durationSec, live: 'none', scheduledStart: null, actualStart: null,
    captions: false, viewCount: 1_000, likeCount: 10, commentCount: 1,
  } as RecentUpload;
}
const event = (dateISO: string, title: string, kind: ParsedEvent['kind'] = 'other', videoId?: string): ParsedEvent =>
  ({ dateISO, title, kind, scale: 'major', ...(videoId ? { videoId } : {}) });

function build(artist: string, events: ParsedEvent[], uploads: RecentUpload[], decisions: Decisions = {}) {
  const plan: GeneratedPlan = {
    artist, campaignName: 'Campaign', strategy: { priority: '' } as GeneratedPlan['strategy'],
    weeks: [], phases: [], totalWeeks: 16, events, campaignInsights: [],
  };
  const evidence = {
    fanResponse: null,
    audit: buildChannelAudit({
      name: artist, slug: 'artist', dataAt: new Date(NOW - 0.4 * DAY).toISOString(), now: NOW, uploads,
      stats: { subs: null, lifetimeViews: null, views7d: null, views30d: null, subs7d: null },
    }),
    dive: null, artistSlug: 'artist', uploads,
  };
  const tracks = buildRoadmap(plan, evidence, NOW, null);
  const status = buildCoachStatus({ plan, evidence, tracks, now: NOW, campaignStartDate: shift(events[0].dateISO, -14) });
  const model = buildLandingModel({ plan, status, tracks, evidence, decisions, artistName: artist, projectName: 'Campaign', now: NOW });
  return { plan, tracks, model };
}
const card = (model: ReturnType<typeof build>['model'], title: string) => model.timeline.find(item => item.title === title)!;
const stage = (item: ReturnType<typeof card>, phase: string) => item.phases.find(entry => entry.phase === phase)?.uploads.map(u => u.id) ?? [];

test('saved timeline titles resolve to the songs they release', () => {
  const cases: [string, string[]][] = [
    ['2026 – Single 1 - Young and Dumb', ['Young and Dumb']],
    ['2027 – Single 2 - Forward', ['Forward']],
    [', 2026 – Brush Me Like A Horse - single release (video out)', ['Brush Me Like A Horse']],
    [', 2026 – Feelings - Single 1', ['Feelings']],
    ["'Carry That Weight' and 'When The Angels Sing My Song' double single release.", ['Carry That Weight', 'When The Angels Sing My Song']],
    ['Lost In Translation - Single + LP Announce', ['Lost In Translation']],
    ['Confidant - Single, 7", Music Video', ['Confidant']],
    ['A Little More Everything - Single', ['A Little More Everything']],
    ['On Chapel Slope (+ Official Video)', ['On Chapel Slope']],
    ['EX: Mother Knows Single Release', ['Mother Knows']],
    ["'Love Bombs' (Single 2)", ['Love Bombs']],
    ["[TBC] 'Now We Can't Be Friends' (Single 3)", ["Now We Can't Be Friends"]],
    ['Just Begun, Single 1', ['Just Begun']],
    ['Single + Music Video - Flight Simulator (feat. Imogen and the Knife)', ['Flight Simulator']],
    ["Single 4 Release - 'PRESSURE' with Oxlade - After Party - Documentary Teaser", ['PRESSURE']],
    ['SINGLE 3: Defibrillator + Visualiser', ['Defibrillator']],
    ['Single 1 Rattle The Cage + album announce', ['Rattle The Cage']],
    ['Single 2 - Leave Me Behind', ['Leave Me Behind']],
    ["'Goddamn, Lizard Man!' single release.", ['Goddamn, Lizard Man!']],
    ['“Well Organised” single (feat. Lila Iké) + Official video', ['Well Organised']],
    ['Chalk single release & LP announce', ['Chalk']],
    ['Storm I & II release + Official Music Video', ['Storm I & II']],
    ['CAN’T RELATE 17 NEW SINGLE', ['CAN’T RELATE 17']],
    ['APHRODITE RELEASE + MUSIC VIDEO RELEASE', ['APHRODITE']],
  ];
  for (const [title, names] of cases) assert.deepEqual(trackNames(title), names, title);
  for (const title of ['Single 2, TBC', 'Single #4 release', 'Single release (title TBC)', "'Single 4' TBC", 'Single release feat. Marnz Malone']) {
    assert.ok(isPlaceholderName(trackNames(title)[0]), title);
  }
  assert.equal(trackNames('Single release feat. Marnz Malone')[0], 'Single release feat. Marnz Malone');
  assert.equal(focusTrackName('Album Release + focus track "If I Don\'t Go"'), "If I Don't Go");
  assert.equal(focusTrackName('Album release + Focus track - "Black Flag"'), 'Black Flag');
  assert.equal(focusTrackName('ALBUM RELEASE + FOCUS TRACK'), undefined);
  assert.ok(!isPlaceholderName('Single Ladies'));
});

test('upload titles normalise stacked and bare format tags, and punctuated artist names', () => {
  assert.equal(uploadTrack('The Snuts - Defibrillator (Lyric Video) (Official)', 'The Snuts'), 'defibrillator');
  assert.equal(uploadTrack('Carry That Weight Official Video', 'Tom A Smith'), 'carrythatweight');
  assert.equal(uploadTrack('Carry That Weight Acoustic Version', 'Tom A Smith'), 'carrythatweight');
  assert.equal(uploadTrack('Everything But The Girl - Young and Dumb (Official)', 'Everything But The Girl'), 'younganddumb');
  assert.equal(uploadTrack('Antony Szmierek - Flight Simulator (feat. Imogen and the Knife) [Official Video]', 'Antony Szmierek'), 'flightsimulator');
  assert.equal(uploadTrack('Antony Szmierek - The Same Heron Again (Official Lyric Video]', 'Antony Szmierek'), 'thesameheronagain');
  assert.equal(uploadTrack('Man/Woman/Chainsaw - Get Up and Dance (Visualiser)', 'Man Woman Chainsaw'), 'getupanddance');
  assert.equal(uploadTrack('Ezra Collective - Well Organised feat. Lila Iké (Official Lyric Video)', 'Ezra Collective'), 'wellorganised');

  const format = (title: string) => coachUploadFormat(upload('x', title, at('2026-06-01')));
  assert.equal(format('The Snuts - Defibrillator (Lyric Video) (Official)'), 'lyric');
  assert.equal(format('Everything But The Girl - Young and Dumb (Official)'), 'omv');
  assert.equal(format('Carry That Weight Official Video'), 'omv');
  assert.equal(format('The Snuts - Warsaw (Official Visualiser )'), 'visualiser');
  assert.equal(format('Nickelback - Rattle The Cage (Official Music Video)'), 'omv');
});

test('EBTG: a year-prefixed single keeps its anchor and launches with its release-day official video', () => {
  const release = '2026-10-28';
  const { tracks, model } = build('Everything But The Girl', [
    event(release, '2026 – Single 1 - Young and Dumb', 'singleRelease'),
    event('2027-01-20', '2027 – Single 2 - Forward', 'singleRelease'),
  ], [
    upload('omv', 'Everything But The Girl - Young and Dumb (Official)', at(release, 11)),
    upload('short', 'Young and Dumb', at(shift(release, 1), 17), 40),
    upload('other', 'Everything But The Girl - Scala (Lyric Video)', at('2026-12-04', 5)),
  ]);
  assert.equal(tracks[0].id, '2026:' + release);
  const item = card(model, 'Young and Dumb');
  assert.equal(item.id, 'release-2026:' + release);
  assert.equal(item.releaseVideoId, 'omv');
  assert.deepEqual(stage(item, 'release'), ['omv']);
  assert.deepEqual(stage(item, 'follow-up'), ['short']);
  assert.ok(!item.phases.find(phase => phase.phase === 'release')?.action);
  const releases = model.metrics.find(metric => metric.id === 'release-videos')!;
  assert.equal(releases.due.observed, releases.due.target);
  assert.ok(!releases.review.length);
});

test('Tom A Smith: each song of a double single is tracked, matched and planned separately', () => {
  const release = '2026-11-10';
  const line = "'Carry That Weight' and 'When The Angels Sing My Song' double single release.";
  const { plan, tracks, model } = build('Tom A Smith', [event(release, line, 'singleRelease')], [
    upload('ctw', 'Carry That Weight Official Video', at(release, 7)),
    upload('ctw-acoustic', 'Carry That Weight Acoustic Version', at('2026-11-27', 7)),
    upload('announce', 'An Announcement', at(release, 7.5)),
  ]);
  assert.deepEqual(tracks.map(track => track.name), ['Carry That Weight', 'When The Angels Sing My Song']);
  assert.equal(tracks[0].id, 'carrythatweightandwhentheangelssingmysongdouble:' + release);
  assert.equal(tracks[1].id, 'whentheangelssingmysong:' + release);
  const carry = card(model, 'Carry That Weight');
  assert.equal(carry.releaseVideoId, 'ctw');
  assert.deepEqual(stage(carry, 'follow-up'), ['ctw-acoustic']);
  const angels = card(model, 'When The Angels Sing My Song');
  assert.equal(angels.releaseVideoId, undefined);
  assert.ok(!angels.phases.flatMap(phase => phase.uploads).length);
  assert.ok(angels.phases.find(phase => phase.phase === 'release')?.action, 'the uncovered song keeps its own release action');
  const releases = model.metrics.find(metric => metric.id === 'release-videos')!;
  assert.deepEqual([releases.due.observed, releases.due.target], [1, 2]);

  const groups = scheduleByTimeline(buildUploadSchedule({ plan }).days, model.timeline);
  for (const item of [carry, angels]) {
    assert.ok(groups[item.id]?.launchFormat, `${item.title} has its own planned launch`);
  }
});

test('The Snuts: the lyric video launches under its own format and the later acoustic is a follow-up', () => {
  const release = '2026-06-15';
  const { model } = build('The Snuts', [event(release, 'SINGLE 3: Defibrillator + Visualiser')], [
    upload('lyric', 'The Snuts - Defibrillator (Lyric Video) (Official)', at('2026-06-16', 17)),
    upload('out-now', 'Defibrillator ~ out now 🌻 #newmusic', at('2026-06-16', 17.2), 30),
    upload('studio', '‘Defibrillator’ from the studio #thesnuts #newmusic #behindthesong', at('2026-06-23', 13), 120),
    upload('acoustic', 'The Snuts - Defibrillator (acoustic version)', at('2026-07-02', 9)),
  ]);
  const item = card(model, 'Defibrillator');
  assert.equal(item.releaseVideoId, 'lyric');
  assert.equal(item.releaseAnchor, '2026-06-16');
  const main = item.phases.flatMap(phase => phase.uploads).find(u => u.id === 'lyric')!;
  assert.equal(main.format, 'Lyric Video');
  assert.deepEqual(stage(item, 'release'), ['lyric', 'out-now']);
  assert.deepEqual(stage(item, 'follow-up'), ['studio', 'acoustic']);
});

test('Man Woman Chainsaw: a punctuated channel name still matches the release-day visualiser', () => {
  const release = '2026-06-22';
  const { model } = build('Man Woman Chainsaw', [event(release, "'Get Up and Dance' single release", 'singleRelease')], [
    upload('vis', 'Man/Woman/Chainsaw - Get Up and Dance (Visualiser)', at(release, 17), 262),
  ]);
  const item = card(model, 'Get Up and Dance');
  assert.equal(item.releaseVideoId, 'vis');
  assert.deepEqual(stage(item, 'release'), ['vis']);
});

test('teasers, interviews and Shorts never become the main asset', () => {
  const release = '2026-09-10';
  const { model } = build('Artist', [event(release, 'Song Name - single release', 'singleRelease')], [
    upload('teaser', 'Artist - Song Name (Official Teaser)', at(shift(release, -3))),
    upload('short', 'Song Name out now', at(release, 9), 30),
    upload('interview', 'Artist - Song Name (Interview)', at(release, 10)),
    upload('omv', 'Artist - Song Name (Official Video)', at(shift(release, 2))),
  ]);
  assert.equal(card(model, 'Song Name').releaseVideoId, 'omv');
});

test('a second saved line for the same song stays visible as a milestone', () => {
  const { model } = build('Venus Grrrls', [
    event('2026-08-18', 'EX: Mother Knows Single Release', 'singleRelease'),
    event('2026-08-21', 'EX: Mother Knows Music Video Release', 'singleRelease'),
  ], [upload('vis', 'Venus Grrrls - Mother Knows (Visualiser)', at('2026-08-18', 9))]);
  assert.equal(card(model, 'Mother Knows').releaseVideoId, 'vis');
  const line = model.timeline.find(item => item.title === 'EX: Mother Knows Music Video Release');
  assert.equal(line?.kind, 'milestone');
});

test('a placeholder single does not claim uploads that only say "single"', () => {
  const { model } = build('Artist', [event('2026-11-20', 'Single 2, TBC', 'singleRelease')], [
    upload('short', 'New single 2 out now', at('2026-11-21'), 30),
  ]);
  const item = card(model, 'Single 2, TBC');
  assert.ok(!item.phases.flatMap(phase => phase.uploads).length);
});

test('album focus tracks match their release video without taking a single’s uploads', () => {
  const album = '2026-10-30';
  const { model } = build('Nickelback', [
    event('2026-09-25', 'Single 3 - Make Me Love You'),
    event(album, 'Album Release + focus track "If I Don\'t Go"', 'albumRelease'),
  ], [
    upload('single-omv', 'Nickelback - Make Me Love You (Official Music Video)', at('2026-09-24', 19)),
    upload('focus-audio', "Nickelback - If I Don't Go (Official Audio)", at(album, 4)),
    upload('focus-lyric', "Nickelback - If I Don't Go (Official Lyric Video)", at(album, 4)),
    upload('other-lyric', 'Nickelback - Simple Song (Official Lyric Video)', at('2026-11-20', 17)),
  ]);
  const albumCard = model.timeline.find(item => item.kind === 'album')!;
  assert.equal(albumCard.releaseVideoId, 'focus-lyric');
  assert.deepEqual(stage(albumCard, 'release'), ['focus-lyric']);
  assert.equal(card(model, 'Make Me Love You').releaseVideoId, 'single-omv');
  assert.ok(model.timeline.some(item => item.kind === 'uploads' && stage(item, 'between').includes('focus-audio')));
});

test('only an album without a named focus track or team link is marked as having no video to match', () => {
  const singles = [event('2026-09-10', "'My Whole World' — Single + Music Video")];
  const albumOf = (line: ParsedEvent) => build('Artist', [...singles, line], [])
    .model.timeline.find(item => item.kind === 'album')!;
  assert.equal(albumOf(event('2026-11-06', "'O My Beloved' — Album Release", 'albumRelease')).unnamedFocus, true);
  assert.equal(albumOf(event('2026-11-06', 'Album Release + focus track "Rose"', 'albumRelease')).unnamedFocus, undefined);
  assert.equal(albumOf(event('2026-11-06', 'ALBUM RELEASE', 'albumRelease', 'team-video')).unnamedFocus, undefined);
});

test('a team link stays authoritative for its song and the album keeps a linked video', () => {
  const release = '2026-07-03';
  const { model } = build('Artist', [
    event(release, 'Seminal single release', 'singleRelease', 'linked'),
    event('2026-08-21', 'Album release + Focus track - "Commune"', 'albumRelease', 'album-linked'),
  ], [
    upload('linked', 'Artist - Seminal (Official Video)', at('2026-06-30')),
    upload('later', 'Artist - Seminal (Official Lyric Video)', at(release)),
    upload('album-linked', 'Artist - Album trailer cut', at('2026-08-21')),
    upload('commune', 'Artist - Commune (Official Lyric Video)', at('2026-08-21')),
  ]);
  assert.equal(card(model, 'Seminal').releaseVideoId, 'linked');
  const albumCard = model.timeline.find(item => item.kind === 'album')!;
  assert.equal(albumCard.releaseVideoId, 'album-linked');
  assert.deepEqual(stage(albumCard, 'release'), ['album-linked', 'commune']);
});
