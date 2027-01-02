// @ts-nocheck
/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const { alike, analyse, bareSong, playbook, readDate, tidyShort } = require('../analyse');
const { buildBrief } = require('../brief');
const { buildDeck } = require('../story');
const { buildLooks, coloursOf, contrast } = require('../look');
const { cleanAnswers } = require('../answers');
const { barsIn } = require('../youtube');
const { factSheet, linesOf, rewrite, write } = require('../writer');
const { kindOfShort } = require('../chapters');
const { askClaude } = require('../claude');

/** A made-up artist: one album in June 2025 with two official videos, then silence, then a run of live Shorts. */
function channel(change = {}) {
  let n = 0;
  const up = (title, at, views, more = {}) => ({ id: `v${String(++n).padStart(10, '0')}`, title, at: `${at}T12:00:00Z`, dur: 210, short: false, views, likes: views / 50, comments: 200, desc: 'Listen to the new album ‘Night Bus’: https://x.co/nb', premiere: false, hd: true, ...more });
  const short = (title, at, views) => up(title, at, views, { dur: 30, short: true, desc: '' });
  const uploads = [
    up('Mara Vale - Harbour (Official Video)', '2019-05-01', 9_000_000, { desc: 'Pre-order the brand new album, ‘Night Bus’: https://x.co/nb' }),
    up('Mara Vale - Kerosene (Official Video)', '2020-02-01', 4_000_000, { desc: 'Pre-order the brand new album, ‘Night Bus’: https://x.co/nb' }),
    up('Mara Vale - Lantern (Official Video)', '2025-03-01', 900_000, { premiere: true }),
    up('Mara Vale - Tidewater (Official Audio)', '2025-04-05', 880_000),
    up('Mara Vale - Ribbon (Official Video)', '2025-05-10', 700_000),
    ...['Night Bus', 'Glass', 'Orchard', 'Velvet', 'Sundial', 'Marrow', 'Parade', 'Copper'].map(s => up(`Mara Vale - ${s} (Official Audio)`, '2025-06-06', 60_000)),
    ...['Harbour', 'Lantern', 'Glass', 'Ribbon', 'Kerosene', 'Velvet'].map((s, i) => short(`${s}, live at Glastonbury`, `2026-11-${10 + i}`, 12_000 + i)),
    short('Hounds of Love. Kate Bush cover.', '2026-11-20', 600_000),
  ];
  return {
    at: '2026-12-20T09:00:00Z',
    channel: { id: 'UC0000000000000000000000', name: 'Mara Vale', handle: '@maravale', avatar: '', banner: '', subs: 1000, views: 1, since: '', about: '', trailer: false, genres: [] },
    uploads, playlists: null, pulse: {},
    remarks: [{ text: 'the bassline and the vocals on this are something else', likes: 900, at: '2025-04-06', videoId: uploads[3].id, byArtist: false }, { text: 'please put this live version out in full', likes: 400, at: '2025-04-06', videoId: uploads[2].id, byArtist: false }],
    ...change,
  };
}
const answers = more => cleanAnswers({ who: 'label', next: 'none', have: ['live'], ...more });
const text = deck => JSON.stringify([deck.slides, deck.more]);
/** Every page, with the ones behind the button at the end back in. */
const whole = deck => ({ ...deck, slides: [...deck.slides.slice(0, -1), ...(deck.more ?? []).map(m => m.slide), deck.slides.at(-1)], more: undefined });

test('songs are the same song however the title dresses them up', () => {
  assert.equal(bareSong('Mara Vale - Only feat. Somebody Else (Official Audio)', 'Mara Vale'), 'Only');
  assert.equal(bareSong('Mara Vale - Only (Live from The Troubadour)', 'Mara Vale'), 'Only');
  assert.equal(bareSong('Mar Vale - Only (Visualizer)', 'Mara Vale'), 'Only');
  assert.equal(tidyShort('Now, we can start.'), 'Now, we can start');
});

test('the campaign is found, named and dated from the channel itself', () => {
  const era = analyse(channel()).eras.at(-1);
  assert.equal(era.name, 'Night Bus');
  assert.equal(era.kind, 'album');
  assert.equal(era.drop.slice(0, 10), '2025-06-06');
  assert.equal(era.start.slice(0, 10), '2025-03-01');
});

test('an old description promoting a later album does not rename the older record', () => {
  const c = channel();
  c.uploads.push(...['One', 'Two', 'Three'].map((s, i) => ({ ...c.uploads[0], id: `old${i}0000000`, title: `Mara Vale - Early ${s} (Official Audio)`, at: '2018-01-10T12:00:00Z' })));
  const eras = analyse(c).eras;
  assert.equal(eras.filter(e => e.name === 'Night Bus').length, 1);
  assert.equal(eras.at(-1).name, 'Night Bus');
});

test('the five stages say what happened', () => {
  const A = analyse(channel()), v = Object.fromEntries(playbook(A.eras.at(-1), A.clips, A.songs, A.now).map(s => [s.key, s.verdict]));
  assert.deepEqual(v, { build: 'missing', hero: 'done', extend: 'missing', release: 'partly', always: 'missing' });
});

test('out-of-date and wrong-artist descriptions are caught, and only claimed as what they say', () => {
  const c = channel();
  c.uploads[1].desc = 'Official video\nWatch more videos by Someone Else: https://x.co/mara';
  const signs = analyse(c).signs.signs;
  assert.equal(signs.find(s => s.clip.label === 'Harbour').problem, 'old news');
  assert.equal(signs.find(s => s.clip.label === 'Kerosene').found, 'Someone Else');
  assert.doesNotMatch(text(buildDeck(c, answers(), buildLooks(c, {}), 'x')), /sends (people|fans)/i);
});

test('a record already announced is picked up, with its date and any second spelling', () => {
  const c = channel();
  c.uploads[4].desc = 'New Album “The Long Way Round” out Mar 5 2027';
  c.uploads.push({ ...c.uploads[4], id: 'next0000000', title: 'Mara Vale - Signal (Official Video)', at: '2026-12-01T12:00:00Z', desc: 'Upcoming album THE LONG WAY AROUND - PRE-ORDER HERE' });
  const { coming } = analyse(c);
  assert.equal(coming.name, 'The Long Way Around');
  assert.equal(coming.date, '2027-03-05');
  assert.equal(coming.other.name, 'The Long Way Round');
  assert.equal(buildBrief(c).questions.find(q => q.key === 'next').options[0].label, 'The Long Way Around');
});

test('advice names real videos, stays short enough to act on, and never mentions rights or promises growth', () => {
  const deck = buildDeck(channel(), answers(), buildLooks(channel(), {}), 'x'), moves = deck.slides.find(s => s.id === 'moves').data.moves;
  assert.ok(moves.length >= 2 && moves.length <= 3);
  // Nobody reads a paragraph on a slide.
  for (const m of [...moves, ...deck.slides.map(s => s.next).filter(Boolean)]) assert.ok(m.title.length <= 64 && m.do.length <= 150, m.title + ' ' + m.do);
  assert.ok(moves.every(m => m.link.startsWith('https://artists.youtube/resources/')));
  assert.doesNotMatch(text(deck), /\b(cleared?|clearance|rights|licen[cs]e|will grow|guarantee|proven|runway|sustain|activation|funnel)\b/i);
  assert.doesNotMatch(text(deck), /undefined|NaN|\[object|null (views|days)/);
});

test('swap the artist and the advice changes', () => {
  const a = buildDeck(channel(), answers(), buildLooks(channel(), {}), 'x');
  const c = channel(); c.uploads = c.uploads.filter(u => !u.short);
  const b = buildDeck(c, answers({ have: ['phone'] }), buildLooks(c, {}), 'x');
  const titles = d => d.slides.find(s => s.id === 'moves').data.moves.map(m => m.title);
  assert.notDeepEqual(titles(a), titles(b));
  assert.notEqual(a.title, b.title);
});

test('a confirmed date becomes the centre of the plan', () => {
  const deck = buildDeck(channel(), answers({ next: 'single', nextName: 'Signal', nextDate: '2027-03-05' }), buildLooks(channel(), {}), 'x');
  const plan = deck.slides.find(s => s.id === 'plan');
  assert.match(plan.say.kicker, /5 Mar/);
  assert.ok(plan.data.cards.some(c => c.when === '5 Mar' && /Signal/.test(c.name)));
  assert.equal(plan.data.lanes.find(l => l.key === 'video').cells[plan.data.out], 1);
});

test('dates without a year mean the next one', () => {
  assert.equal(new Date(readDate('out January 22', Date.parse('2026-11-01'))).toISOString().slice(0, 10), '2027-01-22');
  assert.ok(alike('allthingskingsmen', 'allthekingsmen') > 0.7);
});

test('every look can be read, whatever colours the videos have', () => {
  for (const colours of [['#101010', '#0b0b0c'], ['#fefefe', '#f4f4f0'], ['#ff0033', '#00ff66'], ['#7a7a7a', '#808080']]) {
    const c = channel(), frames = Object.fromEntries(c.uploads.map(u => [u.id, { n: 0, colours, light: 90 }]));
    for (const l of buildLooks(c, frames)) {
      assert.ok(contrast(l.ink, l.bg) >= 5.9, `${l.id} text on ${colours}`);
      assert.ok(contrast(l.accent, l.bg) >= 4.4, `${l.id} accent on ${colours}`);
      assert.ok(contrast(l.onpop, l.pop) >= 4.4, `${l.id} block on ${colours}`);
    }
  }
  assert.ok(coloursOf(Buffer.alloc(300, 40)).colours.length >= 1);
});

test('cinema bars are measured, and a dark picture is not mistaken for one', () => {
  const w = 16, h = 20, px = Buffer.alloc(w * h * 3, 120);
  px.fill(0, 0, w * 3 * 2); px.fill(0, w * 3 * (h - 2));
  assert.equal(barsIn(px, w, h), 0.1);
  assert.equal(barsIn(Buffer.alloc(w * h * 3, 0), w, h), 0);
});

test('only answers we asked for get through', () => {
  const a = cleanAnswers({ who: 'hacker', next: 'album', nextName: '<b>Hi</b>', nextDate: 'soon', have: ['live', 'jet'], era: 5 });
  assert.equal(a.who, 'label'); assert.equal(a.nextDate, undefined); assert.deepEqual(a.have, ['live']); assert.doesNotMatch(a.nextName, /[<>]/);
});

export {};

test('an old request is never quoted as if it were still open', () => {
  const at = (when: string) => { const base = channel(); return analyse({ ...base, remarks: ['2016-03-01', '2020-01-01'].map((d, i) => ({ text: i ? 'her voice on this one gives me chills' : 'I want a video for this song, right now', likes: 240, at: i ? d : when, videoId: base.uploads[i].id, byArtist: false })) }).fans; };
  assert.equal(at('2016-03-01').some(f => f.kind === 'ask'), false);
  assert.equal(at('2026-11-01').some(f => f.kind === 'ask'), true);
});

const { readWorld } = require('../world');
const { findAngles } = require('../angle');
const { playbook: stagesOf } = require('../analyse');
const { extras } = require('../story');
const named = () => { const base = channel(); let n = 500; const add = (title, at, short, views = 40_000) => ({ ...base.uploads[0], id: `w${String(++n).padStart(10, '0')}`, title, at: `${at}T12:00:00Z`, short, dur: short ? 30 : 260, views, desc: '' });
  return { ...base, uploads: [...base.uploads, add('Mara Vale - Kitchen Tapes (Lantern)', '2026-02-01', false, 300_000), add('Mara Vale - Kitchen Tapes (Glass)', '2026-02-20', false, 200_000), add('Mara Vale - Kitchen Tapes (Velvet)', '2026-03-12', false, 150_000), add('weirdos to the front please!', '2026-05-01', true), add('TICKETS ON SALE NOW for the spring tour', '2026-05-09', true, 900_000)] }; };

test('a named series is found, belongs to the songs in it, and names the idea', () => {
  const A = analyse(named()), W = readWorld(named(), A);
  assert.equal(W.series?.name, 'Kitchen Tapes');
  assert.ok(A.songs.get('lantern').versions.some(v => /Kitchen Tapes/.test(v.title)));
  assert.equal(Array.from(A.songs.keys()).some(k => k.includes('kitchen')), false);
});

test('their own words are used, their adverts are not', () => {
  const W = readWorld(named(), analyse(named()));
  assert.ok(W.lines.some(l => /weirdos/.test(l.text)));
  assert.equal(W.lines.some(l => /tickets/i.test(l.text)), false);
});

test('planning a record fills in the pattern: every format, no long gaps, and live is never the default', () => {
  const read = named(), build = more => whole(buildDeck(read, answers({ next: 'album', nextName: 'Slow Train', ...more }), buildLooks(read, {}), 'x', {}));
  const dated = build({ nextDate: '2027-04-16', singles: '2', moment: 'show' }), ids = dated.slides.map(s => s.id), P = dated.slides.find(s => s.id === 'plan').data;
  assert.ok(ids.includes('rollout') && ids.includes('check')); assert.equal(new Set(ids).size, ids.length);
  assert.ok(P.cards.some(c => c.when === '16 Apr'));
  assert.equal(/\b(Nov|Dec)\b/.test(JSON.stringify(P)), false);
  const lane = k => P.lanes.find(l => l.key === k)?.cells.filter(Boolean).length ?? 0;
  assert.equal(lane('video'), 3); assert.ok(lane('words') >= 3); assert.ok(lane('live') >= 1 && lane('live') < lane('video') + lane('words'));
  // From the first video on, something full-length at least every four weeks.
  const full = Array.from({ length: P.weeks }, (_, w) => P.lanes.some(l => l.key !== 'shorts' && l.cells[w])), first = full.indexOf(true);
  let gap = 0; for (let w = first; w < P.weeks - 3; w++) { gap = full[w] ? 0 : gap + 1; assert.ok(gap <= 4, `week ${w}`); }
  assert.ok(build({}).slides.find(s => s.id === 'plan').data.cards.some(c => /weeks before/.test(c.when)));
  const none = build({ next: 'none' }); assert.equal(none.slides.some(s => s.id === 'check'), false);
  // With nothing coming, the plan is real songs that are missing something, and never the same format twice running.
  const cards = none.slides.find(s => s.id === 'plan').data.cards; assert.ok(cards.length >= 3 && cards.every(c => c.name));
  // The songs the last page names come first, in the kind of video it names. After those, never the same kind twice running.
  const told = none.slides.at(-1).data.moves.flatMap(m => m.makes ?? []).length;
  cards.slice(1).forEach((c, i) => assert.ok(i + 1 < told || c.what.split('.')[0] !== cards[i].what.split('.')[0], c.what));
});

test('big songs with no live version are one of the big ideas, with two to film and not ten', () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), idea = deck.slides.find(s => s.data?.key === 'nolive');
  assert.ok(idea);
  assert.match(idea.data.does.title, /^Put up Harbour and Kerosene, live$/);
  assert.match(idea.data.does.act, /Not every single needs one/);
  const holes = deck.slides.find(s => s.id === 'songs').data; assert.equal(holes.cols[holes.hole], 'Live or acoustic'); assert.ok(holes.rows.every(r => !r.slots[2]));
  // One idea or two, each about something different, and nothing longer than a breath.
  const ideas = deck.slides.filter(s => s.scene === 'idea'); assert.ok(ideas.length >= 1 && ideas.length <= 2); assert.ok(deck.slides.length <= 17); // With the two behind the cards at the end.
  for (const s of ideas) { assert.ok(s.say.body.length <= 130 && s.say.punch.length <= 150, s.say.body + s.say.punch); assert.ok(s.data.does.link.startsWith('https://artists.youtube/')); }
});

