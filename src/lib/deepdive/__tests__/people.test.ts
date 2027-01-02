// @ts-nocheck
/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { canEdit, canOpen, canSee, newKey, signed, sound } = require('../people');
const { tally, advice, caseOf } = require('../learn');

const ana = { id: 'p-1', name: 'Ana', teams: ['t-a'] }, bo = { id: 'p-2', name: 'Bo', teams: ['t-b'] }, on = (me, device = null) => ({ me, device });

test('a deep dive opens for anyone, unless it was written around something private', () => {
  assert.ok(canOpen(null, on(null))); assert.ok(canOpen({ device: 'd1' }, on(null))); assert.ok(canOpen({ team: 't-a' }, on(null)));
  const typed = { team: 't-a', typed: true };
  assert.ok(!canOpen(typed, on(null))); assert.ok(!canOpen(typed, on(bo))); assert.ok(canOpen(typed, on(ana))); assert.ok(canOpen({ ...typed, shown: true }, on(null)));
});
test('added dates and artwork stay with the team until they show them, and old ones stay as they were', () => {
  const a = { team: 't-a' };
  assert.ok(!canSee(a, on(null), true)); assert.ok(!canSee(a, on(bo), true)); assert.ok(canSee(a, on(ana), true)); assert.ok(canSee({ ...a, shown: true }, on(null), true));
  assert.ok(canSee(null, on(null), undefined));
  // Private with nobody's name on it is still private.
  assert.ok(!canSee(null, on(ana), true));
});
test('only the browser that made it, or its team, can change it', () => {
  assert.ok(canEdit({ device: 'd1' }, on(null, 'd1'))); assert.ok(!canEdit({ device: 'd1' }, on(null, 'd2'))); assert.ok(!canEdit({ device: 'd1' }, on(null)));
  assert.ok(!canEdit({ device: 'd1', team: 't-a' }, on(null, 'd1'))); assert.ok(canEdit({ team: 't-a' }, on(ana))); assert.ok(!canEdit({ team: 't-a' }, on(bo)));
  assert.ok(canEdit(null, on(null)));
});

const HOST = 'example.com', ORIGIN = `https://${HOST}`, b64 = b => Buffer.from(b).toString('base64url');
function phone(alg = 'ec') {
  const { publicKey, privateKey } = alg === 'ec' ? generateKeyPairSync('ec', { namedCurve: 'P-256' }) : generateKeyPairSync('ed25519'), id = Buffer.from('a-credential-id!');
  const auth = (flags, more = Buffer.alloc(0), host = HOST) => Buffer.concat([createHash('sha256').update(host).digest(), Buffer.from([flags]), Buffer.alloc(4), more]);
  const len = Buffer.alloc(2); len.writeUInt16BE(id.length);
  return { id: b64(id), key: b64(publicKey.export({ type: 'spki', format: 'der' })), made: auth(0x45, Buffer.concat([Buffer.alloc(16), len, id])), auth,
    client: (type, challenge, origin = ORIGIN) => Buffer.from(JSON.stringify({ type, challenge, origin })), sign: (a, c) => b64(sign('sha256', Buffer.concat([a, createHash('sha256').update(c).digest()]), privateKey)) };
}
test('a sign-in only counts when it is our question, on our page, answered by the right phone', () => {
  const p = phone(), ask = { kind: 'in', host: HOST, challenge: 'abc123' }, c = p.client('webauthn.get', 'abc123'), a = p.auth(5), key = newKey(p.made, p.id, p.key);
  assert.ok(key); const got = sound(ask, ORIGIN, 'webauthn.get', b64(c), b64(a)); assert.ok(got); assert.ok(signed(got, key.key, p.sign(a, c)));
  assert.equal(sound(ask, ORIGIN, 'webauthn.get', b64(p.client('webauthn.get', 'other')), b64(a)), null, 'an old question');
  assert.equal(sound(ask, ORIGIN, 'webauthn.get', b64(p.client('webauthn.get', 'abc123', 'https://evil.com')), b64(a)), null, 'another site');
  assert.equal(sound(ask, ORIGIN, 'webauthn.create', b64(c), b64(a)), null, 'the wrong step');
  assert.equal(sound(ask, ORIGIN, 'webauthn.get', b64(c), b64(p.auth(1))), null, 'nobody looked at the phone');
  assert.equal(sound(ask, ORIGIN, 'webauthn.get', b64(c), b64(p.auth(5, undefined, 'evil.com'))), null, 'a key for another site');
  assert.ok(!signed(got, key.key, phone().sign(a, c)), 'another phone'); assert.ok(!signed(got, key.key, 'AAAA')); assert.ok(!signed(got, key.key, undefined));
});
test('a new key has to match the phone’s own answer', () => {
  const p = phone(); assert.equal(newKey(p.made, b64('someone-elses-id'), p.key), null); assert.equal(newKey(p.auth(5), p.id, p.key), null); assert.equal(newKey(p.made, p.id, b64('not a key')), null); const e = phone('ed'); assert.equal(newKey(e.made, e.id, e.key), null);
});

