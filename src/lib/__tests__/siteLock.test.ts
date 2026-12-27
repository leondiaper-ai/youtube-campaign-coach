import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { allowed, BOARD_COOKIE, boardOpened, boardToken, gate, isOurs, safeReturn, SITE_COOKIE, siteToken, type Lock } from '../siteLock';
import { TEAMS } from '../teams';

const lock: Lock = { on: true, v: 'one', salt: '', hash: '', keeper: '', since: '' };
const ask = (path: string, { method = 'GET', cookie = '', bearer = '', label = null as string | null } = {}) => {
  const url = new URL(path, 'https://x.test'), req = new NextRequest(url, { method, headers: { ...(cookie && { cookie }), ...(bearer && { authorization: `Bearer ${bearer}` }) } });
  return allowed(req, lock, url.pathname.split('/').filter(Boolean), url.searchParams, label);
};
const main = async () => {
  // Every page has been thought about: open to the people we send it to, or the team's.
  const pages = readdirSync('src/app').filter(n => n !== 'api' && statSync(join('src/app', n)).isDirectory());
  for (const page of pages) assert.ok(isOurs(page), `${page}: say in siteLock.ts whether it's open or the team's`);

  // The point of it: nobody signed out can see the main site, or change anything.
  for (const path of ['/', '/growth', '/coach', '/coach/chvrches', '/watcher/idles', '/campaigns', '/teams', '/resources', '/usage', '/agent-memory', '/growth?partner=youtube-uk', '/coach/x?share=0', '/coach/x?share=1&share=0', '/api/coach', '/api/active-campaigns', '/api/campaign-notes', '/api/growth/ask', '/api/something-new'])
    assert.equal(await ask(path), false, path);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) for (const path of ['/api/coach', '/api/coach/decisions', '/api/active-campaigns', '/api/artists', '/api/campaign-notes', '/api/team-watcher', '/api/youtube-uk/hide', '/api/campaign-cover', '/api/full-catalogue', '/api/something-new', '/coach/x?share=0'])
    assert.equal(await ask(path, { method }), false, `${method} ${path}`);
  assert.equal(await ask('/coach/a%2Fb?share=0'), false);

  // Signed in, all of it opens. Yesterday's password doesn't.
  const team = `${SITE_COOKIE}=${await siteToken(lock)}`;
  for (const path of ['/growth', '/coach/chvrches', '/api/coach']) assert.equal(await ask(path, { cookie: team }), true);
  assert.equal(await ask('/api/coach', { cookie: team, method: 'DELETE' }), true);
  assert.equal(await ask('/growth', { cookie: `${SITE_COOKIE}=${await siteToken({ v: 'before' })}` }), false);
  assert.equal(await ask('/growth', { cookie: `${SITE_COOKIE}=${await boardToken('youtube-uk')}` }), false, 'one kind of pass is never another');

  // What we've sent out still opens.
  for (const path of ['/labels/partisan', '/team/nordics?k=x', '/youtube-uk', '/watcher/idles?partner=youtube-uk', '/coach/x?partner=youtube-uk', '/coach/x?share=1', '/coach/x?share=youtube', '/campaigns?partner=youtube-uk', '/partner-briefing', '/weekly-pulse/campaign-briefing', '/weekly-pulse/nordics/campaign-briefing', '/system', '/privacy', '/sign-in', '/amyl', '/ezra', '/intelligence', '/foundry', '/deep-dive', '/deep-dive/x-0123456789', '/api/full-catalogue', '/api/chartmetric/territories/idles', '/api/mcp', '/api/cron/daily', '/api/surf', '/api/deep-dive/make'])
    assert.equal(await ask(path), true, path);

  // A territory's board can use its own buttons and nobody else's.
  const nordics = `${BOARD_COOKIE}=${await boardToken('nordics')}`;
  assert.equal(await ask('/api/artists', { method: 'POST', cookie: nordics }), true);
  assert.equal(await ask('/api/team-watcher', { method: 'POST', cookie: nordics }), true);
  assert.equal(await ask('/api/team-watcher?team=us', { method: 'POST', cookie: nordics }), false);
  assert.equal(await ask('/api/team-watcher?team=us&team=nordics', { method: 'POST', cookie: nordics }), false);
  for (const path of ['/growth', '/api/coach', '/api/youtube-uk/hide']) assert.equal(await ask(path, { method: path.startsWith('/api') ? 'POST' : 'GET', cookie: nordics }), false, path);
  assert.equal(await ask('/api/youtube-uk/add', { method: 'POST', cookie: `${BOARD_COOKIE}=${await boardToken('youtube-uk')}` }), true);
  assert.equal(await ask('/api/artists', { method: 'POST', cookie: `${BOARD_COOKIE}=board:nordics.made-up` }), false);
  const board = Object.values(TEAMS)[0];
  assert.equal(boardOpened(['team', board.slug], new URLSearchParams({ k: 'wrong' })), null);
  assert.equal(boardOpened(['team', board.slug], new URLSearchParams()), null);

  // A label signed in to its own workspace gets that and no more.
  const label = 'partisan';
  assert.equal(await ask('/growth?market=label-partisan', { label }), true);
  assert.equal(await ask('/growth', { label }), false);
  assert.equal(await ask('/api/coach', { label }), false, 'the list of our plans');
  assert.equal(await ask('/growth?market=label-futureclassic', { label }), false);
  assert.equal(await ask('/api/something-new', { label, method: 'POST' }), false);

  // Our agents, with their key.
  process.env.MCP_TOKEN = 'a-long-enough-test-key';
  assert.equal(await ask('/api/coach', { bearer: 'a-long-enough-test-key' }), true);
  assert.equal(await ask('/api/coach', { bearer: 'a-long-enough-test-kez' }), false);
  assert.equal(await ask('/growth', { bearer: 'a-long-enough-test-key' }), false);

  // Going back never leaves the site.
  assert.equal(safeReturn('/coach/x?tab=1'), '/coach/x?tab=1');
  for (const to of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '/sign-in?to=/sign-in', undefined, ['/a']]) assert.equal(safeReturn(to), '/growth');
  assert.equal(gate('OPTIONS', ['api', 'coach'], new URLSearchParams()), 'open');
  console.log('siteLock ok');
};
void main().catch(e => { console.error(e); process.exit(1); });
