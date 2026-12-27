const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const cache = new Map();
let pathname = '/labels/partisan';
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  const req = name => {
    if (name === 'next/navigation') return { usePathname: () => pathname };
    if (name === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
    if (name.endsWith('.css')) return {};
    if (name.startsWith('@/') || name.startsWith('.')) {
      const target = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
      if (target.endsWith('.json')) return JSON.parse(fs.readFileSync(target, 'utf8'));
      return load(target + (fs.existsSync(target+'.ts') ? '.ts' : '.tsx'));
    }
    return require(name);
  };
  new Function('require','module','exports',code)(req,mod,mod.exports);
  cache.set(file,mod.exports); return mod.exports;
}
const { getLabelWorkspace, isLabelArtist, joinLabelRoster, labelRecordKey, labelPlanSlug } = load('src/lib/labels.ts');
const { resolveMarket, MARKET_IDS, MARKETS, marketKey } = load('src/lib/market.ts');
const { AppHeader } = load('src/components/ui/AppHeader.tsx');
const label = getLabelWorkspace('partisan');
assert.equal(label.name, 'Partisan Records');
assert.equal(getLabelWorkspace('label-partisan'), label);
assert.equal(getLabelWorkspace('unknown'), null);
assert(isLabelArtist(label, { name: 'IDLES' }));
assert(isLabelArtist(label, { name: "Sun's Signature" }));
assert(!isLabelArtist(label, { name: 'Kings of Leon' }));
assert(!isLabelArtist(label, { name: 'Fontaines D.C.' }), 'Alumni must not silently enter the current roster');
assert(isLabelArtist(label, { name: 'Explicitly added artist', markets: ['label-partisan'] }));
assert.equal(resolveMarket('label-partisan').orgName, label.name);
assert(!MARKET_IDS.includes('label-partisan'), 'Labels are not geographical workspaces');
assert.equal(marketKey('campaigns:pinned', 'uk'), 'campaigns:pinned');
assert.equal(marketKey('campaigns:pinned', 'label-partisan'), 'campaigns:pinned:label-partisan');
assert.notEqual(marketKey('plans:index', 'label-partisan'), marketKey('plans:index', 'uk'));
const nav = [{ href: '/growth?market=label-partisan', label:'Channel Health' },{ href:'/campaigns?market=label-partisan',label:'Active Campaigns' },{ href:'/coach?market=label-partisan',label:'Coach' },{ href:'/teams',label:'Workspaces' },{ href:'/resources',label:'Resources' },{ href:'/growth/owned',label:'Owned Channels' }];
const html = renderToStaticMarkup(React.createElement(AppHeader,{ workspace: label.name, nav }));
for (const name of ['Channel Health','Active Campaigns','Coach','Partisan Records']) assert(html.includes(name));
for (const name of ['Workspaces','Owned Channels','Resources','VMG']) assert(!html.includes(name));
assert(html.includes('/label-logos/partisan.svg'));
assert(html.includes('aria-current="page"'));
assert(fs.readFileSync('public/label-logos/partisan.svg','utf8').includes('<svg'));

const incoming = { name:'Incoming', phase:'PRE', ownership:'observed' };
const existing = { name:'IDLES', phase:'SUSTAIN', ownership:'virgin', campaignStartDate:'2026-01-01' };
const joined = joinLabelRoster(label, incoming, existing);
assert.equal(joined.phase, 'SUSTAIN'); assert.equal(joined.ownership, 'virgin');
assert.deepEqual(joined.markets, ['uk','label-partisan']);
assert.deepEqual(joinLabelRoster(label, incoming).markets, ['label-partisan']);

assert.equal(labelRecordKey(label,'idles'), 'label-partisan:idles');
assert.equal(labelRecordKey(null,'idles'), 'idles');
assert.equal(labelPlanSlug(label,'idles-album'), 'idles-album--label-partisan');
assert.equal(labelPlanSlug(label,'idles-album--label-partisan'), 'idles-album--label-partisan');
assert.equal(labelPlanSlug(null,'idles-album'), 'idles-album');

const philippines = getLabelWorkspace('universal-music-philippines');
assert.deepEqual(philippines.roster, []);
assert(!isLabelArtist(philippines, { name: 'IDLES', markets: ['label-partisan'] }));
assert(isLabelArtist(philippines, joinLabelRoster(philippines, { name: 'New artist' })));
const philippinesHeader = renderToStaticMarkup(React.createElement(AppHeader, { workspace: philippines.name, nav }));
assert(philippinesHeader.includes('Universal Music Philippines'));
assert(!philippinesHeader.includes('/deep-dives'));

