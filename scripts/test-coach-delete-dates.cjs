const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function load(file, req = require) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports:{}};
  new Function('require','module','exports',code)(req,mod,mod.exports);
  return mod.exports;
}
(async () => {
  const planEngine = load('src/lib/planEngine.ts');
  const {parseTimeline, generatePlan} = planEngine;
  const events = parseTimeline('18 December 2026 - Single release\n15 January 2027 - Album release\n2027-02-12 - Music video\n2027-02-31 - Invalid date');
  assert.deepEqual(events.map(e=>e.dateISO), ['2026-12-18','2027-01-15','2027-02-12']);
  const {parseBriefingDate,daysUntilBriefingDate} = load('src/lib/briefingDates.ts');
  const now = new Date('2026-11-09T12:00:00Z');
  assert.equal(parseBriefingDate('15 Jan 2027',now).getFullYear(),2027);
  assert.equal(daysUntilBriefingDate('15 Jan 2027',now),67);
  assert.equal(daysUntilBriefingDate('15 Jan 2026',now),-298);
  assert.equal(daysUntilBriefingDate(null,now),null);
  assert.equal(daysUntilBriefingDate('invalid',now),null);
  const data = new Map([
    ['plan:digga-new-album',{slug:'digga-new-album'}],
    ['plan:keep',{slug:'keep'}],
    ['plans:index',[{slug:'digga-new-album'},{slug:'keep'}]],
  ]);
  process.env.KV_REST_API_URL='https://test.invalid'; process.env.KV_REST_API_TOKEN='test';
  class Redis {
    async get(k) { return data.get(k); }
    async set(k, v) { data.set(k, v); }
    async del(k) { data.delete(k); }
    multi() {
      const writes = new Map();
      return {
        set(k, v) { writes.set(k, v); return this; },
        async exec() { for (const [k, v] of writes) data.set(k, v); },
      };
    }
  }
  const repair = load('src/lib/coach/repairVaccinesSchedule.ts', n => n === '../planEngine' ? planEngine : require(n));
  const { deletePlan, listPlans, loadPlan, savePlan, updateSavedPlan, PlanStorageUnavailable } = load('src/lib/planStore.ts', n => {
    if (n === '@upstash/redis') return { Redis };
    if (n === './coach/repairVaccinesSchedule') return repair;
    return require(n);
  });
  await deletePlan('digga-new-album');
  assert.equal(await loadPlan('digga-new-album'),null);
  assert.deepEqual((await listPlans()).map(p=>p.slug),['keep']);
  assert.deepEqual(await loadPlan('keep'),{slug:'keep'});
  const slug = 'test-creation';
  const initial = '2027-01-15 - Single: New Song\n19 Feb - Album release';
  const generated = generatePlan(initial, 'Test Artist');
  generated.events[0].videoId = 'known-video';
  await savePlan(slug, 'Test Artist', generated, null, initial, 'au', '2026-11-09');
  assert.equal((await loadPlan(slug)).plan.events[1].dateISO, '2027-02-19');
  const edited = initial + '\n2027-03-02 - artist presale';
  await savePlan(slug, 'Test Artist', generatePlan(edited, 'Test Artist'), null, edited);
  assert.equal((await loadPlan(slug)).market, 'au');
  assert.equal((await loadPlan(slug)).plan.events[0].videoId, 'known-video');
  const saved = await loadPlan(slug);
  assert.equal(saved.trackingStartDate, '2026-11-09');
  const changedStart = await updateSavedPlan(slug, { trackingStartDate: '2026-11-13' });
  assert.equal(changedStart.trackingStartDate, '2026-11-13');
  assert.deepEqual(changedStart.plan, saved.plan);
  assert.equal(changedStart.createdAt, saved.createdAt);
  const clearedStart = await updateSavedPlan(slug, { trackingStartDate: null });
  assert.equal(clearedStart.trackingStartDate, null);
  assert.deepEqual(clearedStart.plan, saved.plan);
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  await assert.rejects(savePlan('failed', 'Test Artist', generated, null, initial), PlanStorageUnavailable);
  assert.equal(data.has('plan:failed'), false);
  console.log('PASS: explicit 2027 dates, ISO timeline dates, invalid dates, deletion, creation, edit metadata and failed save');
})().catch(e=>{console.error(e);process.exit(1)});
