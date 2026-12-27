/** The login from end to end, with a pretend store: off by default, chosen once, asked for everywhere, and turned off again. */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

const kept = new Map<string, unknown>(); let down = false;
globalThis.fetch = (async (_: unknown, init: { body: string }) => {
  if (down) throw new Error('store down');
  const out = (JSON.parse(init.body) as (string | number)[][]).map(([name, key, value, ...rest]) => {
    const k = String(key);
    if (name === 'GET') return kept.get(k) ?? null;
    if (name === 'EXISTS') return kept.has(k) ? 1 : 0;
    if (name === 'SET') { if (rest.includes('NX') && kept.has(k)) return null; kept.set(k, value); return 'OK'; }
    if (name === 'INCR') { const n = Number(kept.get(k) ?? 0) + 1; kept.set(k, n); return n; }
    return 1;
  });
  return new Response(JSON.stringify(out.map(result => ({ result }))));
}) as unknown as typeof fetch;
process.env.KV_REST_API_URL = 'https://store.test'; process.env.KV_REST_API_TOKEN = 'only-for-this-test';
delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;

const main = async () => {
  const { NextRequest } = await import('next/server');
  const { middleware } = await import('../../middleware');
  const { SETUP } = await import('../siteLockSet');
  const { forgetLock, LOCK_KEY } = await import('../siteLock');
  const route = await import('../../app/api/site-lock/route');
  const key = randomBytes(32).toString('base64url');
  SETUP.hash = createHash('sha256').update(key).digest('hex'); SETUP.until = '2099-01-01';

  const see = async (path: string, cookie = '', method = 'GET') => (await middleware(new NextRequest(`https://x.test${path}`, { method, headers: cookie ? { cookie } : {} })));
  const opens = async (path: string, cookie = '', method = 'GET') => !!(await see(path, cookie, method)).headers.get('x-middleware-next');
  let from = 0;
  const post = async (body: object, cookie = '', origin = 'https://x.test') => {
    const res = await route.POST(new NextRequest('https://x.test/api/site-lock', { method: 'POST', body: JSON.stringify(body), headers: { origin, host: 'x.test', 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${from++}`, ...(cookie && { cookie }) } }));
    const jar = (res as unknown as { set?: Record<string, { v: string }> }).set;
    const cookies = jar ? Object.keys(jar).map(n => `${n}=${jar[n].v}`) : (res.headers.getSetCookie?.() ?? []).map(c => c.split(';')[0]);
    return { status: res.status, cookie: cookies.join('; ') };
  };

  // Nobody has chosen a password: as it always was.
  assert.ok(await opens('/growth')); assert.ok(await opens('/api/coach', '', 'DELETE'));
  assert.equal((await see('/labels/partisan')).headers.get('x-middleware-next'), null, 'a label still asks for its own password');

  // Only the link can choose one, only from here, and only a decent one.
  assert.equal((await post({ do: 'set', key: 'x'.repeat(43), password: 'long enough words' })).status, 403);
  assert.equal((await post({ do: 'set', key, password: 'long enough words' }, '', 'https://evil.test')).status, 403);
  assert.equal((await post({ do: 'set', key, password: 'short' })).status, 400);
  const mine = await post({ do: 'set', key, password: 'three little words' });
  assert.equal(mine.status, 200); assert.match(mine.cookie, /site_team=.+site_keeper=/);
  assert.equal((await post({ do: 'set', key, password: 'someone else entirely' })).status, 403, 'the link works once');
  assert.ok(!JSON.stringify(Array.from(kept.values())).includes('three little words'), 'the password itself is never saved');

  // On.
  forgetLock();
  const turned = await see('/coach/chvrches?tab=plan');
  assert.equal(turned.headers.get('location'), 'https://x.test/sign-in?to=%2Fcoach%2Fchvrches%3Ftab%3Dplan');
  assert.equal((await see('/api/coach', '', 'DELETE')).status, 401);
  assert.ok(await opens('/growth', mine.cookie)); assert.ok(await opens('/coach/x?share=1')); assert.ok(await opens('/amyl'));
  assert.equal((await post({ do: 'in', password: 'three little word' })).status, 401);
  const mate = await post({ do: 'in', password: 'three little words' });
  assert.ok(await opens('/growth', mate.cookie));
  assert.equal((await post({ do: 'off' }, mate.cookie)).status, 403, 'knowing the password isn’t enough to turn it off');
  assert.equal((await post({ do: 'set', password: 'a brand new one' }, mate.cookie)).status, 403);

  // Changing it signs everyone else out.
  const again = await post({ do: 'set', password: 'a brand new one' }, mine.cookie);
  assert.equal(again.status, 200); assert.ok(!await opens('/growth', mate.cookie)); assert.ok(await opens('/growth', again.cookie));

  // If the store can't be reached and we don't know, it's shut. What we've sent out still opens.
  down = true; assert.ok(!await opens('/growth')); forgetLock();
  assert.equal((await see('/growth')).status, 503); assert.ok(await opens('/amyl')); assert.ok(await opens('/coach/x?share=1')); down = false;

  // Off again.
  assert.equal((await post({ do: 'off' }, again.cookie)).status, 200); assert.ok(await opens('/growth'));
  assert.ok(kept.has(LOCK_KEY()));
  // Too many goes from one place.
  from = 200; let last = 0;
  for (let i = 0; i < 11; i++) { from = 200; last = (await post({ do: 'in', password: 'no' })).status; }
  assert.equal(last, 429);
  console.log('siteLockFlow ok');
};
void main().catch(e => { console.error(e); process.exit(1); });
