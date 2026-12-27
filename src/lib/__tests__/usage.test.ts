import assert from 'node:assert/strict';
import { counted, opened, totals } from '../usage';

const what = (path: string) => { const u = new URL(path, 'https://x.test'); return counted(u.pathname.split('/').filter(Boolean), u.searchParams); };
assert.equal(what('/growth'), 'Channel Health');
assert.equal(what('/watcher/idles'), 'Artist pages', 'never which artist');
assert.equal(what('/watcher/idles?partner=youtube-uk'), 'Pages for YouTube');
assert.equal(what('/coach/chvrches?share=1'), 'Campaigns sent as a link');
assert.equal(what('/coach'), 'Campaign list');
assert.equal(what('/labels/partisan'), 'label:partisan');
for (const quiet of ['/api/coach', '/sign-in', '/usage', '/growth/ask', '/anything-made-up', '/deep-dive/x-0123456789']) assert.equal(what(quiet), null, quiet);

const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const from = (more: Record<string, string>) => opened(new Headers({ 'user-agent': phone, ...more }));
assert.equal(from({ 'sec-fetch-dest': 'document' }), true);
assert.equal(from({ rsc: '1' }), true);
assert.equal(from({ rsc: '1', 'next-router-prefetch': '1' }), false);
assert.equal(from({ 'sec-fetch-dest': 'document', 'user-agent': 'WhatsApp/2.23' }), false);
assert.equal(from({}), false);

const rows = totals([{ a: 2, 'deck:x': 9 }, ...Array(6).fill({}), { a: 5, b: 1 }], k => k.startsWith('deck:') ? null : k);
assert.deepEqual(rows, [{ name: 'a', week: 2, before: 5, month: 7 }, { name: 'b', week: 0, before: 1, month: 1 }]);
console.log('usage ok');