test('live is only pushed where it earns it', () => {
  const read = channel(), live = ['Harbour', 'Kerosene', 'Lantern', 'Ribbon'].map((s, i) => ({ ...read.uploads[3], id: `l000000000${i}`, title: `Mara Vale - ${s} (Live at the Hall)`, at: `2025-0${i + 2}-01T12:00:00Z`, views: 1_500 }));
  const deck = buildDeck({ ...read, uploads: [...read.uploads, ...live] }, answers(), buildLooks(read, {}), 'x'), roll = deck.slides.find(s => s.id === 'rollout');
  assert.equal(roll.data.steps.some(s => s.name === 'Live'), false);
  assert.match(roll.say.punch, /Save it for one big moment/);
  assert.equal(deck.slides.find(s => s.id === 'works').data.rows.find(r => r.name === 'Live videos').tag, 'Make it an event');
});

/** A rapper: official videos, one lyric video, Shorts that announce things, and nothing live anywhere. */
function rapper(more = [], remarks = []) {
  let n = 0;
  const up = (title, at, views, x = {}) => ({ id: `r${String(++n).padStart(10, '0')}`, title, at: `${at}T12:00:00Z`, dur: 180, short: false, views, likes: views / 40, comments: 300, desc: 'Listen now', premiere: false, hd: true, ...x });
  const uploads = [
    ...[['Wire', '2019-05-01', 29e6], ['Ninety', '2020-02-01', 22e6], ['Press', '2021-02-01', 19e6], ['Current', '2022-03-01', 11e6], ['Static', '2022-07-07', 10e6], ['Coolant', '2025-11-10', 28e5], ['Shrug', '2025-12-04', 32e5], ['Ledger', '2026-02-26', 4e5], ['Meter', '2026-04-09', 22e5], ['Trigger Finger', '2026-05-07', 11e5]].map(([s, at, v]) => up(`Kilo V - ${s} (Official Video)`, at, v)),
    up('Kilo V - Runway (Official Lyric Video)', '2026-08-27', 32e4), up('Kilo V - Runway (Official Video)', '2026-10-08', 16e5),
    ...['OUT NOW on all platforms', 'Thursday 7pm', 'Pick one and I drop tonight', 'Last man standing', 'Good music'].map((s, i) => up(s, `2026-0${i + 2}-20`, 3e4, { dur: 20, short: true })),
    ...more.map(([title, at, views, x]) => up(title, at, views, x)),
  ];
  return { ...channel(), at: '2026-12-20T09:00:00Z', channel: { ...channel().channel, name: 'Kilo V', handle: '@kilov', genres: ['Hip hop music'] }, uploads, remarks: remarks.map((text, i) => ({ text, likes: 5, at: '2026-11-01', videoId: uploads[i % 10].id, byArtist: false })) };
}
/** Everything a deck says in our words. YouTube's own lines can list live among the versions. */
const ours = deck => JSON.stringify([...deck.slides, ...(deck.more ?? []).map(m => m.slide)].filter(s => s.id !== 'check'), (k, v) => (k === 'guide' || k === 'link' ? undefined : v));
const LIVE_WORDS = /\blive\b|acoustic/i;

test('having no live videos is never the reason to ask for one', () => {
  const read = rapper(); assert.equal(analyse(read).stage, null);
  const { clashes } = require('../agree');
  for (const job of ['fix', 'good', 'fans', 'audit', 'plan', 'all']) for (const next of ['none', 'album', 'single']) for (const asset of [undefined, 'song', 'people', 'look', 'fans']) for (const planned of [undefined, [], ['omv', 'shorts']]) {
    const deck = buildDeck(read, cleanAnswers({ job, next, asset, planned, have: [] }), buildLooks(read, {}), 'x'), said = ours(deck).replace(/"name":"Live","last":0,"planned":false[^}]*Nothing on the channel points to it\.[^}]*}/, '');
    assert.doesNotMatch(said, LIVE_WORDS, `${job} ${next} ${asset}: ${said.match(/.{60}(\blive\b|acoustic).{40}/i)?.[0]}`);
    assert.deepEqual(clashes(deck), [], `${job} ${next} ${asset}`); assert.ok(deck.slides.at(-1).data.moves.length >= 2);
  }
  assert.doesNotMatch(JSON.stringify(buildBrief(read)), /Missing live versions|What’s missing most/);
});

test('a kind of video nobody has tried is a trial, and the calendar and the comparison agree', () => {
  const read = rapper(), d = buildDeck(read, cleanAnswers({ job: 'plan', next: 'album', planned: ['omv', 'shorts'] }), buildLooks(read, {}), 'x'), lanes = d.slides.find(s => s.id === 'plan').data.lanes, n = k => lanes.find(l => l.key === k)?.cells.reduce((a, b) => a + b, 0) ?? 0;
  assert.equal(n('live'), 0); assert.ok(n('extra') >= 1 && n('extra') <= 2, String(n('extra'))); assert.ok(n('words') >= 5);
  assert.equal(d.slides.find(s => s.id === 'compare').data.rows.find(r => r.name === 'Behind the scenes').tag, 'Try it');
});

test('the other take is never the kind that does worst here', () => {
  const xs = (kind, v, m) => ['Wire', 'Ninety', 'Press'].map((s, i) => [`Kilo V - ${s} (${kind})`, `2026-0${i + 1}-${m}`, v]), read = rapper([...xs('Behind the Scenes', 2e3, 15), ...xs('Lyric Video', 3e5, 16)]);
  for (const next of ['album', 'single', 'none']) { const d = buildDeck(read, cleanAnswers({ job: 'plan', next, planned: ['omv'] }), buildLooks(read, {}), 'x'), lanes = d.slides.find(s => s.id === 'plan').data; assert.doesNotMatch(JSON.stringify(lanes.cards), /Behind the scenes/); }
  const { other } = require('../direct'); assert.equal(other(analyse(read), cleanAnswers({})), 'remix');
});

