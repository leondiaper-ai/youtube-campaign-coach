import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairVaccinesSchedule } from '../repairVaccinesSchedule';
import { generatePlan, parseTimeline } from '../../planEngine';
import type { SavedPlan } from '../../planStore';
import { actionAnchor, slotAnchor } from '../landingModel';
import { buildChannelAudit } from '../../channelAudit';
import { buildRoadmap, type Decisions } from '../roadmap';
import { buildCoachStatus } from '../status';
import { coachUploadFormat } from '../assetFormat';
import { buildLandingModel } from '../landingSource';
import type { RecentUpload } from '../../artists';
import type { GeneratedPlan, ParsedEvent } from '../../planEngine';
import type { DeepDiveContext } from '../../intelligence/types';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const DAY = 86_400_000;
const iso = (d: number) => new Date(NOW + d * DAY).toISOString();
const day = (d: number) => iso(d).slice(0, 10);

function upload(id: string, title: string, daysAgo: number, views: number, durationSec = 220): RecentUpload {
  return {
    id, title, description: '', publishedAt: iso(-daysAgo), durationSec,
    live: 'none', scheduledStart: null, actualStart: null, captions: false,
    viewCount: views, likeCount: Math.round(views / 25), commentCount: Math.round(views / 300),
  } as RecentUpload;
}

const event = (title: string, offset: number, kind: ParsedEvent['kind'] = 'singleRelease'): ParsedEvent =>
  ({ dateISO: day(offset), title, kind, scale: 'major' });

const plan = (artist: string, events: ParsedEvent[]): GeneratedPlan => ({
  artist, campaignName: 'Campaign', strategy: { priority: '' } as GeneratedPlan['strategy'],
  weeks: [], phases: [], totalWeeks: 16, events, campaignInsights: [],
});

const DIVE = {
  artistSlug: 'x', artistName: 'X', title: 'd', deckUpdated: '2026-08-26', deckUrl: '/x',
  dataCapturedAt: '2026-08-26', coreThesis: '',
  channelStrengths: [], channelGaps: [], campaignRisks: [], strategicOpportunities: [],
  recommendedContentDirections: [
    { point: 'Live as the second destination after a hero.', basis: 'Deck stage 03.', needTags: ['archive_live', 'follow_up_7_14'] },
  ],
  recommendedCampaignArchitecture: [],
} as unknown as DeepDiveContext;

function model(opts: {
  uploads: RecentUpload[]; events: ParsedEvent[]; dive?: boolean;
  fan?: import('../../intelligence/fanResponse').FanResponse;
  dataAt?: string | null; decisions?: Decisions; series?: Record<string, unknown>; start?: string;
  complete?: boolean; incompleteSources?: boolean; now?: number;
}) {
  const p = plan('Artist', opts.events);
  const now = opts.now ?? NOW;
  const evidence = {
    fanResponse: opts.fan??null,
    audit: buildChannelAudit({
      name: 'Artist', slug: 'artist', dataAt: opts.dataAt === undefined ? iso(-0.4) : opts.dataAt, now, uploads: opts.uploads,
      catalogue: opts.complete ? { complete: true, scannedIds: opts.uploads.length, publicVideoCount: opts.uploads.length, fetchedAt: new Date(now).toISOString() } : undefined,
      stats: { subs: null, lifetimeViews: null, views7d: null, views30d: null, subs7d: null },
    }),
    dive: opts.dive ? DIVE : null,
    artistSlug: 'artist',
    uploads: opts.uploads,
  };
  const decisions = opts.decisions ?? {};
  const tracks = buildRoadmap(p, evidence, now, null);
  const status = buildCoachStatus({
    plan: p, evidence, tracks, campaignStartDate: opts.start, now,
    series: (opts.series ?? {}) as never,
  });
  return {
    model: buildLandingModel({
      plan: p, status, tracks, evidence, decisions, artistName: 'Artist', projectName: 'Campaign', now, incompleteSources: opts.incompleteSources,
    }),
    tracks,
  };
}

const RICH: RecentUpload[] = [
  upload('hero2', 'Artist - Overthinker (Official Lyric Video)', 12, 208_845),
  upload('s2', 'Overthinker out now', 12, 6_145, 45),
  upload('hero1', 'Artist - Roses (Official Lyric Video)', 38, 779_172),
  upload('live1', 'Artist - Clearest Blue (Live at House of Vans)', 400, 104_365, 6_000),
  upload('live2', 'Artist - Leave A Trace (Live in Brussels)', 700, 29_351, 1_620),
  upload('live3', 'Artist - Gun (Live at Reading)', 900, 88_000, 1_400),
];
const RICH_EVENTS = [event('Roses - single release', -38), event('Overthinker - single release', -12), event('Evil - single release', 21)];

