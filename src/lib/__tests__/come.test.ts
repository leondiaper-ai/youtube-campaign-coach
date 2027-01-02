import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { turn } from '../comeKeys';
import { asksIn, board, placesIn, saysSo, type Note } from '../come';
import { PLACES } from '../comePlaces';
import { opens } from '../comeKeys';

const note = (t: string, who = 0, l = 0): Note => ({ t, l, at: '2026-01-01', v: 'x', id: t + who, who });

test('hears where a fan is in the words they use', () => {
  for (const [t, p] of [['Салам из Казахстана', 'Kazakhstan'], ['VENGAN A PANAMÁ PLISSSSSS', 'Panama'], ['Venham pro Brasil!!!', 'Brazil'], ['greetings from tbilisi', 'Georgia'], ['انا عايش في مصر', 'Egypt'], ['진짜 내한 다시 안해주나 제발', 'South Korea'], ['so good 🇳🇵', 'Nepal']]) assert.deepEqual(placesIn(t), [p], t);
});
test('reads a row of flags from the front, two letters at a time', () => {
  assert.deepEqual(placesIn('love you 🇹🇭🇹🇭🇹🇭'), ['Thailand']); // not Haiti, which is the same letters one step along
  assert.deepEqual(placesIn('🇮🇳🇮🇳🇮🇳 so good'), ['India']);
});
test('ignores a place that is there for another reason', () => {
  for (const t of ['REAL EGYPTIAN SILK', 'Michael Jordan', 'love from georgia', 'who is here from 🇳🇵🇧🇷🇲🇽🇮🇳', 'the war in Iraq', 'საქართველოს ბანკი']) assert.deepEqual(placesIn(t), [], t);
});
test('knows an ask from a hello', () => {
  assert.equal(asksIn('please come to Nepal'), true);
  assert.equal(asksIn('Приезжайте в Казахстан'), true);
  assert.equal(asksIn('love from Nepal'), false);
});
test('one keen fan counts once, and only a real request is quoted', () => {
  const [r] = board([note('please come to Nepal', 1, 5), note('come to Nepal we love you', 1, 1), note('love from Nepal', 2, 900)]);
  assert.equal(r.p, 'Nepal'); assert.equal(r.n, 2); assert.equal(r.asks, 1); assert.equal(r.l, 906); assert.equal(r.q, 'please come to Nepal');
  assert.equal(board([note('Please come to Eurovision, I want to see Iceland win, love from Iceland')])[0].q, '');
});
test('counts a crude comment but never quotes it, or one with a phone number', () => {
  for (const t of ['he should come to Ghana for the nyash', 'Come to Barbados please this is my number 0123456789']) { const [r] = board([note(t, 1, 50)]); assert.equal(r.n, 1, t); assert.equal(r.q, '', t); }
});
test('what Gemini leaves out is not counted, and its places have to be ours', () => {
  const a = note('Nepal is waiting', 1), b = note('come to Atlantis', 2), c = note('love from Nepal', 3);
  const rows = board([a, b, c], new Map([[a.id, { place: 'Nepal', ask: true, town: '', en: '', show: 2 }], [b.id, { place: 'Atlantis', ask: true, town: '', en: '', show: 3 }]]));
  assert.equal(rows.length, 1); assert.equal(rows[0].n, 1); assert.equal(rows[0].q, 'Nepal is waiting');
});
test('only believes Gemini about a place the fan actually named', () => {
  assert.equal(saysSo('COME TO NEW MEXICOOO', 'Alaska'), false);
  assert.equal(saysSo('Laufey ven a PERU', 'Peru'), true);
  assert.equal(saysSo('so good 🇳🇵', 'Nepal'), true);
  assert.equal(saysSo('Мечтаю попасть на концерт в Алматы', 'Kazakhstan'), true);
  const n = note('Come Azerbaijan pls', 1);
  assert.equal(board([n], new Map([[n.id, { place: 'Azerbaijan', ask: true, town: '', en: 'Come Azerbaijan, pls!', show: 1 }]]))[0].en, '');
});
test('every place is on the map, once, and the key page needs its link', () => {
  assert.equal(new Set(PLACES.map(p => p.p)).size, PLACES.length);
  for (const p of PLACES) assert.ok(Math.abs(p.la) < 75 && Math.abs(p.lo) <= 180 && p.search.length, p.p);
  assert.equal(opens('x'.repeat(43)), false); assert.equal(opens(undefined), false);
});