test('acoustic is never pencilled in for somebody who has never done it', () => {
  // Plays live, and nothing acoustic anywhere.
  const gig = ['Wire', 'Ninety', 'Press', 'Current'].map((s, i) => [`Kilo V - ${s} (Live)`, `2026-0${i + 1}-15`, 5e5]), read = rapper(gig); assert.equal(analyse(read).stage.why, 'videos');
  const { clashes } = require('../agree');
  for (const next of ['none', 'album', 'single', 'tour']) for (const asset of ['song', 'people', 'live']) { const d = buildDeck(read, cleanAnswers({ job: 'plan', next, asset, planned: ['omv'] }), buildLooks(read, {}), 'x'); assert.doesNotMatch(ours(d).replace(/Live, acoustic|Live or acoustic/g, ''), /acoustic/i, `${next} ${asset}`); assert.deepEqual(clashes(d), []); }
  const unplugged = rapper([...gig, ['Kilo V - Static (Acoustic)', '2026-06-15', 6e5], ['Kilo V - Shrug (Acoustic)', '2026-06-25', 6e5], ['Kilo V - Meter (Acoustic)', '2026-07-15', 6e5]]);
  assert.match(ours(buildDeck(unplugged, cleanAnswers({ job: 'plan', next: 'album', asset: 'people', planned: ['omv'] }), buildLooks(unplugged, {}), 'x')), /One acoustic take/);
});

test('live comes up when the channel, the fans or the team point to it, and it says which', () => {
  const row = (read, more = {}) => buildDeck(read, cleanAnswers({ job: 'plan', next: 'album', planned: ['omv', 'shorts'], ...more }), buildLooks(read, {}), 'x').slides.find(s => s.id === 'compare').data.rows.find(r => r.name === 'Live');
  const clips = v => [1, 2, 3].map(i => [`Wire, live in Leeds ${i}`, `2026-0${i + 5}-11`, v, { dur: 25, short: true }]);
  assert.equal(row(rapper()).tone, 'skip');
  assert.equal(analyse(rapper(clips(4e4))).stage.why, 'shorts'); assert.match(row(rapper(clips(4e4))).do, /^Live clips hold up here as Shorts/);
  assert.equal(analyse(rapper(clips(2e3))).stage, null); // They tried it and nobody watched.
  const fans = [...Array(6).fill('saw him live last year, unreal'), ...Array(40).fill('this one is cold')];
  assert.equal(analyse(rapper([], fans)).stage.why, 'fans'); assert.match(row(rapper([], fans)).do, /^Fans here bring up the shows/);
  assert.equal(analyse(rapper([], Array(40).fill('I live in Leeds and this is on every day'))).stage, null);
  assert.match(row(rapper(), { have: ['live'] }).do, /^You told us/); assert.equal(row(rapper(), { planned: ['omv', 'live'] }).tone, 'keep');
  const quiet = ['Wire', 'Ninety', 'Press'].map((s, i) => [`Kilo V - ${s} (Live)`, `2026-0${i + 1}-15`, 2e3]), lyric = ['Wire', 'Ninety', 'Press'].map((s, i) => [`Kilo V - ${s} (Lyric Video)`, `2026-0${i + 1}-16`, 3e5]);
  assert.equal(analyse(rapper([...quiet, ...lyric])).stage, null);
  // A band whose festival clips are mostly quiet, but two flew. That's an event, not a no.
  const some = rapper([...quiet, ...lyric, ['Kilo V - Current (Live at Brixton)', '2025-09-01', 6e5], ['Kilo V - Static (Live at Brixton)', '2025-09-02', 4e5], ...['Shrug', 'Meter'].map((s, i) => [`Kilo V - ${s} (Live)`, `2026-0${i + 4}-15`, 2e3])]);
  assert.equal(analyse(some).stage.why, 'videos'); assert.equal(row(some).tag, 'Just one'); assert.match(row(some).do, /the best got 600K/);
});

test('fans steer which kind of video comes next, and never talk us into one that has gone quiet', () => {
  const noise = Array(60).fill('this one is cold'), plan = (read, planned = ['omv', 'shorts']) => buildDeck(read, cleanAnswers({ job: 'plan', next: 'album', asset: 'song', planned }), buildLooks(read, {}), 'x'), row = (d, n) => d.slides.find(s => s.id === 'compare').data.rows.find(r => r.name === n);
  // Two people isn't a pattern. Three is.
  assert.deepEqual(analyse(rapper([], [...noise, 'need the remix', 'drop the remix'])).steer, {});
  const remix = rapper([], [...noise, 'need the remix', 'drop the remix', 'when is the remix coming']); assert.deepEqual(analyse(remix).steer.remix, { why: 'ask', n: 3, of: 63 });
  assert.equal(plan(remix).slides.find(s => s.id === 'asset').data.steps.find(s => s.name === 'Remix').tag, 'Fans ask for it');
  const bts = plan(rapper([], [...noise, ...Array(4).fill('please post the behind the scenes')])); assert.equal(row(bts, 'Behind the scenes').tone, 'add'); assert.match(row(bts, 'Behind the scenes').do, /Fans ask for it: 4 of the 64 comments we read/);
  // Talking about the bars backs up a lyric video, and it's said as talk and not as a request.
  const bars = plan(rapper([], [...noise, ...Array(9).fill('the wordplay on this is unreal')])); assert.match(row(bars, 'Lyric videos').do, /The words come up in 9 of the 69 comments/); assert.doesNotMatch(row(bars, 'Lyric videos').do, /ask/);
  // Tried, and nobody watched. Asking doesn't change that.
  const dead = ['Wire', 'Ninety', 'Press'].map((s, i) => [`Kilo V - ${s} (Behind the Scenes)`, `2026-0${i + 1}-15`, 2e3]), lyric = ['Wire', 'Ninety', 'Press'].map((s, i) => [`Kilo V - ${s} (Lyric Video)`, `2026-0${i + 1}-16`, 3e5]);
  assert.equal(row(plan(rapper([...dead, ...lyric], [...noise, ...Array(4).fill('please post the behind the scenes')])), 'Behind the scenes').tone, 'skip');
  // Three in a thousand is noise.
  assert.deepEqual(analyse(rapper([], [...Array(900).fill('cold'), ...Array(3).fill('need the remix')])).steer, {});
  const { clashes } = require('../agree'); for (const d of [bts, bars, plan(remix)]) assert.deepEqual(clashes(d), []);
});

test('the headline writer can’t bring live up by itself', () => {
  const read = rapper(), deck = buildDeck(read, cleanAnswers({ job: 'all', next: 'none' }), buildLooks(read, {}), 'x'), id = deck.slides.find(s => s.id === 'rhythm')?.id ?? 'today', out = rewrite({ ...deck, slides: deck.slides.map(s => (s.id === id ? { ...s, scene: 'x' } : s)) }, { [id]: { head: 'Play one of them live.' } }, factSheet(deck, read));
  assert.match(out.dropped[0].why, /brings up live/);
});

test('an artist who drops the “The” is still the artist, not a song', () => {
  const read = channel(); read.channel.name = 'The Mara Vales';
  read.uploads = read.uploads.map((u, i) => ({ ...u, title: u.title.replace('Mara Vale - ', i % 3 === 0 ? 'Mara Vales ft. Boy George - ' : i % 3 === 1 ? 'Mara Vales - ' : 'The Mara Vales - ') }));
  const names = Array.from(analyse(read).songs.values()).map(s => s.name);
  assert.ok(names.includes('Harbour') && names.includes('Kerosene')); assert.equal(names.some(n => /Mara/.test(n)), false);
});

test('two different artists do not get the same deck', () => {
  const heads = r => buildDeck(r, answers({}), buildLooks(r, {}), 'x', {}).slides.slice(0, 5).map(s => s.say.head + s.data.big).join('|');
  assert.notEqual(heads(channel()), heads(named()));
});

test('a rewritten line only gets in if the slide can back it up', () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), sheet = factSheet(deck, read);
  const id = 'last', plain = deck.slides.find(s => s.id === id).say.head;
  const put = head => { const r = rewrite(deck, { [id]: { head } }, sheet); return [r.deck.slides.find(s => s.id === id).say.head, r.dropped[0]?.why ?? '']; };
  assert.equal(put('Lantern got its video.\nRibbon did too.')[0], 'Lantern got its video.\nRibbon did too.');
  for (const [bad, why] of [['Four million fans.\nAll gone.', /figure/], ['Lantern first.\nThen a call from Dave Grohl.', /name/], ['Unlock the album.', /stock/], ['Lantern.\nThe best one yet.', /too much/], ['They said “buy my shoes”.', /quote/]]) {
    const [head, reason] = put(bad); assert.equal(head, plain, bad); assert.match(reason, why, bad);
  }
});

test('the writer gets one retry, a second reader, and never leaves a doubtful line in', async () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), sheet = factSheet(deck, read);
  const plain = id => deck.slides.find(s => s.id === id).say.head, now = (d, id) => d.slides.find(s => s.id === id).say.head;
  const calls = [];
  const ask = replies => async (system, user, kind) => { calls.push(kind); const r = replies.shift(); if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); };
  // One good line, one with an invented figure that gets fixed, one the reader doubts twice.
  let out = await write(deck, sheet, ask([
    { idea: 'i', lines: { last: { head: 'Lantern got its video.\nRibbon did too.' }, songs: { head: '99 million reasons.' }, works: { head: 'Lantern went quiet.\nSad.' } } },
    { fail: { works: 'a feeling' } },
    { lines: { songs: { head: 'Harbour still pulls\nthem in.' }, works: { head: 'Lantern went very quiet.' } } },
    { fail: { works: 'still a feeling' } },
  ]));
  assert.equal(now(out.deck, 'last'), 'Lantern got its video.\nRibbon did too.');
  assert.equal(now(out.deck, 'songs'), 'Harbour still pulls\nthem in.');
  assert.equal(now(out.deck, 'works'), plain('works'));
  assert.deepEqual(calls, ['write', 'check', 'write', 'check']);
  // If the reader never answers, nothing changes.
  out = await write(deck, sheet, ask([{ lines: { last: { head: 'Lantern got its video.' } } }, new Error('down')]));
  assert.equal(now(out.deck, 'last'), plain('last'));
  // Rubbish back means the plain deck.
  out = await write(deck, sheet, ask(['sorry, I can’t']));
  assert.equal(out.deck, deck);
});

test('nobody else’s line can be reused, and an artist never sees their own deck as the example', () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), sheet = factSheet(deck, read);
  assert.match(rewrite(deck, { last: { head: 'The channel isn’t quiet.\nIt’s busy without a job.' } }, sheet).dropped[0].why, /already said about Palaye Royale/);
  assert.ok(!factSheet({ ...deck, artist: 'IDLES' }, read).past.some(p => p.artist === 'IDLES'));
});