const row = (release, ahead) => ({ case: { id: 'c', parts: [{ key: 'release', verdict: release }], said: [{ key: 'quiet', verdict: release }] }, went: ahead === null ? null : { ahead } });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
test('a lesson needs enough campaigns on both sides, and a real difference', () => {
  assert.deepEqual(tally([]), []);
  assert.deepEqual(tally([...many(4, () => row('done', true)), ...many(9, () => row('missing', false))]), [], 'too few that did it');
  assert.deepEqual(tally([...many(8, i => row('done', i < 4)), ...many(8, i => row('missing', i < 3))]), [], 'too close to call');
  assert.deepEqual(tally([...many(8, () => row('done', null)), ...many(8, () => row('missing', false))]), [], 'nothing to compare with');
  const [l] = tally([...many(8, i => row('done', i < 6)), ...many(4, i => row('missing', i < 1)), ...many(3, () => row('partly', false))]);
  assert.equal(l.key, 'release'); assert.match(l.proof, /^6 of 8 campaigns .* Without it, 1 of 7\.$/); assert.doesNotMatch(l.proof, /because|caused|thanks to/);
  assert.deepEqual(advice([row('done', true), row('missing', null)]), { given: 2, done: 1, partly: 0 });
});
test('only a campaign that is over teaches anything', () => {
  const { finished } = require('../learn'), now = Date.parse('2026-12-26'), clip = at => ({ at: `${at}T12:00:00Z` }), coming = { name: 'x' };
  assert.ok(!finished({ now, coming: null }, { drop: '2026-12-20T00:00:00Z', clips: [] })); assert.ok(finished({ now, coming: null }, { drop: '2026-12-01T00:00:00Z', clips: [] }));
  assert.ok(!finished({ now, coming }, { drop: null, clips: [clip('2026-05-01')] }), 'the record is still on its way'); assert.ok(!finished({ now, coming: null }, { drop: null, clips: [clip('2026-05-01'), clip('2026-12-10')] })); assert.ok(finished({ now, coming: null }, { drop: null, clips: [clip('2026-05-01')] }));
});
test('the tallies take a fixed list of things and nothing anyone typed', () => {
  const { allowed, ticksFor, read, summary } = require('../pulse');
  for (const e of ['open', 'share', 'guide:shorts-for-artists', 'do:shorts']) assert.ok(allowed(e), e);
  for (const e of ['', null, 'guide:my-secret', 'do:toString', 'do:Secret Title', 'job:plan', 'made', 'x'.repeat(99)]) assert.ok(!allowed(e), String(e));
  const ans = { job: 'plan', next: 'album', nextName: 'Secret Title', nextDate: '2027-03-05', have: ['live'], planned: ['lyric'], who: 'label' }, deck = { phase: 'before', slides: [{ id: 'moves', data: { moves: [{ practice: 'shorts', title: 'Song Name' }] } }] };
  const t = ticksFor(ans, deck, false); assert.deepEqual(t, ['made', 'job:plan', 'next:album', 'have:live', 'plan:lyric']); assert.ok(ticksFor(ans, deck, true).includes('needs:shorts')); assert.doesNotMatch(JSON.stringify(ticksFor(ans, deck, true)), /Secret|2027|Song/);
  assert.equal(summary(read({ made: 4, 'job:plan': 4 }), 1), null, 'too few to share');
  const s = summary(read({ made: 40, 'job:plan': 30, 'job:fix': 10, 'do:shorts': 3 }), 2); assert.match(s, /Planning a release: 75%/); assert.doesNotMatch(s, /A Short a week/);
});

