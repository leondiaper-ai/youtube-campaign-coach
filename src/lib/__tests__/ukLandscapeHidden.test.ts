import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { GET as data } from '../../app/api/uk-landscape/route';
import { GET as download } from '../../app/api/uk-landscape/export/route';
import { GET as batch } from '../../app/api/chartmetric/uk-batch/route';

const ask = (path: string) => new NextRequest(`https://example.com${path}`);

test('UK Landscape data and download are not served while hidden', async () => {
  assert.equal((await data()).status, 404);
  assert.equal((await download(ask('/api/uk-landscape/export'))).status, 404);
  assert.equal((await download(ask('/api/uk-landscape/export?format=csv'))).status, 404);
});

test('the UK audience batch needs the operator secret', async () => {
  process.env.CRON_SECRET = 'cron';
  assert.equal((await batch(ask('/api/chartmetric/uk-batch?slugs=chvrches'))).status, 401);
});

test('the home page does not link to it', () => {
  assert.ok(!fs.readFileSync('src/app/page.tsx', 'utf8').includes('/uk-landscape'));
});