test('the writer can be paid for by a Claude account or by Vercel credit', async () => {
  const was = { fetch: globalThis.fetch, key: process.env.ANTHROPIC_API_KEY }, seen = [];
  globalThis.fetch = async (url, o) => { seen.push([String(url), o.headers]); return { ok: true, json: async () => (String(url).includes('anthropic.com') ? { content: [{ type: 'thinking' }, { type: 'text', text: 'a' }] } : { choices: [{ message: { content: 'b' } }] }) }; };
  try {
    delete process.env.ANTHROPIC_API_KEY;
    assert.equal(await askClaude(new Headers({ 'x-vercel-oidc-token': 't' }))('s', 'u', 'write'), 'b');
    process.env.ANTHROPIC_API_KEY = 'k';
    assert.equal(await askClaude(new Headers())('s', 'u', 'check'), 'a');
    assert.match(seen[0][0], /ai-gateway\.vercel\.sh/); assert.equal(seen[0][1].Authorization, 'Bearer t');
    assert.match(seen[1][0], /api\.anthropic\.com/); assert.equal(seen[1][1]['x-api-key'], 'k');
  } finally { globalThis.fetch = was.fetch; if (was.key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = was.key; }
});

test('an album is found however it was put out, and old songs don’t start new campaigns', () => {
  const base = channel(), extra = (id, title, at, views, more = {}) => ({ ...base.uploads[0], id, title, at: `${at}T12:00:00Z`, views, desc: '', ...more });
  const uploads = [...base.uploads,
    extra('w0000000001', 'Mara Vale - Quarry (Official Video)', '2023-03-01', 2_000_000),
    extra('w0000000002', 'quarry - my debut album is out now', '2023-05-05', 40_000, { short: true, dur: 30 }),
    extra('w0000000003', 'Mara Vale - Quarry (Live)', '2023-05-05', 90_000, { desc: 'My debut album, ‘Quarry’, is out now' }),
    // A new lyric video for a six-year-old song, three weeks before the first single.
    extra('w0000000004', 'Mara Vale - Harbour (Lyric Video)', '2025-02-08', 80_000),
    extra('w0000000005', 'Mara Vale - Night Bus Live (uk/eu) !', '2026-07-01', 9_000),
  ];
  const A = analyse({ ...base, uploads });
  assert.deepEqual(A.eras.map(e => [e.name, e.kind, e.lead.label]), [['Quarry', 'album', 'Quarry'], ['Night Bus', 'album', 'Lantern']]);
  assert.equal(A.clips.find(c => c.id === 'w0000000005').fmt, 'bts');
});

test('a clip of a song that was already huge isn’t news', () => {
  const base = channel(), hit = { ...base.uploads[0], id: 'x0000000001', title: 'harbour from the tour', short: true, dur: 30, at: '2026-11-22T12:00:00Z', views: 900_000 };
  assert.notEqual(analyse({ ...base, uploads: [...base.uploads, hit] }).standout?.clip.id, hit.id);
});

test('the song people picked for themselves opens the deck', () => {
  const read = channel();
  read.uploads.find(u => u.title.includes('Velvet (Official Audio)')).views = 5_000_000;
  read.uploads = read.uploads.filter(u => !u.title.startsWith('Hounds'));
  const deck = buildDeck(read, answers(), buildLooks(read, {}), 'x');
  const idea = deck.slides.find(s => s.data?.key === 'unsung'); assert.ok(idea);
  assert.equal(idea.data.big, '5M'); assert.match(idea.say.head, /^Velvet\n/);
});

test('a record’s name is found in the ways labels really write it', () => {
  const named = desc => { const read = channel(); read.uploads.forEach(u => { if (u.desc && u.at >= '2025') u.desc = desc; }); return analyse(read).eras.at(-1).name; };
  assert.equal(named('“Harbour" is taken from Mara Vale\'s new album Dopamine Hall, out now.'), 'Dopamine Hall');
  assert.equal(named('"Harbour" from the new album, TANGO, out now on Some Records: https://x.co'), 'TANGO');
  assert.equal(named('hopefully !\nan album by me\nout now !'), 'hopefully');
  assert.equal(named('‘Night Train’ out now.\n\nhttps://x.co'), 'Night Train');
  // The title track says it under its own video too. The other songs are what make it the record.
  assert.equal(named('‘Glass’ out now.\n\nhttps://x.co'), 'Glass');
  const one = channel(); one.uploads.forEach(u => { if (u.at >= '2025') u.desc = u.title.includes('Lantern') ? '‘Lantern’ out now.' : ''; }); assert.equal(analyse(one).eras.at(-1).named, false);
});

test('we only ask what a release is called when the deck is about it, and say which one we mean', () => {
  const read = channel(); read.uploads.forEach(u => { u.desc = ''; });
  const q = buildBrief(read).questions.find(x => x.key === 'name'); assert.deepEqual(q.for, ['after']);
  assert.match(q.help, /^The one from 6 Jun(e)? 2025, with .+ and .+ on it\. The channel doesn’t say\./);
});

test('a film score isn’t their last album, and a venue isn’t their world', () => {
  const read = channel(), film = ['Alley', 'Bay', 'Cab', 'Dock'].map((s, i) => ({ ...read.uploads[5], id: `y000000000${i}`, title: `Mara Vale - ${s} (Official Audio)`, at: '2026-02-01T12:00:00Z', desc: `"${s}" from Night Shift (Original Motion Picture Soundtrack) out now` }));
  const gigs = [1, 2, 3].map(i => ({ ...read.uploads[5], id: `z000000000${i}`, title: `Crowd of the year // Queen Square Bristol 0${i}.08.26`, short: true, dur: 20, at: `2026-08-0${i}T12:00:00Z`, desc: '' }));
  const all = { ...read, uploads: [...read.uploads, ...film, ...gigs] }, A = analyse(all);
  assert.equal(A.eras.at(-1).name, 'Night Bus');
  assert.deepEqual(readWorld(all, A).things.filter(q => /queen|square/i.test(q.name)), []);
});

test('how many videos miss the new record is counted, not assumed', () => {
  const says = n => { const read = channel(); read.uploads.filter(u => !u.short).sort((a, b) => b.views - a.views).forEach((u, i) => { u.desc = i < n ? 'Follow me' : 'New album ‘Night Bus’ out now'; }); const deck = buildDeck(read, answers({ focus: 'old' }), buildLooks(read, {}), 'x'); return deck.numbers.find(a => /YouTube’s advice/.test(a.heading)).rows.filter(r => r[2].v === 'No').length; };
  assert.equal(says(2), 2);
  assert.equal(says(0), 0);
});

test('the analysis is figures, and leads with what the biggest videos are missing', () => {
  const read = channel(), deck = buildDeck(read, answers(), buildLooks(read, {}), 'x'), [first] = deck.numbers;
  assert.equal(first.heading, 'What’s behind the biggest videos');
  const harbour = first.rows.find(r => r[0].v === 'Harbour'); assert.equal(harbour[6].v, '1 · 12K'); assert.equal(harbour[3].v, 'Not found'); assert.equal(harbour[7].v, '4');
  for (const x of deck.numbers) { assert.ok(x.rows.every(r => r.length === x.cols.length), x.heading); assert.ok((x.note ?? '').length <= 130, x.note); }
  assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(deck.numbers)));
});

test('a check we can’t make is a dash, not a fault', () => {
  const read = channel(); read.uploads.filter(u => !u.short).forEach(u => { u.desc = 'x'.repeat(1200); });
  const { tuneRows } = require('../profile'), names = () => tuneRows(analyse(read)).cols.map(c => c.name);
  assert.ok(!names().includes('Links to a playlist'));
  read.uploads.filter(u => !u.short).forEach((u, i) => { if (i > 2) u.desc = 'Listen'; });
  assert.ok(names().includes('Links to a playlist')); assert.ok(tuneRows(analyse(read)).rows.some(r => r.ok.includes(null)));
});

test('the channel page is about the release they told us, and only says new when we know', () => {
  const make = (change, more) => { const read = channel(); Object.assign(read.channel, change.channel ?? {}); if (change.playlists) read.playlists = change.playlists; return buildDeck(read, answers(more), buildLooks(read, {}), 'x').slides.find(s => s.id === 'home'); };
  const next = { next: 'album', nextName: 'Low Tide', nextDate: '2027-03-05' }, a = make({ channel: { about: 'Low Tide is out 5 March\nMore' }, playlists: [{ title: 'Something else', count: 3 }] }, next);
  assert.equal(a.data.release, 'Low Tide'); assert.equal(a.data.line, 'Low Tide. The new album, out 5 March.');
  assert.equal(a.data.changes.find(c => /bio/.test(c.what)).state, 'done');
  assert.equal(make({ channel: { about: 'Hello' } }, next).data.changes.find(c => /bio/.test(c.what)).state, 'todo');
  // No playlist list means we can't say a shelf is new.
  assert.ok(make({}, next).data.shelves.every(s => s.tag !== 'New shelf'));
  // The banner can't be read from outside, so when there is one we ask them to check it.
  assert.equal(make({ channel: { banner: 'https://yt3.googleusercontent.com/x' } }, next).data.changes[0].state, 'check');
});

test('it walks the channel in order: the ideas, the proof, the plan, then three things to do', () => {
  const read = channel(); read.remarks.forEach(r => { r.at = '2026-11-20'; });
  const deck = buildDeck(read, answers(), buildLooks(read, {}), 'x'), ids = deck.slides.map(s => s.id), walk = ['cover', 'today', 'effort', 'idea1', 'works', 'fans', 'rollout', 'plan', 'moves'];
  // Where the views come from took this one's place, so it waits at the end.
  assert.ok(deck.more.some(m => m.slide.id === 'shorts'));
  for (const id of walk) assert.ok(ids.includes(id), `${id} is missing: ${ids}`);
  assert.deepEqual(ids.filter(id => walk.includes(id)), walk); assert.equal(ids[ids.length - 1], 'moves');
  const keys = deck.slides.map(s => s.next?.key ?? (s.scene === 'idea' ? s.data.does.title : null)).filter(Boolean); assert.equal(new Set(keys).size, keys.length);
  // The last page repeats the big ideas in the same words.
  const titles = deck.slides.filter(s => s.scene === 'idea').map(s => s.data.does.title); for (const t of titles) assert.ok(deck.slides.at(-1).data.moves.some(m => m.title === t), t);
});

test('Shorts are sorted by what their captions say', () => {
  const kind = (title, more = {}) => kindOfShort({ title, song: null, ...more }, 'Mara Vale');
  assert.equal(kind('our cover of @someone love me not'), 'cover');
  assert.equal(kind('BO PRO. Rock For People // Czech // 12.06.25'), 'live');
  assert.equal(kind('Tour dates on sale now. Link in bio'), 'news');
  assert.equal(kind('Ally Pally with the legendary @kano'), 'guest');
  assert.equal(kind('Lantern for the @bbcradio1 live lounge, out now'), 'live');
  assert.equal(kind('ever thought about getting to know yourself?'), 'off');
  assert.equal(kind('Lantern', { song: 'lantern' }), 'song');
  assert.equal(kind('lantern at bonnaroo', { song: 'lantern' }), 'live');
});

test('a line another artist already has can’t be used again', () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), line = 'Lantern got its video.\nRibbon did too.';
  assert.match(rewrite(deck, { last: { head: line } }, factSheet(deck, read, [{ artist: 'Somebody Else', lines: [line] }])).dropped[0].why, /already said about Somebody Else/);
  const own = rewrite(deck, { last: { head: line } }, factSheet(deck, read, [{ artist: 'Mara Vale', lines: [line] }]));
  assert.equal(own.dropped.length, 0); assert.ok(linesOf(own.deck).includes(line));
  // The plan and the page of three are facts and jobs. Nobody rewrites those.
  assert.equal(rewrite(deck, { moves: { head: 'Lantern.' }, plan: { head: 'Lantern.' } }, factSheet(deck, read)).deck.plain, undefined);
});