const slotActions = (m: ReturnType<typeof model>['model']) =>
  m.timeline.flatMap(item => item.phases.flatMap(p => p.action ? [p.action] : []));
const timelineUploads = (m: ReturnType<typeof model>['model']) =>
  m.timeline.flatMap(item => item.phases.flatMap(p => p.uploads));
const metric = (m: ReturnType<typeof model>['model'], id: string) => m.metrics.find(m => m.id === id)!;

test('campaign guide shows full scope separately from due-to-date work', () => {
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS });
  assert.deepEqual(metric(m, 'release-videos').full, { observed: 2, target: 3 });
  assert.deepEqual(metric(m, 'release-videos').due, { observed: 2, target: 2 });
  assert.deepEqual(metric(m, 'follow-up-videos').due, { observed: 0, target: 2 });
  assert.equal(metric(m, 'follow-up-videos').unverified, 2);
  assert.equal(metric(m, 'release-shorts').observedNote, '1 song-associated Short observed');
  assert.doesNotMatch(m.figures.find(f => f.label.includes('Channel Shorts'))!.period, /target|minimum|quota/i);
});

test('a partial or stale reading never calls an asset overdue', () => {
  for (const options of [{}, { complete: true, incompleteSources: true }, { complete: true, dataAt: iso(-6) }]) {
    const { model: m } = model({ uploads: RICH, events: RICH_EVENTS, ...options });
    assert.equal(slotActions(m).filter(a => a.state === 'overdue' || a.state === 'due').length, 0);
    assert.ok(m.actions.some(a => a.state === 'unverified' && /no matching upload found in tracked channels/i.test(a.reason)));
  }
});

test('an observed, complete reading distinguishes open, past and future planning windows', () => {
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS, complete: true });
  const actions = slotActions(m);
  assert.equal(actions.find(a => a.context === 'Overthinker' && a.slotId.endsWith('follow-up'))?.state, 'due');
  const roses = actions.find(a => a.context === 'Roses' && a.slotId.endsWith('follow-up'));
  assert.equal(roses?.state, 'overdue');
  assert.equal(roses?.timingLabel, 'Still worth doing');
  const overthinker = actions.find(a => a.context === 'Overthinker' && a.slotId.endsWith('follow-up'));
  assert.equal(overthinker?.contextLabel, 'Latest single');
  assert.equal(overthinker?.timingLabel, 'Best time: now');
  assert.equal(actions.find(a => a.context === 'Evil')?.state, 'future');
  assert.match(actions.find(a => a.context === 'Roses' && a.slotId.endsWith('follow-up'))!.reason, /still worth doing now/);
});

test('one slot supplies the same action and campaign health link, with a two-item cap', () => {
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS, complete: true });
  assert.equal(m.actions.length, 2);
  for (const a of m.actions) {
    assert.equal(a, slotActions(m).find(slot => slot.slotId === a.slotId));
    assert.match(actionAnchor(a.slotId), /^action-release-/);
    assert.match(slotAnchor(a.slotId), /^slot-release-/);
  }
  assert.equal(m.actions[0], metric(m, 'follow-up-videos').review.find(a => a.context === 'Overthinker'));
  assert.ok(m.actions.every(a => a.context !== 'Roses'));
});

test('later performance evidence clears both the action and placeholder', () => {
  const extra = upload('performance', 'Artist - Overthinker (Live)', 5, 21_000);
  const { model: m } = model({ uploads: [...RICH, extra], events: RICH_EVENTS, complete: true });
  assert.ok(!slotActions(m).some(a => a.context === 'Overthinker' && a.slotId.endsWith('follow-up')));
  assert.equal(metric(m, 'follow-up-videos').due.observed, 1);
  const phase = m.timeline.find(item => item.title === 'Overthinker')?.phases.find(p => p.phase === 'follow-up');
  assert.equal(phase?.uploads[0].id, 'performance');
});

test('an interview about a song is editorial coverage and does not replace its launch or follow-up', () => {
  const interview = upload('interview', 'Thanks Zane Lowe for chatting with us about ‘Overthinker’ and all things ATKM.', 10, 6_154);
  const { model: m, tracks } = model({ uploads: [...RICH, interview], events: RICH_EVENTS });
  assert.equal(coachUploadFormat(interview), 'interview');
  assert.equal(tracks.find(t => t.name === 'Overthinker')?.actions.find(a => a.video?.id === 'interview')?.role, 'editorial');
  assert.equal(m.actions[0].related?.id, 'hero2');
  assert.equal(m.leading?.id, 'hero1');
  assert.equal(metric(m, 'follow-up-videos').full.observed, 0);
  assert.equal(timelineUploads(m).filter(u => u.id === 'interview').length, 1);
});