const { watcherRosterMode, splitWatcherRoster } = load('src/lib/watcherRoster.ts');
const rows = [{slug:'owned',isVirgin:true}, {slug:'workspace-observed',isVirgin:false}];
for (const market of MARKET_IDS) {
  const split = splitWatcherRoster(rows, watcherRosterMode(market));
  assert.deepEqual(split.managedRows, market === 'uk' ? rows.slice(0, 1) : rows);
  assert.deepEqual(split.marketRows, market === 'uk' ? rows.slice(1) : []);
}
assert.deepEqual(splitWatcherRoster(rows, watcherRosterMode('label-partisan')).managedRows, rows);
assert.deepEqual(splitWatcherRoster(rows, watcherRosterMode('future-region')).managedRows, rows);
assert.equal(rows[1].isVirgin, false, 'ownership stays on the source row');

// Shared lists never say which label works with whom.
const { withoutLabels, onlyOnLabels } = load('src/lib/labels.ts');
assert.deepEqual(withoutLabels([{ name: 'Ours' }, { name: 'Both', markets: ['uk', 'label-partisan'] }, { name: 'Theirs', markets: ['label-partisan'] }]),
  [{ name: 'Ours' }, { name: 'Both', markets: ['uk'] }]);
assert(!onlyOnLabels({ markets: [] }) && !onlyOnLabels({}));

// Any route that can change or read one saved plan or note has to make the label check.
for (const file of ['coach', 'coach/decisions', 'coach/link-video', 'coach/drive-assets', 'campaign-notes', 'active-campaigns', 'artists']) {
  const source = fs.readFileSync(`src/app/api/${file}/route.ts`, 'utf8');
  assert(source.includes('labelRefused(req'), file + ' checks for the label’s login');
}

async function checkDirectory() {
  const LabelsPage = load('src/app/labels/page.tsx').default;
  const expected = { uk: 'partisan', au: 'futureclassic', us: 'community', asia: 'universal-music-philippines' };
  const allLabels = [...Object.values(expected)];
  for (const market of MARKET_IDS) {
    pathname = '/growth';
    const suffix = market === 'uk' ? '' : '?market=' + market;
    const baseNav = [
      { href: '/growth' + suffix, label: 'Channel Health' },
      { href: '/campaigns' + suffix, label: 'Active Campaigns' },
      { href: '/coach' + suffix, label: 'Coach' },
      { href: '/resources', label: 'Resources' },
    ];
    const renderHeader = (items, hideAutoLabels) => renderToStaticMarkup(React.createElement(AppHeader, {
      workspace: MARKETS[market].orgName, nav: items, hideAutoLabels,
    }));
    const href = '/labels?market=' + market;
    const header = renderHeader(baseNav);
    assert.equal(header.split('href="' + href + '"').length - 1, 1);
    assert.ok(!header.includes('Owned Channels'), 'respects the current UK navigation setting');
    const explicit = renderHeader([...baseNav, { href, label: 'Labels' }]);
    assert.equal(explicit.split('href="' + href + '"').length - 1, 1);
    assert.ok(!renderHeader(baseNav, true).includes('href="' + href + '"'), 'partner opt-out stays effective');

    pathname = '/labels';
    const directory = renderToStaticMarkup(await LabelsPage({ searchParams: { market } }));
    assert.ok(directory.includes('href="/growth?market=' + market + '"'));
    assert.ok(directory.includes('href="/teams?market=' + market + '"'));
    for (const slug of allLabels) {
      assert.equal(directory.includes('href="/labels/' + slug + '"'), expected[market] === slug);
    }
    assert.equal(directory.includes('No labels are set up'), !expected[market]);
  }
  const shared = renderToStaticMarkup(await LabelsPage({ searchParams: {} }));
  for (const slug of allLabels) assert.ok(shared.includes('href="/labels/' + slug + '"'));
}