test('a long silence is given at its real length, not cut off where the picture ends', () => {
  const { pattern } = require('../direct');
  const c = channel(); c.uploads = c.uploads.filter(u => !u.short);
  const A = analyse(c), P = pattern(A, A.eras.at(-1));
  assert.equal(P.quiet.from + P.quiet.n, P.weeks);
  assert.ok(P.quiet.real > 70, String(P.quiet.real)); // 6 June 2025 to 20 December 2026
});

test('it never says there are no live versions when some songs have one', () => {
  const read = channel(), deck = whole(buildDeck(read, answers(), buildLooks(read, {}), 'x')), sheet = factSheet(deck, read);
  const holes = n => ({ ...deck, slides: deck.slides.map(s => s.scene === 'holes' ? { ...s, data: { ...s.data, rows: s.data.rows.map((r, i) => ({ ...r, slots: r.slots.map((c, k) => k === 2 ? (i < n ? { id: 'a', views: '1K' } : null) : c) })) } } : s) });
  const cover = n => rewrite(holes(n), { cover: { head: 'Big songs.\nNo live versions.' } }, sheet);
  assert.equal(cover(1).dropped[0].why, 'says none, when some do');
  assert.equal(cover(0).dropped.filter(d => /says none/.test(d.why)).length, 0);
});

test('a headline that only reads out the page is dropped', () => {
  const read = channel(), deck = buildDeck(read, answers(), buildLooks(read, {}), 'x'), sheet = factSheet(deck, read), row = deck.slides.find(s => s.id === 'works').data.rows[0];
  assert.equal(rewrite(deck, { works: { head: `Music videos get ${row.mid}.\nThat is typical.` } }, sheet).dropped[0].why, 'reads out the numbers');
});

test('the wait shows the channel in exact numbers, with YouTube’s advice in between', () => {
  const facts = buildBrief(channel()).facts, songs = facts.find(f => /^on /.test(f.line));
  assert.ok(facts.length >= 5, String(facts.length)); assert.ok(facts.some(f => f.kind === 'tip')); assert.notEqual(facts[0].kind, 'tip');
  assert.equal(songs.line, 'on Harbour'); assert.equal(songs.n, 9_012_000);
  assert.ok(facts.every(f => f.clip.id && (f.n != null || f.big)));
});

test('each job gets only its own pages, and every one ends on what to do', () => {
  const read = channel(); read.remarks.forEach(r => { r.at = '2026-11-20'; });
  const { PAGES } = require('../jobs'), ids = job => buildDeck(read, cleanAnswers({ job, next: job === 'plan' ? 'album' : 'none' }), buildLooks(read, {}), 'x').slides.map(s => s.id);
  for (const job of Object.keys(PAGES)) { const got = ids(job); assert.deepEqual(got, PAGES[job].filter(p => got.includes(p)), job); assert.equal(got[0], 'cover'); assert.equal(got.at(-1), 'moves'); assert.ok(got.length >= 4, `${job}: ${got}`); }
  assert.equal(buildBrief(read).questions[0].key, 'job');
});

test('once the record is out, the second deck checks the first one', () => {
  const read = channel(), looks = buildLooks(read, {}), first = buildDeck(read, answers({ next: 'album' }), looks, 'maravale-0123456789');
  assert.equal(first.phase, 'before'); assert.equal(first.mark.id, 'maravale-0123456789');
  const mark = { ...first.mark, at: '2025-01-01T00:00:00Z', views: 100, subs: 10, moves: [{ key: 'nolive', title: 'Put up two, live' }, { key: 'signs', title: 'Something we can’t check' }] };
  const later = buildDeck({ ...read, channel: { ...read.channel, views: 5000 } }, cleanAnswers({ job: 'after' }), looks, 'maravale-9876543210', {}, mark), ids = later.slides.map(s => s.id);
  assert.equal(later.phase, 'after'); assert.equal(later.before, 'maravale-0123456789');
  for (const id of ['score', 'versus', 'last', 'moved', 'plan', 'moves']) assert.ok(ids.includes(id) || id === 'versus', `${id} missing: ${ids}`);
  const said = later.slides.find(s => s.id === 'score').data.said; assert.equal(said.length, 1); assert.equal(said[0].verdict, 'missing');
  assert.equal(/before release day/i.test(text(later)), false);
});

test('YouTube’s own tools only come up when the channel gives a reason', () => {
  const { toolsFound } = require('../tools'), ans = answers({ next: 'album' });
  const get = read => { const A = analyse(read); return toolsFound(read, A, A.eras.at(-1), ans); };
  const plain = channel(), one = { ...plain.uploads[2] };
  const add = (n, more) => Array.from({ length: n }, (_, i) => ({ ...one, id: `x${more.premiere ? 'p' : 'n'}${i}0000000`, title: `Mara Vale - ${more.premiere ? 'Big' : 'Small'} ${['One', 'Two', 'Three'][i]} (Official Video)`, at: `2024-0${i + 1}-01T12:00:00Z`, ...more }));
  // Too few of either to compare: no figure is claimed.
  assert.equal(get(channel({ uploads: plain.uploads })).some(x => /×/.test(x.big)), false);
  // Three each and a real gap: it's shown, and it doesn't claim the Premiere caused it.
  const both = get(channel({ uploads: [...plain.uploads, ...add(3, { premiere: true, views: 900_000 }), ...add(3, { premiere: false, views: 100_000 })] })).find(x => x.tool === 'Premieres');
  assert.match(both.big, /×$/); assert.match(both.says, /not a guarantee/);
  // A trailer posted as a Short still counts as a trailer.
  const trailer = { ...one, id: 'tr000000000', title: 'Mara Vale Night Bus album trailer', short: true, dur: 30, at: '2025-05-20T12:00:00Z', views: 50_000 };
  assert.equal(get(channel({ uploads: [...plain.uploads, trailer] })).find(x => x.tool === 'A trailer').tag, 'Keep doing it');
  // An older saved read never looked for streams, so it can't say there weren't any.
  assert.equal(get(plain).some(x => x.tool === 'Going live'), false);
  const stream = { ...one, id: 'st000000000', title: 'Mara Vale live from Leeds, full show', dur: 3600, stream: true, premiere: false, desc: '', at: '2025-07-20T12:00:00Z', views: 40_000 };
  const rows = get(channel({ uploads: [...plain.uploads, stream] })); assert.equal(rows.find(x => x.tool === 'Going live').tag, 'Quick win'); assert.equal(rows.some(x => x.tool === 'Chapters'), false);
  // Lots of live events, one far ahead, none lately: it names the one that worked and says to bring it back.
  const many = [9_000, 10_000, 11_000, 500_000].map((views, i) => ({ ...stream, id: `sm${i}00000000`, views, at: `2021-0${i + 1}-10T12:00:00Z`, title: i === 3 ? 'Mara Vale - Live at Leeds (Full Concert)' : `Mara Vale Q&A ${i}` }));
  const went = get(channel({ uploads: [...plain.uploads, ...many] })).find(x => x.tool === 'Going live'); assert.equal(went.tag, 'Bring it back'); assert.match(went.says, /last in April 2021\. Live at Leeds has 500K views/);
});

test('the tool says where it would start, and why, before anything else', () => {
  const { questions } = buildBrief(channel()), jobs = questions[0].options;
  assert.ok(jobs[0].why, 'no reason on the first one'); assert.equal(jobs.filter(o => o.why).length, 1);
  // What's planned and what footage there is are the same question, so nobody gets both.
  assert.equal(questions.find(q => q.key === 'planned').release, true); assert.equal(questions.find(q => q.key === 'have').release, false);
  for (const o of jobs) { for (const next of ['none', 'album', 'single']) { const asked = questions.filter(q => (!q.for || q.for.includes(o.value)) && (!q.album || next === 'album') && (q.release === undefined || q.release === (next !== 'none'))); assert.ok(asked.length <= 5, `${asked.length} questions for ${o.value}`); if (!['after', 'moment'].includes(o.value)) assert.ok(asked.length >= 4, `only ${asked.length} for ${o.value}`); } }
  // The record's name is only asked for when the channel doesn't say it.
  assert.equal(questions.some(q => q.key === 'name'), false);
});

test('the plan is checked against the last campaign, format by format', () => {
  const read = channel(), deck = planned => buildDeck(read, cleanAnswers({ job: 'plan', next: 'album', planned }), buildLooks(read, {}), 'x');
  const d = deck(['omv', 'lyric']), s = d.slides.find(q => q.id === 'compare'), row = n => s.data.rows.find(r => r.name === n);
  const ids = d.slides.map(q => q.id); assert.ok(ids.indexOf('last') < ids.indexOf('compare') && ids.indexOf('compare') < ids.indexOf('plan'), String(ids));
  assert.equal(row('Official videos').last, 2); assert.equal(row('Official videos').planned, true); assert.equal(row('Shorts').tone, 'add');
  // The gap in the plan is the first thing to do.
  assert.match(d.slides.at(-1).data.rows?.[0]?.title ?? JSON.stringify(d.slides.at(-1).data), /Add /);
  assert.match(deck([]).slides.find(q => q.id === 'compare').say.head, /^Nothing planned yet/);
  assert.equal(buildDeck(read, cleanAnswers({ job: 'plan', next: 'album' }), buildLooks(read, {}), 'x').slides.some(q => q.id === 'compare'), false);
});

test('before a new record, the last two campaigns are set side by side', () => {
  const read = channel(), old = read.uploads.slice(0, 5).map((u, i) => ({ ...u, id: `ol${i}00000000`, title: ['Mara Vale - Quarry (Official Video)', 'Mara Vale - Slate (Official Video)', 'Mara Vale - Chalk (Official Audio)', 'Mara Vale - Flint (Official Audio)', 'Mara Vale - Marl (Official Audio)'][i], at: `2022-0${[2, 4, 6, 6, 6][i]}-03T12:00:00Z`, views: 50_000, desc: 'The new album ‘Bedrock’ out now' }));
  read.uploads.push(...old);
  const d = buildDeck(read, cleanAnswers({ job: 'plan', next: 'album', planned: ['omv'] }), buildLooks(read, {}), 'x'), v = d.slides.find(s => s.id === 'versus'), l = d.slides.find(s => s.id === 'lessons');
  assert.ok(v, d.slides.map(s => s.id).join()); assert.equal(v.data.cols.length, 2); assert.equal(v.data.cols[1].beat.length > 0, true);
  assert.ok(l.data.well.length && l.data.better.length); assert.match(l.say.head, /Next time: /);
});

test('plan it, follow it, read it: the live stop knows whether the campaign has started', () => {
  const { started, phaseOf } = require('../after'), read = channel(), A = analyse(read), era = A.eras.at(-1);
  // The plan was made after the last album, so that album isn't the new campaign.
  const mark = { id: 'x', at: '2025-12-01T00:00:00Z', views: 1, subs: 1, next: 'album', moves: [], era: era.id };
  assert.equal(started(A, mark), false);
  assert.equal(started(A, { ...mark, at: '2025-03-15T00:00:00Z' }), true);
  // Singles are up and the album isn't: that's live. Once there's a release date behind us, it's after.
  assert.equal(phaseOf({ ...era, drop: null, kind: 'singles' }, A.now, mark), 'during'); assert.equal(phaseOf(era, A.now, mark), 'after');
});

