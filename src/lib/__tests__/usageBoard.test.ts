import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// A pretend store: hashes, counts of different people, and a list.
const kept = new Map<string, unknown>();
globalThis.fetch = (async (_: unknown, init: { body: string }) => new Response(JSON.stringify((JSON.parse(init.body) as (string | number)[][]).map(([op, ...a]) => {
  const k = String(a[0]), set = (x: string) => (kept.get(x) ?? new Set()) as Set<string>;
  if (op === 'HGETALL') return { result: Object.entries((kept.get(k) ?? {}) as object).flatMap(([f, v]) => [f, String(v)]) };
  if (op === 'HINCRBY') { const h = (kept.get(k) ?? {}) as Record<string, number>; h[String(a[1])] = (h[String(a[1])] ?? 0) + Number(a[2]); kept.set(k, h); return { result: 1 }; }
  if (op === 'PFCOUNT') { const all = new Set<string>(); a.forEach(x => Array.from(set(String(x))).forEach(v => all.add(v))); return { result: all.size }; }
  if (op === 'LRANGE') return { result: kept.get(k) ?? [] };
  return { result: 1 };
})))) as unknown as typeof fetch;
process.env.KV_REST_API_URL = 'https://store.test'; process.env.KV_REST_API_TOKEN = 'only-for-this-test';
delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;

const main = async () => {
  const { readBoard, stuck, rate, TOOLS, daysFrom } = await import('../usageBoard');
  const { steps, toolOf } = await import('../usage');
  const { isUsageOwner } = await import('../usageOwner');
  const now = Date.parse('2027-02-10T12:00:00Z'), day = daysFrom(now, 20), people = (a: number, b: number) => new Set(Array.from({ length: b - a }, (_, i) => `p${a + i}`));

  // Each tool has something to suggest at every step.
  for (const t of TOOLS) assert.equal(t.fix.length, t.steps.length - 1, t.name);

  kept.set(`used:who:${day[0]}:watcher:in`, people(0, 30)); kept.set(`used:who:${day[2]}:watcher:in`, people(20, 40)); kept.set(`used:who:${day[9]}:watcher:in`, people(35, 60));
  kept.set(`used:who:${day[0]}:watcher:artist`, people(0, 10));
  kept.set(`fans:cook:${day[1]}`, { open: 100, lvl1: 90, lvl2: 30, lvl3: 25, finish: 24, share: 12 });
  kept.set(`used:${day[0]}`, { 'broke:surf:loading an artist': 3, 'load:watcher': 40, 'slow:watcher': 10, 'bloom:made': 4, 'bloom:share': 1, 'Channel Health': 9 });
  kept.set('used:changes', [JSON.stringify({ tool: 'cook', text: 'Shorter level 2', at: `${day[5]}T10:00:00Z` }), 'not json', JSON.stringify({ tool: 'nope', text: 'x', at: day[0] })]);
  const b = await readBoard(now), card = (id: string) => b.cards.find(c => c.t.id === id)!;

  assert.deepEqual(card('watcher').week, [40, 10, 0], 'the same person twice is one person');
  assert.equal(card('watcher').rate, 25);
  assert.deepEqual(card('watcher').back, { last: 25, again: 5 });
  assert.equal(card('cook').rate, 24); assert.deepEqual(card('cook').stuck, { at: 1, lost: 67 });
  assert.equal(card('bloom').rate, 25); assert.equal(card('bloom').stuck, null, 'four is too few to go on');
  assert.equal(card('surf').rate, null);
  assert.deepEqual(b.broke, [{ tool: 'surf', part: 'loading an artist', n: 3, today: 3 }]);
  assert.deepEqual(b.speed, [{ tool: 'watcher', all: 40, slow: 25 }]);
  assert.equal(b.changes.length, 1); assert.deepEqual([b.changes[0].before, b.changes[0].after, b.changes[0].since, b.changes[0].sure], [null, 24, 5, false]);
  assert.deepEqual(stuck(TOOLS[3], [76, 21, 5, 0]), { at: 0, lost: 72 }, 'losing 55 people matters more than losing 16');
  assert.equal(rate(TOOLS[0], [2, 5, 0]), 100, 'never over a hundred'); assert.equal(stuck(TOOLS[0], [19, 0, 0]), null);

  const at = (path: string, method = 'GET') => { const u = new URL(path, 'https://x.test'); return steps(method, u.pathname.split('/').filter(Boolean), u.searchParams); };
  assert.deepEqual(at('/watcher/idles'), ['watcher:in', 'watcher:artist']); assert.deepEqual(at('/growth/ask', 'POST'), ['watcher:ask']);
  assert.deepEqual(at('/api/coach', 'POST'), ['coach:change']); assert.deepEqual(at('/coach/x'), ['coach:in', 'coach:campaign']); assert.deepEqual(at('/deep-dive'), ['bloom:in']);
  for (const none of ['/coach/x?share=1', '/watcher/x?partner=youtube-uk', '/privacy', '/usage', '/deep-dive/x-0123456789']) assert.deepEqual(at(none), [], none);
  assert.deepEqual(at('/api/coach-service', 'POST'), []); assert.deepEqual(at('/api/coach'), []);
  assert.deepEqual(['/api/surf', '/deep-dive/x', '/coach/x', '/watcher/[slug]', '/privacy'].map(toolOf), ['surf', 'bloom', 'coach', 'watcher', 'rest']);

  // Only his key opens it.
  for (const no of ['', undefined, 'x'.repeat(43), createHash('sha256').update('x').digest('hex')]) assert.equal(isUsageOwner(no), false);
  console.log('usageBoard ok');
};
void main().catch(e => { console.error(e); process.exit(1); });