test('ambiguous titles stay in the upload timeline and are not attributed to the wrong song', () => {
  const ambiguous = upload('ambiguous', 'Our new songs “Blue Fire” and “Gold” are out now', 4, 500, 40);
  const { model: m, tracks } = model({ uploads: [ambiguous], events: [event('Blue Fire', -5), event('Gold', -4)] });
  assert.ok(tracks.every(t => !t.actions.some(a => a.video?.id === 'ambiguous')));
  assert.equal(m.timeline.find(i => i.title === 'Gold')?.phases.find(p => p.phase === 'release')?.channelUploads?.[0].id, 'ambiguous');
});

test('legacy format-specific decisions retain the same plan and target date', () => {
  const legacyId = 'overthinker:' + day(-12) + ':live';
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS, dive: true, decisions: {
    [legacyId]: { status: 'planned', targetDate: day(3) },
  } });
  const action = m.actions.find(a => a.id === legacyId);
  assert.equal(action?.state, 'planned');
  assert.equal(action?.targetDate, day(3));
  assert.equal(slotActions(m).find(a => a.id === legacyId), action);
  assert.equal(metric(m, 'follow-up-videos').pending, 1);
});

test('a dismissed slot is not applicable and a team tick does not turn into publication', () => {
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS, decisions: {
    ['overthinker:' + day(-12) + ':followup']: { status: 'dismissed' },
    ['roses:' + day(-38) + ':followup']: { status: 'done' },
  } });
  assert.deepEqual(metric(m, 'follow-up-videos').due, { observed: 0, target: 1 });
  assert.ok(slotActions(m).some(a => a.state === 'not-applicable'));
  assert.ok(slotActions(m).some(a => a.state === 'done'));
});

test('scheduled linked uploads are unverified and never counted as published', () => {
  const planned = { ...event('Next Song', 7), videoId: 'scheduled' };
  const privateVideo = { ...upload('scheduled', 'Artist - Next Song (Official Video)', -7, 0), live: 'upcoming' as const };
  const { model: m } = model({ events: [planned], uploads: [privateVideo], complete: true });
  assert.equal(slotActions(m)[0]?.state, 'unverified');
  assert.equal(slotActions(m)[0]?.videoId, 'scheduled');
  assert.equal(m.assets.length, 0);
  assert.equal(metric(m, 'release-videos').due.target, 0);
});

test('a crowded week can make a separate follow-up window not applicable', () => {
  const { model: m } = model({ uploads: RICH, events: [...RICH_EVENTS, event('New Song', -7)], complete: true });
  assert.ok(m.timeline.find(i => i.title === 'Overthinker')?.phases.some(p => p.note?.state === 'not-applicable'));
});

test('warm-up stage is always visible while current phase and cadence reflect saved dates and targets', () => {
  const before = model({ events: [event('Coming Soon', 15)], uploads: [] }).model;
  const warm = model({ events: [event('Coming Soon', 5)], uploads: [] }).model;
  assert.equal(before.phase, 'between');
  assert.equal(before.timeline.find(i => i.kind === 'now')?.phases[0].label, 'Pre-release planning');
  assert.deepEqual(before.timeline.find(i => i.title === 'Coming Soon')?.phases.find(p => p.phase === 'warm-up')?.uploads, []);
  assert.equal(warm.phase, 'warm-up');
  assert.ok(warm.timeline.find(i => i.title === 'Coming Soon')?.phases.some(p => p.phase === 'warm-up'));
  const active = model({ uploads: RICH, events: RICH_EVENTS, decisions: {
    'campaign:shorts-target': { status: 'planned', shortsWeeklyTarget: 3 },
  } }).model;
  assert.equal(active.figures.find(f => f.label.includes('Channel Shorts'))?.period, 'Saved team target · 12 in 28 days');
});

test('all in-window uploads stay visible with actual dates and format even without view histories', () => {
  const { model: m } = model({ uploads: RICH, events: RICH_EVENTS });
  assert.deepEqual(new Set(timelineUploads(m).map(u => u.id)), new Set(m.assets.map(u => u.id)));
  assert.ok(m.assets.every(u => u.format && Number.isFinite(Date.parse(u.publishedAt))));
  assert.ok(m.figures.every(f => f.period));
});