test('a clip about the song, or the song without its vocal, is not the official video', () => {
  const read = channel(), one = read.uploads[2];
  read.uploads.push({ ...one, id: 'bh000000000', title: 'Mara Vale - "Lantern" Behind the Song with Mara' }, { ...one, id: 'in000000000', title: 'Mara Vale - Lantern (Instrumental)' });
  const fmt = id => analyse(read).clips.find(c => c.id === id).fmt; assert.equal(fmt('bh000000000'), 'bts'); assert.equal(fmt('in000000000'), 'audio');
});

test('the colours are the artist’s own, and skin tones do not win', () => {
  const { paletteOf, dressPages, buildLooks: looks } = require('../look'), f = colours => ({ n: 0, colours, light: 90 });
  const pal = paletteOf({ '@avatar': f(['#38a8e8', '#f07ab0']), a: f(['#c89070', '#8a5a44']), b: f(['#b07858', '#36c040']) }, ['@avatar', 'a', 'b'], ['b']);
  assert.ok(pal.length >= 3, String(pal)); assert.ok(!pal.slice(0, 2).some(c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r > g && g > b; }), String(pal));
  // No page looks like the one before it when there's more than one colour to use.
  const pages = dressPages(['cover', 'idea', 'seq', 'roll', 'three'], pal).map(p => p.screen.bg); pages.slice(1).forEach((b, i) => assert.notEqual(b, pages[i]));
  const read = channel({ channel: { ...channel().channel, avatar: 'x' } }), three = looks(read, {}); assert.equal(new Set(three.map(l => l.cut)).size, 3); assert.equal(new Set(three.map(l => l.font)).size, 3);
});

test('every deck opens with the size of the channel and how often it posts', () => {
  const read = channel();
  for (const job of ['fix', 'good', 'audit', 'plan', 'all']) { const ids = buildDeck(read, cleanAnswers({ job, next: job === 'plan' ? 'album' : 'none' }), buildLooks(read, {}), 'x').slides.map(s => s.id); assert.equal(ids[1], 'today', job); assert.equal(ids[2], 'rhythm', job); }
  const s = buildDeck(read, answers(), buildLooks(read, {}), 'x').slides.find(q => q.id === 'rhythm'); assert.equal(s.data.months.length, 12); assert.equal(s.data.facts.length, 3);
});

test('one video taking off gets its own deck, and the tool says so first', () => {
  const read = channel(), now = Date.parse(read.at), at = d => new Date(now - d * 864e5).toISOString(), base = read.uploads.find(u => u.short) ?? { ...read.uploads[0], short: true, dur: 30 };
  read.uploads = [...read.uploads.filter(u => !u.short), ...Array.from({ length: 6 }, (_, i) => ({ ...base, id: `quietshort${i}`, title: `Rehearsal ${i}`, views: 2000, short: true, at: at(80 + i * 9) })), { ...base, id: 'flyingshort', title: 'Kitchen floor', views: 90_000, short: true, at: at(6) }];
  const q = buildBrief(read).questions; assert.equal(q[0].options[0].value, 'moment'); assert.match(q[0].options[0].why, /times the usual views/); assert.equal(q.find(x => x.key === 'clip').options[0].value, 'flyingshort');
  const deck = buildDeck(read, cleanAnswers({ job: 'moment', clip: 'flyingshort' }), buildLooks(read, {}), 'x'), ids = deck.slides.map(s => s.id);
  assert.deepEqual(ids.slice(0, 4), ['cover', 'today', 'moment', 'since']); assert.equal(ids.at(-1), 'moves'); assert.match(deck.title, /taking off/);
  assert.equal(deck.slides.at(-1).data.moves.length, 3); assert.equal(deck.slides.find(s => s.id === 'window').data.steps.length, 5);
  // A video we've never heard of doesn't break it.
  assert.ok(buildDeck(read, cleanAnswers({ job: 'moment', clip: 'nosuchvideo' }), buildLooks(read, {}), 'x').slides.length >= 5);
});

test('a deluxe is the same campaign, not a new one', () => {
  const read = channel(), base = read.uploads.find(u => !u.short), day = (d, names, desc) => names.map((n, i) => ({ ...base, id: `${d}${i}`.replace(/-/g, '').padEnd(11, 'x').slice(0, 11), title: `Mara Vale - ${n} (Lyric Video)`, desc, at: `${d}T10:00:00Z`, short: false, premiere: false }));
  read.uploads = [...day('2026-02-06', ['Alder', 'Birch', 'Cedar', 'Dogwood'], 'From the new album ‘Night Bus’, out now'), ...day('2026-04-10', ['Elm', 'Fir', 'Gorse'], 'From ‘Night Bus (Deluxe)’, out now')];
  const { analyse } = require('../analyse'), eras = analyse(read).eras; assert.equal(eras.filter(e => /night bus/i.test(e.name)).length, 1, eras.map(e => e.name).join()); assert.equal(eras.at(-1).name, 'Night Bus');
});

const { readyFor, askedFor } = require('../moment');
const say = (text, videoId, k) => ({ text, likes: k, at: '2026-11-20T00:00:00Z', videoId, byArtist: false });

test('a channel is checked for the basics before anything new is made', () => {
  const read = channel(), main = { ...read.uploads[2], cc: false, desc: 'Lyrics below' }, song = { key: 'lantern', name: 'Lantern', versions: [main], shorts: [] };
  read.playlists = [{ title: 'Live', count: 4 }];
  read.remarks = [...Array(20)].map((_, i) => say('lovely', main.id, i)).concat([...Array(10)].map((_, i) => say('غزالي', main.id, i)));
  const by = xs => Object.fromEntries(xs.map(c => [c.name, c.ok])), before = by(readyFor(read, song, main));
  assert.equal(before['A playlist'], false); assert.equal(before['A next video'], false); assert.equal(before['Subtitles'], false); assert.equal(before['Both spellings'], false);
  const after = by(readyFor({ ...read, playlists: [{ title: 'Lantern: every version', count: 3 }] }, song, { ...main, cc: true, title: 'Lantern غزالي', desc: 'Next: https://youtu.be/abc' }));
  assert.ok(after['A playlist'] && after['A next video'] && after['Subtitles'] && after['Both spellings']);
});

test('what we could not see is left out, not marked as missing', () => {
  const read = channel(), main = { ...read.uploads[2], cc: undefined, desc: 'x'.repeat(1200) }, song = { key: 'lantern', name: 'Lantern', versions: [main], shorts: [] };
  read.playlists = null; read.remarks = [];
  assert.deepEqual(readyFor(read, song, main).map(c => c.name), ['A welcome']);
  assert.equal(readyFor({ ...read, playlists: Array(50).fill({ title: 'Other', count: 1 }) }, song, main).some(c => c.name === 'A playlist'), false);
});

test('a request only counts when a few people make the same one', () => {
  const read = channel(), id = read.uploads[2].id, ids = new Set([id]);
  read.remarks = [say('please release the demo', id, 1), say('we need the demo version', id, 2), say('the demo is out', id, 3)];
  assert.equal(askedFor(read, ids), null);
  read.remarks.push(say('where is the demo', id, 4));
  assert.equal(askedFor(read, ids).name, 'the demo'); assert.equal(askedFor(read, ids).n, 3);
});

const { properName } = require('../analyse');
const { momentPicks, hotOne } = require('../moment');
test('a name in two alphabets is matched on the one the titles use', () => {
  const ups = ['Lina - One', 'Lina & Sam - Two (Official Video)', 'Lina - Three'].map(title => ({ title }));
  assert.equal(properName('Lina لينا', ups), 'Lina'); assert.equal(properName('Lina لينا', [{ title: 'لينا - One' }]), 'Lina لينا'); assert.equal(properName('فيروز', ups), 'فيروز');
});

test('a song having a moment is offered once, by its biggest upload', () => {
  const read = channel(), at = new Date(Date.parse(read.at) - 10 * 864e5).toISOString(), add = (id, title, views, short = false) => read.uploads.push({ ...read.uploads[2], id, title, at, views, short, dur: short ? 30 : 210 });
  add('emberomv000', 'Mara Vale - Ember (Official Video)', 30_000_000); add('emberlyric0', 'Mara Vale - Ember (Official Lyric Video)', 8_000_000); add('embershort0', 'Ember, live at Glastonbury', 900_000, true); add('nextsong000', 'Mara Vale - Drift (Official Lyric Video)', 200_000);
  const A = analyse(read), picks = momentPicks(read, A);
  assert.equal(picks.filter(p => /Ember/.test(p.clip.title)).length, 1); assert.equal(hotOne(picks).clip.id, 'emberomv000');
  const steps = buildDeck(read, cleanAnswers({ job: 'moment', clip: 'emberomv000' }), buildLooks(read, {}), 'x').slides.find(s => s.id === 'window').data.steps;
  assert.match(steps[3].how, /Drift/); assert.equal(steps[4].name, 'Put money behind it');
});

const { inEnglish, readable } = require('../tongue');
test('a fan quote in another language is put into English, screened, or left out', async () => {
  const q = text => ({ text, likes: '9', label: 'Ember', year: '2026', clip: 'x' }), deck = { slides: [{ id: 'fans', scene: 'fans', say: { head: 'x' }, data: { quotes: [q('I love this song'), q('اغنية جميلة'), q('تابعوا قناتي')] } }] };
  const ask = async () => '{"q":[{"i":0,"lang":"Arabic","en":"A beautiful song","ok":true},{"i":1,"lang":"Arabic","en":"Follow my channel","ok":true}]}';
  const out = (await inEnglish(deck, ask)).slides[0].data.quotes;
  assert.deepEqual(out.map(x => x.text), ['I love this song', 'A beautiful song']); assert.equal(out[1].from, 'Arabic'); assert.equal(out[1].was, 'اغنية جميلة');
  assert.equal((await inEnglish(deck, null)).slides.length, 0);
  assert.equal(readable(['nice', 'great', 'اغنية جميلة']), false); assert.equal(readable(['nice', 'great', 'wow', 'yes']), true);
});

const { cleanCamp, windowOf, gain, focusOf, buildLive } = require('../live');
const DAYMS = 864e5, on = (now, n) => new Date(now + n * DAYMS).toISOString().slice(0, 10);

test('campaign dates are checked before they are saved', () => {
  const now = Date.parse('2026-12-26T09:00:00Z'), c = cleanCamp({ name: ' <b>Night</b> Bus ', dates: [{ kind: 'album', date: '2027-01-22' }, { kind: 'first', date: '2026-12-01', name: 'One' }, { kind: 'album', date: '2027-02-22' }, { kind: 'single', date: '2027-02-31' }, { kind: 'evil', date: '2027-01-01' }, { kind: 'other', date: '1999-01-01' }] }, now);
  assert.equal(c.name, 'b Night /b Bus'); assert.deepEqual(c.dates.map(d => d.date), ['2026-12-01', '2027-01-22']);
  assert.deepEqual(cleanCamp(null, now).dates, []);
});