test('our own lens: the buttons and the tallies agree, and nothing else gets in', async () => {
  const { AGAIN, CHANGE, lens, mine, PAGES, SURE, WHY } = require('../lens'), { allowed, read, summary } = require('../pulse'), { PRACTICE } = require('../practice'), fs = require('node:fs'), path = require('node:path');
  const at = n => path.join(process.cwd(), 'public/deep-dive', n), ask = await import(at('ask.js')); assert.deepEqual({ ...ask.WHYS }, WHY); assert.deepEqual({ ...ask.AGAIN }, AGAIN); assert.deepEqual({ ...ask.CHANGE }, CHANGE);
  for (const p of Object.keys(PRACTICE)) for (const w of ask.whys(p)) { assert.ok(allowed(`why:${p}:${w}`)); assert.ok(ask.instead(p, w).length > 10); }
  const deck = fs.readFileSync(at('deck.js'), 'utf8'), scenes = deck.slice(deck.indexOf('const SCENE')).match(/^  [a-z]+\((?:s|_)[^)]*\) \{/gm).map(q => q.trim().split('(')[0]); assert.ok(scenes.length > 20); for (const s of scenes) assert.ok(PAGES[s], `${s} needs a name`);
  for (const e of ['no:shorts', 'see:cover', 'read:three', 'again:live', 'change:same']) assert.ok(allowed(e), e);
  for (const e of ['no:toString', 'why:shorts', 'why:shorts:my boss', 'why:shorts:time:x', 'see:Secret', 'no:shorts:time', 'again:', 'constructor:x', 'see']) assert.ok(!mine(e) && !allowed(e), e);
  const none = lens({}, {}, {}); assert.deepEqual([none.says, none.sides, none.pages], [[], [], []]);
  const all = { made: 40, 'no:premiere': 18, 'do:premiere': 4, 'why:premiere:signoff': 12, 'why:shorts:time': 9, 'plan:omv': 20, 'plan:live': 5, 'see:cover': 40, 'read:cover': 40, 'see:home': 30, 'read:home': 20, 'see:three': 30, 'read:three': 27, 'see:check': 30, 'read:check': 3, 'see:today': 30, 'read:today': 15 }, r = read(all, { 'wish:live': 30, 'format:omv': 10 });
  assert.match(r.lens.says[0], /“Needs sign-off” is the reason teams give most. It’s 57%/); assert.match(r.lens.says[1], /18 times out of 22/); assert.match(r.lens.says[2], /90% stop to read “Do these three”.+10%/); assert.match(r.lens.says[3], /Live: 75% of what fans ask for, 20% of what teams plan/);
  assert.match(summary(r, 1), /What stops them \(21\)/); assert.deepEqual(lens({ 'why:shorts:time': SURE - 1 }, {}, {}).says, []);
});