test('named singles, year-aware dates and same-day album/tour plans keep their identities', () => {
  const events = parseTimeline('20 Nov 2026 - Campaign launch\n3 Dec - Prep\nJan 15 - 10 Years Too Far single release, album announce + Video\nFeb 19 - single - The Dirt / Outstores announce\nMay 7 album release + general tour on sale', new Date(NOW));
  assert.deepEqual(events.map(e => e.dateISO), ['2026-11-20', '2026-12-03', '2027-01-15', '2027-02-19', '2027-05-07']);
  assert.deepEqual(events.slice(2).map(e => e.kind), ['singleRelease', 'singleRelease', 'albumRelease']);
  const { tracks } = model({ uploads: [], events });
  assert.deepEqual(tracks.map(t => t.name), ['10 Years Too Far', 'The Dirt']);
  assert.equal(parseTimeline('7 Feb - New single', new Date(NOW))[0].dateISO, '2027-02-07');
  assert.equal(parseTimeline('2026-01-15 - Historical entry', new Date(NOW))[0].dateISO, '2026-01-15');
  assert.equal(parseTimeline('Jan 2027 - New single', new Date(NOW))[0].dateISO, '2027-01-15');
  assert.equal(parseTimeline('Jan 5 - Live in 2025', new Date(NOW))[0].title, 'Live in 2025');
});

const SAVED_VACCINES_TEXT = [
  'Jan 15 - 10 Years Too Far single release, album announce + Video',
  'Feb 19 - single - The Dirt / Outstores announce / new variant for retail instores & new signed variant on D2C',
  'April 2 - single - Jean Goodsprings + new D2C store variants',
  'April 30- announce headline dates and pre-order for presale push + new D2C store variants',
  'May 4- artist presale',
  'May 7 album release + general tour on sale',
].join('\n');

test('only the verified Vaccines schedule is repaired, and the cross-year route stays upcoming', () => {
  const events = parseTimeline(SAVED_VACCINES_TEXT, new Date('2026-10-01T00:00:00Z'));
  events[0].videoId = 'team-link';
  const saved = {
    slug: 'the-vaccines-can-t-kill-a-fire-with-kindness', artist: 'The Vaccines',
    campaignName: 'Can’t Kill A Fire With Kindness', timelineText: SAVED_VACCINES_TEXT,
    plan: plan('The Vaccines', events),
  } as SavedPlan;
  const corrected = repairVaccinesSchedule(saved);
  const dates = ['2027-01-15', '2027-02-19', '2027-04-02', '2027-04-30', '2027-05-04', '2027-05-07'];
  assert.deepEqual(corrected.plan.events.map(e => e.dateISO), dates);
  assert.equal(corrected.plan.events[0].videoId, 'team-link');
  assert.equal(repairVaccinesSchedule(corrected), corrected);
  const changed = { ...saved, timelineText: saved.timelineText.replace('April 2', 'April 9') };
  assert.equal(repairVaccinesSchedule(changed), changed);
  const old = upload('historical', 'Artist - Earlier Song (Official Video)', 100, 10_000);
  const m = model({ uploads: [old], events: corrected.plan.events }).model;
  assert.equal(m.completed, false);
  assert.equal(m.health, 'Pre-release');
  assert.equal(m.nextMoment?.date, dates[0]);
  assert.equal(m.assets.length, 0);
  assert.equal(m.historical[0].publishedAt, old.publishedAt);
  assert.ok(m.timeline.filter(i => i.kind !== 'now').every(i => i.state === 'upcoming'));
  assert.ok(m.metrics.every(metric => metric.due.target === 0));
  assert.ok(slotActions(m).every(a => a.state === 'future' || a.state === 'unverified'));

  const newPlan = generatePlan('2027-01-15 - Single: 10 Years Too Far\n19 Feb - Single: The Dirt', 'The Vaccines');
  assert.deepEqual(newPlan?.events.map(e => e.dateISO), dates.slice(0, 2));
});

test('launch figures compare matched ages and the same format only', () => {
  const readings = (id: string, publishedAt: string, counts: number[]) => ({
    videoId: id, publishedAt, observations: counts.map((views, i) => ({
      ts: new Date(Date.parse(publishedAt) + (i + 1) * DAY).toISOString().slice(0, 10),
      views, likes: null, comments: null,
    })),
  });
  const uploads = RICH.map(u => u.id === 'hero2' ? { ...u, publishedAt: iso(-3) } : u);
  const m = model({ uploads, events: RICH_EVENTS, series: {
    hero2: readings('hero2', iso(-3), [134578, 169306, 218407]),
    hero1: readings('hero1', iso(-38), [100820, 183275, 242352]),
  } }).model;
  assert.deepEqual(m.launch?.comparison, {
    priorTrack: 'Roses', firstDayChangePct: 33, ageDays: 3,
    changePct: -10, currentViews: 218407, priorViews: 242352, partial: true,
  });
  assert.equal(model({ uploads, events: RICH_EVENTS }).model.launch, null);
});