test('the campaign starts two weeks before the first single', () => {
  const now = Date.parse('2026-12-26T09:00:00Z'), w = (first, album) => windowOf({ on: '', dates: [{ kind: 'first', date: first }, ...(album ? [{ kind: 'album', date: album }] : [])] }, now);
  assert.equal(windowOf({ on: '', dates: [] }, now).mode, 'week');
  assert.equal(w('2026-12-01').start, '2026-11-17'); assert.equal(w('2026-12-01', '2027-01-22').stage, 'running'); assert.equal(w('2027-01-02').stage, 'warm');
  // Three weeks out there's nothing to count yet.
  assert.deepEqual([w('2027-01-20').stage, w('2027-01-20').mode], ['soon', 'week']);
  assert.equal(w('2026-11-01', '2026-12-20').stage, 'out'); assert.equal(w('2026-10-01', '2026-12-01').stage, 'done');
});

test('a gain needs two readings, and says how far apart they really are', () => {
  const at = d => `2026-12-${d}T09:00:00Z`, now = { at: at('26'), views: 1500, subs: 10 };
  assert.equal(gain([], now, 7, 'views'), null); assert.equal(gain([{ at: at('26'), views: 1400, subs: 9 }], now, 7, 'views'), null);
  assert.deepEqual(gain([{ at: at('10'), views: 100, subs: 1 }, { at: at('19'), views: 1000, subs: 10 }], now, 7, 'views'), { n: 500, days: 7 });
  assert.deepEqual(gain([{ at: at('23'), views: 1400, subs: 10 }], now, 7, 'views'), { n: 100, days: 3 }); assert.equal(gain([{ at: at('19'), views: 1000, subs: 10 }], now, 7, 'subs'), null);
});

test('the live page counts what went up in the window and leads with the official video', () => {
  const read = channel(), now = Date.parse(read.at), base = read.uploads[2], add = (id, title, days, views, short) => read.uploads.push({ ...base, id, title, at: new Date(now - days * DAYMS).toISOString(), views, short: !!short, dur: short ? 30 : 210 });
  read.uploads = read.uploads.filter(u => Date.parse(u.at) < now - 90 * DAYMS);
  add('newomv00000', 'Mara Vale - Ember (Official Video)', 20, 500_000); add('newlyric000', 'Mara Vale - Ember (Official Lyric Video)', 10, 90_000); add('newshort000', 'Ember is out now', 19, 800_000, true); add('oldshort000', 'Studio day', 60, 10_000, true);
  const camp = { on: 'x', name: 'Night Bus', dates: [{ kind: 'first', date: on(now, -20) }, { kind: 'album', date: on(now, 30) }] }, l = buildLive(read, camp, null, []);
  assert.equal(l.focus.id, 'newomv00000'); assert.equal(l.focus.what, 'Official video'); assert.equal(l.views, 1_390_000); assert.deepEqual([l.total, l.shorts, l.long], [3, 1, 2]);
  assert.equal(l.assets.length, 2); assert.equal(l.next[0].kind, 'album'); assert.equal(l.channel.gained, null);
  assert.equal(l.dates[0].name, 'Ember'); assert.equal(l.week, null);
  const from = l.window.from, moved = buildLive(read, camp, null, [{ at: new Date(now - 7 * DAYMS).toISOString(), views: 1, subs: 1, camp: { from, views: 1_000_000 } }, { at: new Date(now - 5 * DAYMS).toISOString(), views: 1, subs: 1, camp: { from: from - 1, views: 5 } }]);
  assert.deepEqual(moved.week, { n: 390_000, days: 7 });
  const quiet = buildLive(read, { on: 'x', dates: [] }, null, []); assert.equal(quiet.stale, true); assert.equal(quiet.views, 0); assert.ok(quiet.focus);
});

test('what a campaign teaches the next one never says whose it was', () => {
  const { caseOf } = require('../learn');
  const read = channel(), ans = cleanAnswers({ job: 'after', next: 'none', out: true }), deck = buildDeck(read, ans, buildLooks(read, {}), 'x'), A = analyse(read);
  assert.equal(deck.phase, 'after'); const got = caseOf(read.channel.id, A, A.eras.find(e => e.id === deck.learnt.era), deck.learnt.stages, deck.learnt.said, false), flat = JSON.stringify(got);
  assert.equal(got.case.parts.length, 5); for (const no of ['Mara', 'Night Bus', 'Harbour', read.channel.id, deck.handle, '2025-06']) assert.ok(!no || !flat.includes(no), no);
  assert.equal(buildDeck(read, cleanAnswers({ job: 'fix' }), buildLooks(read, {}), 'x').learnt, undefined);
});

test('a channel in the market is figures with no name on them, and it can be set beside others its size', () => {
  const { beside, factOf, idOf } = require('../market');
  const read = channel(); read.channel.subs = 50_000; const A = analyse(read), f = factOf(read, A); assert.ok(f); assert.equal(f.band, 1); assert.ok(f.wait > 42); assert.ok(f.words <= f.of);
  for (const v of Object.values(f)) assert.ok(typeof v !== 'string' || /^\d{4}-\d{2}$/.test(v)); assert.ok(!idOf(read.channel.id).includes(read.channel.id));
  const all = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`m-${i}`, { ...f, shorts: 60 + i }])); assert.equal(beside(read, A, { ...all, 'm-0': { ...f, band: 3 } }), null, 'nineteen is not enough');
  const t = beside(read, A, all); assert.match(t.note, /20 channels with 10K to 100K/); assert.equal(t.rows[1][2], '70'); assert.equal(t.rows[1][1].tone, 'no');
  read.channel.subs = null; assert.equal(factOf(read, A), null);
});

test('an audit keeps its numbers on the cover, whatever the headline writer sends', () => {
  const { rewrite, factSheet } = require('../writer'), read = channel();
  const made = job => { const deck = buildDeck(read, cleanAnswers({ job }), buildLooks(read, {}), 'x'); return [deck, rewrite(deck, { cover: { head: 'Get set.\nHere it comes.' } }, factSheet(deck, read)).deck]; };
  const [audit, after] = made('audit'); assert.match(audit.slides[0].say.head, /^\d+ uploads checked\.\n.+ gaps? to fill\.$/);
  assert.equal(after.slides[0].say.head, audit.slides[0].say.head); assert.ok(!factSheet(audit, read).slides.some(s => s.id === 'cover'));
  assert.equal(made('all')[1].slides[0].say.head, 'Get set.\nHere it comes.', 'other covers can still be written');
});

test('each channel is collected with its own figures, dated from when it was read', () => {
  const { channelOf, HOLD } = require('../market'), read = channel(); read.channel.subs = 50_000; const c = channelOf(read, analyse(read));
  assert.equal(c.name, read.channel.name); assert.equal(c.read, read.at); assert.equal(HOLD, 30); assert.ok(c.of >= 3 && c.words <= c.of); assert.deepEqual(Object.keys(c).sort(), ['full', 'live', 'name', 'of', 'read', 'short', 'shorts', 'subs', 'wait', 'words']);
});