test('a shared deep dive is introduced by the artist, and a strange name can’t break out of the page', () => {
  const { readFileSync } = require('node:fs'), { fit, petals, tagged } = require('../card'), page = readFileSync('public/deep-dive/index.html', 'utf8'), id = 'someone-0123456789';
  const out = tagged(page, { id, artist: 'A $& "B" <script>' }, 'https://x.test');
  assert.equal(out.split('A $&#38; &#34;B&#34; &#60;script&#62;: a YouTube deep dive').length, 3); assert.ok(!out.includes('<script>:')); assert.ok(out.includes(`content="https://x.test/deep-dive/${id}/card.jpg"`));
  assert.ok(!out.includes('/deep-dive/share.jpg') && !out.includes('Pick an artist')); assert.equal(out.split('<meta').length, page.split('<meta').length);
  // Any name fits, and any palette glows.
  for (const n of ['KETTAMA', 'U2', 'Everything But The Girl', 'Godspeed You! Black Emperor', '宇多田ヒカル', 'Supercalifragilistic', 'And You Will Know Us by the Trail of Dead and Then Some']) { const f = fit(n); assert.ok(f.size > 30 && f.lines.length < 5, n); }
  for (const pal of [['#eb0003'], ['#101010', '#f0f0f0'], ['#ffe100', '#0033ff', '#00c853'], undefined]) assert.ok(petals({ pal, pop: '#222222', accent: '#ffffff', bg: '#000000' }).rings.every(c => /^#[0-9a-f]{6}$/.test(c)));
});

test('keeping a deep dive somebody sent puts it on your list, and changes nothing about whose it is', async () => {
  const S = require('../store'), was = { ...S }, kv = new Map(), z = new Map(), P = require('../people');
  const fake = { zadd: async (k, { score, member }) => { if (!z.has(k)) z.set(k, new Map()); z.get(k).set(member, score); }, zrem: async (k, m) => z.get(k)?.delete(m), zscore: async (k, m) => z.get(k)?.get(m) ?? null, zrange: async k => [...(z.get(k)?.keys() ?? [])], expire: async () => {}, del: async (...ks) => ks.forEach(k => { z.delete(k); kv.delete(k); }) };
  Object.assign(S, { store: () => fake, load: async k => kv.get(k) ?? null, save: async (k, v) => kv.set(k, v) });
  try {
    const slug = 'someone-0123456789', priv = 'secret-0123456789', owner = { device: 'maker' }, me = { ...ana }, here = { me: null, device: 'd1' };
    kv.set(`dd:own:${slug}`, owner); kv.set(`dd:card:${slug}`, { slug, artist: 'A', what: 'x', made: '2027-01-02' }); kv.set(`dd:own:${priv}`, { team: 't-b', typed: true }); kv.set(`dd:card:${priv}`, { slug: priv, artist: 'B', what: 'x', made: '2027-01-02' });
    await P.hold(slug, here); assert.ok(await P.holds(slug, here)); assert.deepEqual((await P.mine(here)).map(c => c.slug), [slug]); assert.ok(!await P.holds(slug, { me: null, device: 'd2' }));
    assert.equal(kv.get(`dd:own:${slug}`), owner); assert.ok(!canEdit(owner, here)); assert.ok(!P.madeIt(owner, here));
    // One that's gone private since doesn't show, even if it's on the list.
    await P.hold(priv, here); assert.deepEqual((await P.mine(here)).map(c => c.slug), [slug]);
    // Signing in takes it along, and the next person on this browser doesn't get it.
    await P.bring(here, me); assert.ok(await P.holds(slug, { me, device: 'd1' })); assert.ok(!await P.holds(slug, here)); assert.equal(kv.get(`dd:own:${slug}`), owner);
    await P.hold(slug, { me, device: 'd1' }, false); assert.ok(!await P.holds(slug, { me, device: 'd1' }));
  } finally { Object.assign(S, was); }
});

test('a pasted plan gives up its dates, however it was written', async () => {
  const { asText } = await import(require('node:path').join(process.cwd(), 'public/deep-dive/live.js'));
  const { readPlan } = require('../dates'), { cleanCamp } = require('../live'), now = Date.parse('2027-01-02T12:00:00Z'), got = s => readPlan(s, now).dates.map(d => `${d.date} ${d.kind} ${d.name ?? ''}`.trim());
  const want = ['2027-01-15 first Signal', '2027-02-19 single Lantern', '2027-03-05 album Night Bus'];
  const same = [
    'Jan 15 - Signal single release\nFeb 19 - Lantern single\nMarch 5 - Night Bus album release',
    'Hi all,\n\nFirst single “Signal” is out Friday 15th January at 5pm, then second single Lantern on 19/02. Album ‘Night Bus’ lands 5 March 2027.\nMay be worth a call.\nThanks',
    'Date\tWhat\n15/01/2027\tSingle 1: Signal\n19/02/2027\tSingle 2: Lantern\n05/03/2027\tNight Bus (album)',
    'First single - Signal\n15 January\nSecond single - Lantern\n19 February\nAlbum - Night Bus\n5 March',
    '1. 15th Jan 2027 – “Signal” (feat. Someone) – single + video\n2. 19th Feb 2027 – “Lantern” – single\n3. 5th Mar 2027 – Night Bus – album',
  ];
  for (const s of same) { assert.deepEqual(got(s), want, s); assert.equal(readPlan(s, now).name, 'Night Bus'); }
  // A number that says which single it is isn't the day.
  assert.deepEqual(got('Single 1 - 15 Jan\nSingle 2 - 12 Feb\nAlbum - 5 Mar'), ['2027-01-15 first', '2027-02-12 single', '2027-03-05 album']);
  assert.deepEqual(got('Nov 6 first single\nJan 22 second single\nMar 12 album'), ['2026-11-06 first', '2027-01-22 single', '2027-03-12 album']);
  // Things around a record aren't the record, and words in a title stay in it.
  assert.deepEqual(got('8 Jan album announce + pre-order\n9 Apr album release "Glass House"\n12 Apr Album launch show'), ['2027-01-08 other album announce + pre-order', '2027-04-09 album Glass House', '2027-04-12 other Album launch show']);
  assert.deepEqual(got('15 Jan - Song for You (single)\n12 Feb - Way Out single\n5 Mar - Hold On, single'), ['2027-01-15 first Song for You', '2027-02-12 single Way Out', '2027-03-05 single Hold On']);
  // A date that ends a sentence, or sits in the middle of one, was dropped without a word.
  const names = s => readPlan(s, now).dates.map(d => `${d.date} ${d.name}`);
  assert.deepEqual(names('First single “Signal” is out Friday 15th January at 5pm, then second single Lantern on 19/02.'), ['2027-01-15 Signal', '2027-02-19 Lantern']);
  assert.deepEqual(names('Signal single 5/2, Lantern single 5/3, album Night Bus 9/4.'), ['2027-02-05 Signal', '2027-03-05 Lantern', '2027-04-09 Night Bus']);
  assert.deepEqual(names('Singles: Signal (15 Jan), Lantern (19 Feb)'), ['2027-01-15 Signal', '2027-02-19 Lantern']);
  assert.deepEqual(names('We have 3/4 of the budget and fans are on it 24/7. Cut v2.1.3'), []);
  // Never a made-up day, and never a date out of thin air.
  const vague = readPlan('Album: March 2027\nSingle 1: 15 Jan\nVideo TBC', now); assert.equal(vague.dates.length, 1); assert.deepEqual(vague.left, ['Album: March 2027', 'Video TBC']);
  for (const s of ['', 'We have 3/4 of the budget and 24/7 support. Nothing planned', '31 February album']) assert.deepEqual(got(s), [], s);
  // Written back out, it reads the same, and everything it finds can be saved.
  for (const s of same) { const p = readPlan(s, now); assert.deepEqual(readPlan(asText(p.dates, p.name), now).dates, p.dates); assert.deepEqual(cleanCamp(p, now).dates, p.dates); }
  const many = readPlan(`${Array.from({ length: 15 }, (_, i) => `${i + 1} April show ${i + 1}`).join('\n')}\n5 May album out`, now); assert.equal(many.dates.length, 10); assert.equal(many.over, 6); assert.ok(many.dates.some(d => d.kind === 'album'));
  assert.ok(readPlan('5 March '.repeat(5000), now).dates.length <= 10);
});