test('completed campaigns retain evidence and skip active recommendations', () => {
  const { model: m } = model({ events: [event('Old Song', -60)], uploads: [upload('past', 'Artist - Old Song (Official Video)', 60, 500)] });
  assert.equal(m.completed, true);
  assert.equal(m.actions.length, 0);
  assert.equal(m.metrics.length, 0);
  assert.equal(timelineUploads(m)[0].id, 'past');
  assert.ok(m.figures.some(f => f.label === 'Campaign views' && f.value === '500'));
});

test('an early published visual leaves the calendar release upcoming', () => {
  const { model: m } = model({
    events: [event('Early Song', 4)],
    uploads: [upload('early', 'Artist - Early Song (Official Video)', 1, 1_000)],
  });
  const item = m.timeline.find(i => i.title === 'Early Song');
  assert.equal(item?.state, 'upcoming');
  assert.equal(m.nextMoment?.date, day(4));
  assert.equal(metric(m, 'release-videos').due.target, 0);
  assert.equal(metric(m, 'release-videos').full.observed, 1);
});

test('fan response keeps sample scope and the source of each quote', () => {
  const quoted = {text:'Love this song', videoId:'hero2', likes:10, theme:'song', source:'lyric video'};
  const fan = {
    display:true, quote:quoted, candidateQuotes:[{...quoted, videoId:'hero1', text:'Earlier song'}],
    tone:'mostly_positive', dominantTheme:'song',
    evidence:{assetsSampled:[{videoId:'hero2',title:'Overthinker',publishedAt:iso(-12),retrieved:100}],commentsRetrieved:100},
    confidence:'high', gates:{volume:true,freshness:true}, computedAt:iso(-0.2),rulesVersion:5,
  } as import('../../intelligence/fanResponse').FanResponse;
  const m = model({uploads:RICH,events:RICH_EVENTS,fan}).model;
  assert.equal(m.fan?.comments,100);
  assert.equal(m.fan?.assets,1);
  assert.deepEqual(m.fan?.quotes.map(q => [q.text, q.source]), [['Love this song', 'Overthinker']]);
  assert.equal(model({uploads:RICH,events:RICH_EVENTS,fan:{...fan,computedAt:iso(-9)}}).model.fan,null);
});

test('planner dates drive the shared upload schedule for new and previously saved campaigns', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const timeline = '2027-01-15 - Single: First song\n2027-01-17 - Album release';
  const plan = generatePlan(timeline, 'Example artist')!;
  const schedule = buildUploadSchedule({ plan });
  const items = schedule.days.flatMap(day => day.items);
  assert.ok(items.some(item => item.format === 'short' && item.dateISO === '2027-01-12'));
  assert.ok(items.some(item => item.format === 'video' && item.dateISO === '2027-01-15'));
  assert.ok(items.some(item => item.format === 'video' && item.dateISO === '2027-01-17'));

  const legacy = { ...plan, weeks: plan.weeks.map(week => ({
    ...week, actions: week.actions.map(({ dateISO, ...action }) => action),
  })) };
  assert.deepEqual(buildUploadSchedule({ plan: legacy }), schedule);
  const edited = generatePlan(timeline.replace('01-17', '01-24'), 'Example artist')!;
  assert.ok(buildUploadSchedule({ plan: edited }).days.some(day => day.date === '2027-01-24'));
});

