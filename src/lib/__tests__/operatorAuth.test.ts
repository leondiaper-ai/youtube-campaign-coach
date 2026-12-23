import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { refuseUnlessOperator } from '../operatorAuth';

const ask = (authorization?: string) =>
  refuseUnlessOperator(new Request('https://example.com', { headers: authorization ? { authorization } : {} }))?.status ?? 200;

test('maintenance routes stay closed until a secret is set', () => {
  delete process.env.REVIEW_TOKEN; delete process.env.CRON_SECRET;
  assert.equal(ask(), 503);
  assert.equal(ask('Bearer '), 503);
  assert.equal(ask('Bearer undefined'), 503);
});

test('only a matching secret opens them', () => {
  delete process.env.REVIEW_TOKEN; process.env.CRON_SECRET = 'cron';
  assert.equal(ask(), 401);
  assert.equal(ask('Bearer '), 401);
  assert.equal(ask('Bearer wrong'), 401);
  assert.equal(ask('Bearer cron'), 200);
  process.env.REVIEW_TOKEN = 'review';
  assert.equal(ask('Bearer review'), 200);
});

test('every route that rewrites shared data uses the guard before doing anything', () => {
  for (const route of ['admin/fix-channel', 'debug/repair-snapshots', 'uk-landscape/classify', 'uk-landscape/ingest']) {
    const source = fs.readFileSync(`src/app/api/${route}/route.ts`, 'utf8');
    assert.match(source, /export async function POST\(req: NextRequest\) \{\n  const refused = refuseUnlessOperator\(req\);\n  if \(refused\) return refused;/, route);
  }
});
