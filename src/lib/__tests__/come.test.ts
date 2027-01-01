import test from 'node:test';
import assert from 'node:assert/strict';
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