test('a matching deep dive rollout follows saved milestones and its proposed asset counts', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const { VACCINES_DEEP_DIVE } = require('../../intelligence/deepDives/vaccines') as typeof import('../../intelligence/deepDives/vaccines');
  const timeline = [
    '2027-01-15 - 10 Years Too Far single release, album announce + Video',
    '2027-02-19 - single - The Dirt / Outstores announce',
    '2027-04-02 - single - Jean Goodsprings + new D2C store variants',
    '2027-04-30 - announce headline dates and pre-order for presale push',
    '2027-05-04 - artist presale',
    '2027-05-07 - album release + general tour on sale',
  ].join('\n');
  const plan = generatePlan(timeline, 'The Vaccines', null, null, 'Can’t Kill A Fire With Kindness')!;
  const schedule = buildUploadSchedule({ plan, dive: VACCINES_DEEP_DIVE });
  const items = schedule.days.flatMap(day => day.items);
  // Three for each of three singles, the trailer, the album's own video and three after it. Two Shorts a week, four in album week. A post a week, and one to say it’s out.
  assert.equal(items.filter(item => item.format === 'video').length, 14);
  assert.equal(items.filter(item => item.format === 'short').length, 48);
  assert.equal(items.filter(item => item.format === 'short' && item.dateISO >= '2027-05-07' && item.dateISO <= '2027-05-13').length, 4);
  assert.equal(items.filter(item => item.format === 'community').length, 25);
  assert.ok(items.some(item => item.dateISO === '2027-06-18' && item.title.includes('Second captured song')));
  const later = generatePlan(timeline.replace('05-07', '05-14'), 'The Vaccines', null, null, plan.campaignName)!;
  assert.ok(buildUploadSchedule({ plan: later, dive: VACCINES_DEEP_DIVE }).days.some(day =>
    day.date === '2027-06-25' && day.items.some(item => item.title.includes('Second captured song'))));
  assert.ok(!buildUploadSchedule({ plan: { ...plan, campaignName: 'Another album' }, dive: VACCINES_DEEP_DIVE })
    .days.some(day => day.items.some(item => item.title.includes('Second captured song'))));
});

test('timeline groups upload dates under the release or exact milestone without losing suggestions', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule, scheduleByTimeline } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const plan = generatePlan([
    '2027-01-15 - Single: First Song',
    '2027-02-05 - Announce tour tickets',
    '2027-02-12 - Album release',
  ].join('\n'), 'Example artist')!;
  const schedule = buildUploadSchedule({ plan });
  const timeline: import('../landingModel').TimelineItem[] = [
    { id: 'today', date: '2027-01-12', title: 'Today', kind: 'now', state: 'today', phases: [] },
    { id: 'single', date: '2027-01-15', title: 'First Song', kind: 'single', state: 'upcoming', phases: [] },
    { id: 'tour', date: '2027-02-05', title: 'Announce tour tickets', kind: 'milestone', state: 'upcoming', phases: [] },
    { id: 'album', date: '2027-02-12', title: 'Album release', kind: 'album', state: 'upcoming', phases: [] },
  ];
  const groups = scheduleByTimeline(schedule.days, timeline);
  assert.equal(groups.today, undefined);
  assert.ok(groups.single.weeks.flat().some(day => day.date === '2027-01-12'));
  assert.ok(groups.tour.weeks.flat().some(day => day.date === '2027-02-05'));
  assert.ok(groups.album.weeks.flat().some(day => day.date === '2027-02-09'));
  assert.ok(groups.album.weeks.flat().some(day => day.date === '2027-01-31' && day.items.some(item => item.assetFormat === 'trailer')), 'the trailer is the album’s, even while a single is out');
  // A day can hold something for the single and something for the album, so it's the items that have to match.
  const list = (days: typeof schedule.days) => days.flatMap(day => day.items.map(item => `${day.date} ${item.title}`)).sort();
  assert.deepEqual(list(Object.values(groups).flatMap(group => group.weeks.flat())), list(schedule.days));
});

test('upload totals split planned video formats and retain open format decisions', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const { explicitVideoFormat, scheduledAssetFormat } = require('../uploadFormats') as typeof import('../uploadFormats');
  assert.equal(explicitVideoFormat('Single: Example + lyric visualiser'), 'lyric');
  assert.equal(explicitVideoFormat('Either an official video or visualiser'), undefined);
  assert.equal(scheduledAssetFormat({ title: 'Album Premiere', format: 'premiere' }), 'unconfirmed');
  assert.equal(scheduledAssetFormat({ title: 'Official Video — My Visualiser', format: 'video' }), 'musicVideo');
  assert.equal(scheduledAssetFormat({ title: 'Performance cut', format: 'short' }), 'short');
  const plan = generatePlan('2027-01-15 - Single: One Song + visualiser\n2027-02-12 - Album release', 'Example artist')!;
  const schedule = buildUploadSchedule({ plan });
  assert.ok(schedule.days.find(day => day.date === '2027-01-15')?.items.some(item => item.assetFormat === 'visualiser'));
  assert.ok(schedule.totals.some(row => row.format === 'lyric'));
  assert.ok(schedule.days.find(day => day.date === '2027-02-12')?.items.some(item => item.assetFormat === 'visualiser'));
  assert.ok(!schedule.totals.some(row => ['unconfirmed', 'commentary'].includes(row.format)));
  assert.equal(schedule.totals.find(row => row.format === 'trailer')?.count, 1);
  assert.equal(schedule.totals.reduce((sum, row) => sum + row.count, 0), schedule.days.flatMap(day => day.items).length);
});