test('one deck, one opinion: no two pages disagree, whatever they came for', () => {
  const { clashes } = require('../agree'), low = channel(); // Live does worst here and lyric videos do best, so live is never what it leads with.
  const base = low.uploads[2]; low.uploads.push(...['Glass', 'Orchard', 'Velvet', 'Sundial'].map((s, i) => ({ ...base, id: `lowlive000${i}`, title: `Mara Vale - ${s} (Live)`, at: `2024-0${i + 1}-10T12:00:00Z`, views: 2000 })), ...['Glass', 'Orchard', 'Velvet', 'Sundial'].map((s, i) => ({ ...base, id: `lyricup000${i}`, title: `Mara Vale - ${s} (Lyric Video)`, at: `2024-0${i + 5}-10T12:00:00Z`, views: 300_000 })));
  for (const read of [channel(), low]) for (const job of ['fix', 'good', 'fans', 'audit', 'plan', 'all']) for (const next of ['none', 'album', 'single', 'tour']) for (const have of [['live'], [], ['bts']]) for (const asset of [undefined, 'song', 'live', 'people', 'look', 'fans']) {
    const deck = buildDeck(read, answers({ job, next, have, asset, ...(next === 'none' ? {} : { nextName: 'Slow Train', nextDate: '2027-04-16', planned: ['omv'] }) }), buildLooks(read, {}), 'x');
    assert.deepEqual(clashes(deck), [], `${job} ${next} ${have} ${asset}`);
  }
  const fix = buildDeck(low, answers({ job: 'fix' }), buildLooks(low, {}), 'x'); assert.doesNotMatch(JSON.stringify(fix.slides.at(-1).data.moves), /, live"/);
  // And the checker does notice.
  const bent = JSON.parse(JSON.stringify(fix)); bent.slides.find(s => s.id === 'plan').data.cards.forEach(c => { c.what = c.what.replace('Lyric video', 'Remix'); }); assert.ok(clashes(bent).length);
});

test('an album named after one of its songs is found from the countdown, and a single on its own is not', () => {
  const c = channel(); c.uploads.forEach(u => { u.desc = ''; }); const base = c.uploads.find(u => u.short);
  assert.equal(analyse(c).eras.at(-1).named, false);
  c.uploads.push({ ...base, id: 'countdown01', title: 'One week until Night Bus', at: '2025-05-30T12:00:00Z' }); assert.equal(analyse(c).eras.at(-1).named, false, 'one mention could be the song');
  c.uploads.push({ ...base, id: 'countdown02', title: 'Night Bus, this Friday.', at: '2025-06-04T12:00:00Z' }); assert.equal(analyse(c).eras.at(-1).name, 'Night Bus');
  for (const title of ['Mara Vale, Endel - Wind Down', 'Mara Vale, Endel – Wind Down (Full Album)', 'Mara Vale & Endel | Wind Down']) assert.match(bareSong(title, 'Mara Vale'), /^\w/, title);
});

test('a deck is short enough to finish, and what it leaves out is one tap away', () => {
  const read = channel(); read.remarks.forEach(r => { r.at = '2026-11-20'; }); const { CAP, FULL } = require('../jobs'), { mine } = require('../lens');
  for (const job of ['fix', 'good', 'fans', 'audit', 'plan', 'all']) for (const next of ['none', 'album', 'tour']) { if (job === 'plan' && next === 'none') continue;
    const deck = buildDeck(read, answers({ job, next, asset: 'live', planned: ['omv'] }), buildLooks(read, {}), 'x'), ids = deck.slides.map(s => s.id), more = (deck.more ?? []).map(m => m.slide.id), cap = (job === 'all' ? FULL : CAP) + Number(next !== 'none');
    assert.ok(ids.length <= cap, `${job} ${next}: ${ids}`); assert.equal(ids[0], 'cover'); assert.equal(ids.at(-1), 'moves'); assert.ok(!ids.includes('check')); assert.equal(new Set([...ids, ...more]).size, ids.length + more.length);
    assert.ok(ids.includes('asset')); if (next === 'album') { assert.ok(ids.includes('plan') && ids.includes('compare'), `${job}: ${ids}`); assert.ok(more.includes('check')); }
    for (const m of deck.more ?? []) { assert.ok(m.name.length > 5 && m.name.length < 40, m.name); assert.ok(mine(`more:${m.slide.scene}`)); for (const id of JSON.stringify(m.slide).match(/"v\d{10}"/g) ?? []) assert.ok(deck.clips[id.slice(1, -1)], 'its pictures come with it'); }
  }
});

test('the full deep dive answers the fans and audit questions behind their cards, without a second deck', async () => {
  const read = rapper(), deck = buildDeck(read, cleanAnswers({ job: 'all', next: 'none' }), buildLooks(read, {}), 'x'), got = deck.more.map(m => `${m.in}:${m.slide.id}`), ids = deck.slides.map(s => s.id);
  assert.ok(got.includes('audit:audit') && got.includes('fans:faves'), got.join()); assert.ok(!got.includes('audit:songs'), 'the grid already has those songs'); assert.ok(!ids.includes('audit') && !ids.includes('faves'));
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  const { beyond, beyondHtml, nextHtml } = await import(require('node:path').join(process.cwd(), 'public/deep-dive/rack.js'));
  // Every page that's left out is behind exactly one card.
  const all = beyond(deck.more).flatMap(g => g.pages.map(m => m.slide.id)); assert.deepEqual([...all].sort(), deck.more.map(m => m.slide.id).sort());
  assert.match(beyondHtml(deck.more, new Set()), /What do fans love\?/); assert.doesNotMatch(beyondHtml(deck.more, new Set()), /Something off/);
  // What's next is only what's next: never a question this deck has just answered.
  assert.match(nextHtml('A', 'all', 'none'), /New album\?/); assert.doesNotMatch(nextHtml('A', 'all', 'none'), /What’s missing|full deep dive/); assert.equal(nextHtml('A', 'all', 'album'), ''); assert.match(nextHtml('A', 'fans', 'album'), /full deep dive/);
  // With no live songs grid of its own, the headline check reads the big one.
  const some = rapper([['Kilo V - Wire (Lyric Video)', '2026-01-16', 3e5]]), d = buildDeck(some, cleanAnswers({ job: 'all', next: 'none' }), buildLooks(some, {}), 'x');
  if (!d.more.some(m => m.slide.scene === 'holes') && !d.slides.some(m => m.scene === 'holes')) assert.match(rewrite(d, { cover: { head: 'Big songs.\nNo lyric videos.' } }, factSheet(d, some)).dropped[0].why, /says none/);
});

test('a DJ is read as a DJ: sets count as shows, songs get cut out of them, and nobody asks for a lyric video', () => {
  const { clashes } = require('../agree');
  const read = channel(), base = read.uploads.find(u => !u.short), now = Date.parse(read.at), at = d => new Date(now - d * 864e5).toISOString();
  read.channel = { ...read.channel, genres: ['Electronic music', 'House music'] };
  const mk = (id, title, views, dur, d, short = false) => ({ ...base, id, title, views, dur, at: at(d), short, desc: '', premiere: false }), who = read.channel.name;
  read.uploads = [
    ...['Copper', 'Night Shift', 'Low Tide', 'Paper Sun', 'Harbour'].map((s, i) => mk(`song${i}aaaaaa`, `${who} - ${s} (Official Video)`, 900000 - i * 100000, 240, 60 + i * 40)),
    mk('setaaaaaaa1', `${who} @ Warehouse Leeds | Full Set | May 2026`, 700000, 4200, 90), mk('setaaaaaaa2', `${who} @ Field Day, Main Stage`, 500000, 3600, 120), { ...mk('vlogaaaaaa1', "DJ'ing A BOAT PARTY", 300000, 1300, 70), stream: true }, mk('vlogaaaaaa2', "DJ'ing A FARM", 200000, 1300, 100), mk('vlogaaaaaa3', "DJ'ing LEEDS", 150000, 1300, 130),
    ...Array.from({ length: 60 }, (_, i) => mk(`short${String(i).padStart(6, '0')}`, `${['Copper', 'Night Shift', 'Low Tide', 'Paper Sun', 'Harbour', 'the crowd tonight'][i % 6]} ${i}`, 2000, 25, 5 + i * 5, true)),
  ];
  const A = analyse(read); assert.equal(A.dj, true); assert.equal(A.clips.find(c => c.id === 'setaaaaaaa1').label, 'Warehouse Leeds'); assert.equal(A.clips.find(c => c.id === 'vlogaaaaaa1').fmt, 'bts');
  const deck = buildDeck(read, cleanAnswers({ job: 'audit', next: 'none' }), buildLooks(read, {}), 'x'), E = deck.slides.find(s => s.id === 'effort'), said = JSON.stringify([deck.slides, deck.more]);
  assert.match(E.say.head, /^\d+% of uploads are Shorts\.\nThey bring \d+% of the views\.$/); assert.match(E.say.punch, /aren’t songs\. They’re sets and vlogs/);
  assert.equal(E.data.rows.find(r => r.key === 'live').name, 'Sets'); assert.match(JSON.stringify(deck.slides.at(-1).data), /out of the sets/);
  assert.ok(!/live version|lyric video/i.test(said.replace(/Keep a song going with other versions[^"]*/g, '')), said.match(/.{40}(live version|lyric video).{20}/i)?.[0]);
  assert.ok(!deck.slides.some(s => s.id === 'songs' || s.id === 'works')); assert.deepEqual(clashes(deck), []);
  // The “Do this” on a big idea says it the same way as the page that lists the moves.
  assert.equal(require('../effort').forDj([{ id: 'idea1', data: { does: { act: 'A live version, done properly.' } } }])[0].data.does.act, 'A clip from a set, done properly.');
});

const { planOn, spot, howOf, mini, tookOn } = require('../ideas');
const clip = (now, id, days, more = {}) => ({ id, title: id, label: id, at: new Date(now - days * DAYMS).toISOString(), views: 1000, short: false, hd: true, fmt: 'live', song: null, ...more });

test('every piece of advice can be taken on, once, whichever page it is on', () => {
  for (const job of ['all', 'fix', 'good', 'fans', 'audit', 'plan']) {
    const read = channel(), deck = buildDeck(read, answers({ job }), buildLooks(read, {}), 'x'), keys = deck.advice.map(a => a.key), pages = [...deck.slides, ...(deck.more ?? []).map(m => m.slide)];
    assert.equal(new Set(keys).size, keys.length, job); assert.ok(keys.every(k => /^[a-z]{2,16}$/.test(k)), job);
    for (const s of pages) { const q = s.scene === 'idea' ? { key: s.data.does.key, title: s.data.does.title, do: s.data.does.act } : s.next; if (!q) continue; const a = deck.advice.find(x => x.key === q.key); assert.ok(a, `${job} ${q.key}`); assert.deepEqual([a.title, a.do], [q.title, q.do], job); }
    for (const m of deck.slides.find(s => s.id === 'moves').data.moves) assert.equal(deck.advice.find(a => a.key === m.key)?.title, m.title, `${job} ${m.key}`);
  }
});

test('an idea is spotted when it goes up, and only if it went up after the deep dive', () => {
  const now = Date.parse('2027-02-20T12:00:00Z'), since = new Date(now - 30 * DAYMS).toISOString(), second = { key: 'unsung', title: 'Give Ember a second run', do: 'x', since, makes: [{ song: 'ember', name: 'Ember', fmt: 'live' }] };
  assert.equal(spot(second, [clip(now, 'old', 40, { song: 'ember' })], now).verdict, 'missing');
  const s = spot(second, [clip(now, 'new', 9, { song: 'ember', label: 'Ember' }), clip(now, 'else', 3)], now); assert.equal(s.verdict, 'done'); assert.equal(s.hit.id, 'new'); assert.equal(s.proof, 'Ember went up on 11 February.');
  // A different kind of video still gives the song its second run. A Short doesn't.
  assert.equal(spot(second, [clip(now, 'new', 9, { song: 'ember', fmt: 'lyric' })], now).verdict, 'done'); assert.equal(spot(second, [clip(now, 'new', 9, { song: 'ember', fmt: 'short', short: true })], now).verdict, 'missing');
  assert.equal(spot({ ...second, makes: [...second.makes, { song: 'glass', name: 'Glass', fmt: 'live' }] }, [clip(now, 'new', 9, { song: 'ember', label: 'Ember' })], now).proof, 'Ember went up on 11 February. One song to go.');
  // A habit is on track, never finished, even when it names songs.
  const pace = spot({ ...second, key: 'quiet' }, [clip(now, 'new', 9, { song: 'ember' })], now); assert.deepEqual([pace.verdict, pace.habit, pace.hit.id], ['done', true, 'new']); assert.match(pace.proof, /longest wait/);
  // The front page can't be seen from here, so they tell us.
  const front = { key: 'front', title: 'Front page', do: 'x', since }; assert.deepEqual([spot(front, [], now).verdict, spot(front, [], now).tap], [null, true]); assert.equal(spot({ ...front, done: since }, [], now).verdict, 'done');
});

test('a new video gets a week before it is compared, and the line never says why it did well', () => {
  const now = Date.parse('2027-02-20T12:00:00Z'), usual = { live: 25_000 }, at = (d, views) => howOf(clip(now, 'a', d, { views }), now, usual);
  assert.deepEqual(at(3, 90_000), { how: '90K views in 3 days. Too early to compare.' });
  assert.deepEqual(at(9, 40_000), { how: '40K views in 9 days. A typical live video here has 25K.', up: true });
  assert.deepEqual(at(9, 4_000), { how: '4K views in 9 days. A typical live video here has 25K, and has had longer.' });
  assert.deepEqual(howOf(clip(now, 'a', 9, { views: 500 }), now, {}), { how: '500 views in 9 days.' });
});

test('their plan comes first on the live page, then the rest of what matters most', () => {
  const read = channel(), deck = buildDeck(read, answers({ job: 'all' }), buildLooks(read, {}), 'x'), now = Date.parse(read.at) + 10 * DAYMS, [m] = deck.slides.find(s => s.id === 'moves').data.moves.slice(-1), idea = { ...deck.advice.find(a => a.key === m.key), at: read.at, since: read.at };
  const none = planOn([], now, deck, []), one = planOn([], now, deck, [idea]); assert.equal(none.length, 3); assert.ok(none.every(x => !x.mine)); assert.equal(one.length, 3); assert.equal(one[0].key, m.key); assert.deepEqual(one.map(x => x.mine), [true, false, false]);
  // Nobody's told "not yet" the day after, and a habit takes a week to show.
  assert.ok(planOn([], Date.parse(read.at) + DAYMS, deck, deck.advice.map(a => ({ ...a, at: read.at, since: read.at }))).every(x => x.verdict === null));
  // Older decks have no list of advice, and still show their three.
  const old = { ...deck, advice: undefined, usual: undefined }; assert.equal(planOn([], now, old, []).length, 3);
  const score = { data: { said: [] } }; tookOn(score, analyse(read), deck, [idea]); assert.equal(score.data.said[0].title, idea.title); assert.equal(score.data.took, true);
});
