import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwner, isSeen, londonDay, numbers, record, toFrom, type SeenStore } from '../surfSeen';

function fake() {
  const n = new Map<string, number>(), h = new Map<string, Record<string, number>>(), p = new Map<string, Set<string>>(), kept = new Set<string>();
  const store: SeenStore = {
    async incr(k) { n.set(k, (n.get(k) ?? 0) + 1); return n.get(k)!; },
    async expire(k) { kept.add(k); return 1; },
    async hincrby(k, f, by) { const r = h.get(k) ?? {}; r[f] = (r[f] ?? 0) + by; h.set(k, r); return r[f]; },
    async hgetall(k) { return h.get(k) ?? null; },
    async pfadd(k, who) { const s = p.get(k) ?? new Set<string>(); s.add(who); p.set(k, s); return 1; },
    async pfcount(...keys) { const all = new Set<string>(); keys.forEach(k => p.get(k)?.forEach(x => all.add(x))); return all.size; },
  };
  return { store, h, p, kept, n };
}
const phone = 'Mozilla/5.0 (iPhone) Safari/604.1', NOW = Date.parse('2026-12-27T23:30:00Z'), DAY = 86_400_000;

test('counts people, visits and where they came from', async () => {
  const f = fake();
  const hit = (what: 'open' | 'finish' | 'share', address: string, from: 'linkedin' | 'none', at = NOW) => record(f.store, { what, from, address, agent: phone }, at);
  await hit('open', '1.1.1.1', 'linkedin'); await hit('open', '1.1.1.1', 'linkedin'); await hit('finish', '1.1.1.1', 'linkedin');
  await hit('open', '2.2.2.2', 'none'); await hit('open', '2.2.2.2', 'none', NOW - 3 * DAY); await hit('open', '3.3.3.3', 'none', NOW - 10 * DAY);
  const d = await numbers(f.store, NOW);
  assert.deepEqual([d.today.people, d.today.open, d.today.finish, d.today.share], [2, 3, 1, 0]);
  assert.deepEqual([d.week.people, d.week.open, d.month.people, d.month.open], [2, 4, 3, 5]);
  assert.deepEqual(d.today.from, [{ name: 'linkedin', open: 2, people: 1 }, { name: 'none', open: 1, people: 1 }]);
  // Nothing is kept for good, and no address is kept at all.
  for (const k of [f.h, f.p, f.n].flatMap(m => Array.from<string>(m.keys()))) { assert.ok(f.kept.has(k), k); assert.ok(!k.includes('1.1.1.1')); }
});

test('robots, floods and made-up things are not counted', async () => {
  const f = fake();
  assert.equal(await record(f.store, { what: 'open', from: 'none', address: '1', agent: 'LinkedInBot/1.0' }, NOW), false);
  for (let i = 0; i < 70; i++) await record(f.store, { what: 'open', from: 'none', address: '1', agent: phone }, NOW);
  assert.equal((await numbers(f.store, NOW)).today.open, 60);
  assert.equal(isSeen('hack'), false);
  assert.equal(toFrom('<script>'), 'none');
});

test('the counts are private, and a day is a London day', () => {
  for (const k of [null, '', 'guess', 'a'.repeat(24)]) assert.equal(isOwner(k), false);
  assert.equal(londonDay(Date.parse('2026-07-01T23:30:00Z')), '2026-07-02');
  assert.equal(londonDay(NOW), '2026-12-27');
});