test('every single gets a full support package on its own timeline card, including closely spaced releases', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule, scheduleByTimeline } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const singles = [
    { id: 'a', date: '2027-01-15', title: 'First Song' },
    { id: 'b', date: '2027-01-19', title: 'Second Song' },
  ];
  const plan = generatePlan(singles.map(single => `${single.date} - Single: ${single.title}`).join('\n'), 'Example artist')!;
  const schedule = buildUploadSchedule({ plan });
  const groups = scheduleByTimeline(schedule.days, singles.map(single => ({
    ...single, kind: 'single', state: 'upcoming', phases: [],
  })));
  for (const single of singles) {
    const assets = groups[single.id].weeks.flat().flatMap(day => day.items)
      .filter(asset => asset.single?.title === single.title);
    assert.equal(assets.length, 6);
    assert.equal(assets.filter(asset => asset.assetFormat === 'short').length, 3);
    assert.ok(assets.some(asset => asset.assetFormat === 'musicVideo' && asset.dateISO === single.date));
    assert.ok(assets.some(asset => asset.assetFormat === 'lyric' && asset.dateISO > single.date));
    assert.ok(assets.some(asset => asset.assetFormat === 'community'));
  }
});

test('album schedules without a deep dive still plan six weeks of follow-through', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule, scheduleByTimeline } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const plan = generatePlan('2027-05-07 - Album release', 'Example artist')!;
  const schedule = buildUploadSchedule({ plan });
  assert.equal(schedule.scope.shortsPerWeek, 2);
  const post = schedule.scope.postAlbum!;
  assert.equal(post.end, '2027-06-18');
  assert.equal(post.weeks, 6);
  const groups = scheduleByTimeline(schedule.days, [
    { id: 'album', title: 'Album release', date: '2027-05-07', kind: 'album', state: 'upcoming', phases: [] },
    { ...post, title: 'Post-album rollout', kind: 'post-album', state: 'upcoming', phases: [] },
  ]);
  assert.equal(groups[post.id].weeks.length, 6);
  for (const [index, week] of groups[post.id].weeks.entries()) {
    const items = week.flatMap(day => day.items);
    assert.equal(items.filter(item => item.assetFormat === 'short').length, index ? 2 : 4);
    assert.ok(items.some(item => item.assetFormat === 'community'));
  }
  assert.ok(groups[post.id].weeks[5].flatMap(day => day.items)
    .some(item => item.dateISO === post.end && item.assetFormat === 'performance'));
});

test('a single two weeks before its album: nothing piles up before release day, and the weeks after are spread out', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const plan = generatePlan('2026-11-20 - Single: First Song\n2027-01-08 - Single: Last Song\n2027-01-22 - Album release', 'Example artist')!;
  const schedule = buildUploadSchedule({ plan }), items = schedule.days.flatMap(day => day.items);
  const videos = items.filter(item => item.format === 'video' && item.dateISO >= '2027-01-08').map(item => `${item.dateISO} ${item.assetFormat}`);
  assert.deepEqual(videos, ['2027-01-08 musicVideo', '2027-01-10 trailer', '2027-01-13 lyric', '2027-01-18 visualiser', '2027-01-22 visualiser',
    '2027-02-01 lyric', '2027-02-18 visualiser', '2027-03-05 performance']);
  assert.equal(schedule.scope.albumWeekShorts, 4);
  assert.ok(items.some(item => item.dateISO === '2027-01-22' && item.assetFormat === 'community'), 'a post says it’s out');
  assert.equal(items.filter(item => item.assetFormat === 'short' && item.dateISO >= '2027-01-22' && item.dateISO <= '2027-01-28').length, 4);
  // With room to breathe, a week apart as before.
  assert.ok(items.some(item => item.dateISO === '2026-12-04' && item.assetFormat === 'visualiser'));
  const singleOnly = buildUploadSchedule({ plan: generatePlan('2027-01-08 - Single: Last Song', 'Example artist')! });
  assert.ok(!singleOnly.totals.some(row => row.format === 'trailer')); assert.equal(singleOnly.scope.albumWeekShorts, undefined);
});