test('the page on its own address holds no keys, and its door only opens five things', () => {
  const page = readFileSync('channel-surf/never-played-here/index.html', 'utf8'), door = readFileSync('channel-surf/api/never.js', 'utf8');
  assert.ok(/^<!doctype html>/i.test(page), 'nothing sits above the top of the page');
  assert.ok(!/AIza[\w-]{20}|AQ\.[\w-]{20}/.test(page + door));
  assert.ok(door.includes("new Set(['come', 'live', 'google', 'faces', 'feel'])") && door.includes("req.method !== 'GET'"));
});
test('one visitor cannot use up everybody else\'s day', async () => {
  const n = new Map<string, number>(), store = { incr: async (k: string) => { n.set(k, (n.get(k) ?? 0) + 1); return n.get(k)!; }, expire: async () => 1 };
  const from = (ip: string) => new Headers({ 'x-surf-visitor': ip });
  assert.deepEqual([await turn(store, 'x', from('1'), 2, 3), await turn(store, 'x', from('1'), 2, 3), await turn(store, 'x', from('1'), 2, 3)], ['ok', 'ok', 'slow']);
  assert.deepEqual([await turn(store, 'x', from('2'), 2, 3), await turn(store, 'x', from('3'), 2, 3)], ['ok', 'full']);
});

test('the camera only follows songs that were really listened to', async () => {
  const { feelLine, soundsReal } = await import('../comeFeel');
  const line = feelLine({ bpm: 92, parts: [{ at: '00:18', kind: 'verse', power: 3 }, { at: '00:00', kind: 'intro', power: 3 }, { at: '01:00', kind: 'chorus', power: 8 }, { at: '01:21', kind: 'verse', power: 3 }] });
  assert.equal(line, '92 0i3 18v3 60c8 81v3');
  assert.ok(soundsReal(line));
  assert.ok(!soundsReal('130 0i4 15b6 30d8 60b5 75b7 90d9 120b5'), 'changes on the dot of every fifteen seconds are made up');
  assert.ok(!soundsReal('<script>'));
});

test('only music acts with enough fans asking go into the pool, and never a channel made for children', async () => {
  const { canJoin, fresh } = await import('../comePool');
  const rows = Array.from({ length: 9 }, (_, i) => ({ q: 'come to Nepal', id: String(i), v: 'v' })), b = { channel: 'UCx', by: 'gemini', fans: 90, asks: 40, rows }, music = ['https://en.wikipedia.org/wiki/Music', 'https://en.wikipedia.org/wiki/Rock_music'];
  assert.equal(canJoin(b, music, false), true);
  assert.equal(canJoin(b, music, true), false);
  assert.equal(canJoin(b, ['https://en.wikipedia.org/wiki/Video_game_culture'], false), false);
  assert.equal(canJoin({ ...b, by: 'rules' }, music, false), false);
  assert.equal(canJoin({ ...b, asks: 3 }, music, false), false);
  assert.equal(canJoin({ ...b, channel: 'UChpKl3waLmccNeYH9LGYjUQ' }, music, false), false);
  const x = { c: '', a: '', fans: 0, asks: 0, songs: [], face: '', h: '', at: '2027-01-01T00:00:00Z' } as never;
  assert.equal(fresh(x, Date.parse('2027-01-15')), true); assert.equal(fresh(x, Date.parse('2027-01-25')), false);
});

test('never shows an address, a number or an email a fan wrote', async () => {
  const { tooPersonal } = await import('../come');
  for (const t of ['come to Poland, ul. Example 38', 'I live at 12 Example Street, come to Ireland', 'come to Brazil rua Exemplo 210', 'come to Peru, call 555 0142', 'mail me fan@example.com come to Malta', 'visit Kenya! flat 4, block 19', "i'm 12 years old,please come to paraguay", 'yo tengo 9años ven a honduras', 'I’m 14 come to Malta', 'мне 11 лет, приезжай']) assert.equal(tooPersonal(t), true, t);
  for (const t of ['come to Nepal', 'Day 145 asking Laufey come to Bolivia', 'please come to Chile in 2027', 'waiting 10 years, come to Peru', 'I have waited 12 years for you in Chile', 'hace 10 años que te espero en Peru', 'come to Iceland!!! 100%']) assert.equal(tooPersonal(t), false, t);
  const [r] = board([note('please come to Nepal, 38 Example Road', 1, 5)]);
  assert.equal(r.n, 1); assert.equal(r.q, '');
});

test('nobody is asked to come and play in the country they are from', async () => {
  const { homeFor, reallyNamed } = await import('../comePool');
  assert.equal(reallyNamed('@blonded', 'Blonded'), 'Frank Ocean'); assert.equal(reallyNamed(undefined, 'Björk'), 'Björk');
  assert.equal(homeFor('Björk', 'Iceland'), 'Iceland'); assert.equal(homeFor('Burna Boy', ''), 'Nigeria'); assert.equal(homeFor('Rema', 'Nigeria'), 'Nigeria'); assert.equal(homeFor('Coldplay'), '');
  const page = readFileSync('channel-surf/never-played-here/index.html', 'utf8');
  assert.ok(page.includes('home:d.home') && page.includes('r.p!==d.home'), 'the page keeps where pool artists are from, and leaves it out');
});

test('the page is whole: a build that stopped halfway never ships', () => {
  const page = readFileSync('channel-surf/never-played-here/index.html', 'utf8');
  for (const k of ['mapFit(', 'dataset.solid', 'WANT=', 'home:d.home', 'airKit', '</html>']) assert.ok(page.includes(k), k);
});
