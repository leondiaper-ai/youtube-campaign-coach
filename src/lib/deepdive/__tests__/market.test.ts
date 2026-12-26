// @ts-nocheck
/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bandOf, FEW, lines, marketText, sizes } = require('../market');
const { hideable, STAND_IN, veil } = require('../veil');

const fact = (more = {}) => ({ at: '2026-12', band: 2, full: 6, shorts: 30, wait: 50, of: 5, words: 3, live: 5, short: 1, premiere: false, spotlight: true, ...more }), many = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => fact(f(i)));
test('the market says nothing until there are enough channels in it', () => {
  assert.deepEqual(lines(many(FEW - 1)), []); assert.equal(marketText(many(3)), null); assert.deepEqual(sizes(many(9)), []);
  const xs = many(40, i => ({ words: i < 10 ? 5 : 2, premiere: i < 30 ? null : false })), l = lines(xs);
  assert.equal(l[0].n, '75%'); assert.ok(!l.some(q => /Premiered/.test(q.says)), 'only ten channels could be judged on that'); assert.equal(sizes(xs)[0].shorts, 30); assert.match(marketText(xs), /40 channels/);
  assert.deepEqual([null, 5, 1e4, 5e5, 1e6].map(bandOf), [null, 0, 1, 2, 3]);
});
test('a private title never reaches the headline writer, and comes back in one piece', async () => {
  let sent = ''; const ask = async (_, user) => { sent = user; return JSON.stringify({ lines: { cover: { head: `${STAND_IN}.\nHere's the plan.` } } }); };
  const v = veil(ask, 'Don’t Look "Back"'), out = await v('brief', `Out soon: Don't Look "Back". ${JSON.stringify({ a: 'DON’T LOOK "BACK" singles' })}`, 'write');
  assert.doesNotMatch(sent, /don.t look/i); assert.equal(JSON.parse(out).lines.cover.head, 'Don’t Look "Back".\nHere\'s the plan.');
  await veil(ask, 'Rose')('', 'Roses and rose and Primrose', 'write'); assert.equal(sent, `Roses and ${STAND_IN} and Primrose`);
  assert.ok(hideable('Rose')); assert.ok(!hideable('X')); assert.ok(!hideable('?!'));
});
test('every channel is banked, and a finished campaign gets a fresh look before its figures run out', async () => {
  process.env.UPSTASH_REDIS_REST_URL ??= 'http://x'; process.env.UPSTASH_REDIS_REST_TOKEN ??= 'x';
  const src = require('node:fs').readFileSync(require.resolve('../learn'), 'utf8'), { STALE } = require('../learn');
  assert.ok(STALE < 30, 'YouTube’s limit is 30 days'); assert.match(src, /isApproved\(\) \? 1095 : 28/);
});