test('forward suggestions omit past slots and verified early uploads for the matching single', () => {
  const { generatePlan } = require('../../planEngine') as typeof import('../../planEngine');
  const { buildUploadSchedule, upcomingUploadDays } = require('../uploadSchedule') as typeof import('../uploadSchedule');
  const plan = generatePlan([
    '2027-01-15 - Single: Previous Song',
    '2027-02-19 - Single: Next Song',
    '2027-03-12 - Album release',
  ].join('\n'), 'Example artist')!;
  const tracks: import('../roadmap').TrackRoadmap[] = [{
    id: 'next', name: 'Next Song', releaseDate: '2027-02-19',
    actions: [
      { id: 'early', role: 'short', format: 'short', label: 'Teaser', date: '2027-02-10', reason: '', basis: '',
        video: { id: 'p1', date: '2027-02-10', title: 'Next Song teaser' } },
      { id: 'hero', role: 'launch', format: 'omv', label: 'Music video', date: '2027-02-19', reason: '', basis: '', scheduled: true,
        video: { id: 'p2', date: '2027-02-19', title: 'Next Song music video' } },
    ],
  }];
  const full = buildUploadSchedule({ plan });
  const upcoming = upcomingUploadDays(full.days, tracks, '2027-02-11');
  const items = upcoming.flatMap(day => day.items);
  assert.equal(full.scope.singleCount, 2);
  assert.equal(full.totals.find(item => item.format === 'musicVideo')?.count, 2);
  assert.ok(upcoming.every(day => day.date >= '2027-02-11'));
  assert.ok(!items.some(item => item.single?.title === 'Previous Song' || item.purpose === 'teaser'));
  assert.ok(items.some(item => item.single?.title === 'Next Song' && item.purpose === 'launch'));
  assert.ok(items.some(item => item.single?.title === 'Next Song' && item.purpose === 'short'));
  assert.ok(items.some(item => item.dateISO === '2027-04-23' && item.assetFormat === 'performance'));
});

test('numbered release keeps its link and displays the official video before a same-day visualiser in Release', () => {
  const { model: m, tracks } = model({
    events: [event('Single 1 Rattle The Cage', -10)],
    uploads: [
      upload('visual', 'Artist - Rattle The Cage (Official Visualizer)', 10, 345_900, 233),
      { ...upload('official', 'Artist - Rattle The Cage (Official Music Video)', 10, 4_300_000, 237),
        publishedAt: new Date(Date.parse(iso(-10)) + 3_600_000).toISOString() },
      upload('short', 'Rattle The Cage out now', 10, 50_500, 18),
      upload('unrelated', 'Artist - Different Song (Official Visualizer)', 8, 1_000, 233),
    ],
  });
  const track = tracks.find(track => track.name === 'Rattle The Cage')!;
  assert.equal(track.id, 'single1rattlethecage:' + day(-10));
  assert.equal(tracks.length, 1);
  const release = m.timeline.find(item => item.id === 'release-' + track.id)!;
  assert.deepEqual(release.phases.find(phase => phase.phase === 'release')?.uploads.map(asset => asset.id), ['official', 'visual', 'short']);
  assert.deepEqual(release.phases.find(phase => phase.phase === 'follow-up')?.uploads.map(asset => asset.id), []);
  assert.equal(metric(m, 'release-videos').due.observed, 1);
  assert.equal(metric(m, 'follow-up-videos').due.observed, 0);
  assert.ok(!release.phases.find(phase => phase.phase === 'release')?.action);
  assert.deepEqual(release.phases.find(phase => phase.phase === 'follow-up')?.channelUploads?.map(asset => asset.id), ['unrelated']);
});

test('three stages use the actual main asset date and show date-only Shorts without counting them as track coverage', () => {
  const { model: m } = model({
    events: [event('Single: Next Song', -9)],
    uploads: [
      upload('before', 'Next Song teaser', 11, 20, 30),
      upload('main', 'Artist - Next Song (Official Visualizer)', 10, 1000),
      upload('day', 'Next Song out now', 10, 50, 25),
      upload('later-short', 'Next Song chorus', 9, 70, 30),
      upload('later-video', 'Artist - Next Song (Official Music Video)', 6, 1500),
      upload('unrelated-before', 'Another song', 11, 500, 26),
      upload('unrelated-day', 'Different song', 10, 500, 26),
      upload('unrelated-short', 'A different song', 8, 500, 26),
    ],
  });
  const release = m.timeline.find(item => item.title === 'Next Song')!;
  assert.equal(release.releaseAnchor, day(-10));
  assert.equal(release.releaseVideoId, 'main');
  assert.deepEqual(release.phases.map(phase => [phase.phase, phase.uploads.map(upload => upload.id)]), [
    ['warm-up', ['before']], ['release', ['main', 'day']], ['follow-up', ['later-short', 'later-video']],
  ]);
  assert.deepEqual(release.phases.map(phase => phase.channelUploads?.map(upload => upload.id)), [
    ['unrelated-before'], ['unrelated-day'], ['unrelated-short'],
  ]);
  assert.equal(m.timeline.some(item => item.kind === 'uploads'), false);
});
