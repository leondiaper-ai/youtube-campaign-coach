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
const text = deck => JSON.stringify(deck.slides);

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

test('advice names real videos, stops at three, and never mentions rights or promises growth', () => {
  const deck = buildDeck(channel(), answers(), buildLooks(channel(), {}), 'x'), moves = deck.slides.find(s => s.id === 'moves').data.moves;
  assert.ok(moves.length >= 1 && moves.length <= 3);
  assert.ok(moves.every(m => m.clips.length && m.link.startsWith('https://artists.youtube/resources/')));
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
  const steps = deck.slides.find(s => s.id === 'plan').data.steps;
  assert.ok(steps.some(s => s.when === '5 Mar' && /Signal/.test(s.title)));
});

test('dates without a year mean the next one', () => {
  assert.equal(new Date(readDate('out January 22', Date.parse('2026-11-01'))).toISOString().slice(0, 10), '2027-01-22');
  assert.ok(alike('allthingskingsmen', 'allthekingsmen') > 0.7);
});

test('every look can be read, whatever colours the videos have', () => {
  for (const colours of [['#101010', '#0b0b0c'], ['#fefefe', '#f4f4f0'], ['#ff0033', '#00ff66'], ['#7a7a7a', '#808080']]) {
    const c = channel(), frames = Object.fromEntries(c.uploads.map(u => [u.id, { n: 0, colours, light: 90 }]));
    for (const l of buildLooks(c, frames)) {
      assert.ok(contrast(l.ink, l.bg) >= 7, `${l.id} text on ${colours}`);
      assert.ok(contrast(l.accent, l.bg) >= 4.4, `${l.id} accent on ${colours}`);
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