async function checkAccess() {
  const { NextRequest } = require('next/server');
  process.env.LABEL_PASSWORD_PARTISAN = 'label-test-only';
  const { middleware } = load('src/middleware.ts');
  const request = (url, headers) => middleware(new NextRequest('http://local.test' + url, { headers }));
  assert.equal((await request('/labels?market=au')).headers.get('x-middleware-next'), '1');
  assert.equal((await request('/labels/unknown')).status, 404);
  assert.equal((await request('/labels/partisan')).status, 401);
  assert.equal((await request('/growth?market=label-partisan')).status, 401);
  assert.equal((await request('/growth?market=partisan')).status, 401);
  // Questions about a label's channels need the label's sign-in too.
  assert.equal((await request('/growth/ask?market=label-partisan')).status, 401);
  assert.equal((await request('/growth/ask?market=Partisan&artist=idles')).status, 401);
  assert.equal((await request('/coach/song--label-partisan/ask')).status, 403);
  assert.equal((await request('/coach/song--label-partisan?market=au')).status, 403);
  // Nothing of a label's opens without that label's login, whichever address is used and however it's written.
  for (const url of ['/api/coach?market=label-partisan', '/api/coach?market=PARTISAN', '/api/coach?market=Partisan%20Records', '/api/coach?market=%20partisan',
    '/api/coach/link-video?slug=song--label-partisan', '/api/coach/drive-assets?slug=song--label-partisan', '/api/campaign-notes?slug=label-partisan:idles',
    '/api/active-campaigns?market=label-partisan', '/api/partner-briefing?market=label-partisan', '/api/channel-spotlight?market=label-partisan',
    '/api/anything-new?market=label-futureclassic', '/api/anything-new/song--label-community', '/api/coach?market=label-made-up',
    '/weekly-pulse/partisan/campaign-briefing', '/weekly-pulse/label-partisan/channel-spotlight', '/weekly-pulse/campaign-briefing?market=label-partisan',
    '/campaigns?market=Partisan%20Records', '/watcher/idles?market=label-partisan', '/youtube-uk/coach/song--label-partisan']) {
    assert.equal((await request(url)).status, 401, url);
  }
  for (const url of ['/coach/song%2D%2Dlabel-partisan', '/coach/song%2D%2Dlabel-partisan?share=1', '/coach/song--label-partisan?partner=youtube-uk']) {
    assert.equal((await request(url)).status, 403, url);
  }
  // Everything that isn't a label's opens as it did.
  for (const url of ['/api/coach?market=au', '/api/coach', '/api/partner-briefing?refresh=1&market=uk', '/weekly-pulse/campaign-briefing', '/weekly-pulse/au/campaign-briefing',
    '/coach/chvrches-chvrches-campaign?share=youtube', '/growth', '/youtube-uk/coach', '/api/label-watch?label=@sumerianrecords&artist=Palaye%20Royale']) {
    assert.equal((await request(url)).headers.get('x-middleware-next'), '1', url);
  }
  const { config } = load('src/middleware.ts');
  const { pathToRegexp } = (() => { try { return require('next/dist/compiled/path-to-regexp'); } catch { return {}; } })();
  if (pathToRegexp) for (const [url, covered] of [['/api/coach', true], ['/api/campaign-notes', true], ['/api/brand-new', true], ['/weekly-pulse/partisan/campaign-briefing', true], ['/api/deep-dive/make', false], ['/api/surf', false], ['/idles', true], ['/idles/cover.jpg', false], ['/_next/static/x.js', false], ['/teams', true], ['/brand-new', true]]) {
    assert.equal(config.matcher.some(m => pathToRegexp(m).test(url)), covered, url);
  }
  const auth = 'Basic ' + Buffer.from('partisan:label-test-only').toString('base64');
  const recognised = await request('/labels/partisan', { authorization: auth });
  assert.equal(recognised.headers.get('x-middleware-next'), '1');
  const cookie = recognised.cookies.get('label_workspace');
  assert.ok(cookie.httpOnly);
  assert.equal((await request('/coach?market=label-partisan', { cookie: 'label_workspace=' + cookie.value })).headers.get('x-middleware-next'), '1');
  // Signed in, a label reaches all of its own and none of anyone else's.
  const as = { cookie: 'label_workspace=' + cookie.value };
  for (const url of ['/api/coach?market=label-partisan', '/weekly-pulse/partisan/campaign-briefing', '/coach/song--label-partisan?market=label-partisan', '/api/campaign-notes?slug=label-partisan:idles'])
    assert.equal((await request(url, as)).headers.get('x-middleware-next'), '1', url);
  process.env.LABEL_PASSWORD_COMMUNITY = 'another-test-only';
  for (const url of ['/api/coach?market=label-community', '/campaigns?market=label-community', '/api/campaign-notes?slug=label-community:x']) assert.equal((await request(url, as)).status, 401, url);

  // The routes check again what they're sent, because an address can't show it.
  const { labelRefused } = load('src/lib/labelAccess.ts');
  const req = headers => new NextRequest('http://local.test/api/coach', { method: 'POST', headers });
  assert.equal((await labelRefused(req(), { markets: ['label-partisan'] })).status, 401);
  assert.equal((await labelRefused(req(), { markets: [undefined], records: ['song--label-partisan'] })).status, 401);
  assert.equal((await labelRefused(req(as), { markets: ['label-partisan'], records: ['song--label-community'] })).status, 401, 'one label can’t touch another’s');
  assert.equal(await labelRefused(req(as), { markets: ['label-partisan'], records: ['song--label-partisan'] }), null);
  assert.equal(await labelRefused(req(), { markets: ['uk', null, undefined], records: ['chvrches-chvrches-campaign'] }), null);
}

Promise.all([checkDirectory(), checkAccess()]).then(() => {
  console.log('PASS: all workspace Labels links, directory filters, access boundaries, and UK-only Watcher split');
}).catch(error => { console.error(error); process.exitCode = 1; });
