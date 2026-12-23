/**
 * Runs every Coach test: `npm test`.
 *
 * A failure listed in known-failures.json is reported but does not stop a release.
 * Any other failure does. Keep that list shrinking: never add to it to get a change out.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const known = JSON.parse(fs.readFileSync('scripts/known-failures.json', 'utf8'));
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.posix.join(dir, entry.name)) : [path.posix.join(dir, entry.name)]);

// landing.test.ts is loaded by scripts/test-coach-landing.cjs, so it is not run twice.
const files = [
  ...fs.readdirSync('scripts').filter(name => /^test-(?!all|hook).*\.(cjs|ts)$/.test(name)).map(name => `scripts/${name}`),
  ...walk('src').filter(file => /(\.test|\.regression)\.ts$/.test(file) && !file.endsWith('coach/__tests__/landing.test.ts')),
].sort();

// Tests get no secrets: on Vercel the real database and API keys are in the environment.
const env = { PATH: process.env.PATH, HOME: process.env.HOME, TZ: 'UTC' };

const failures = [];
for (const file of files) {
  // Ask for TAP output by name: the default format differs between Node versions.
  const run = spawnSync(process.execPath, ['--test-reporter=tap', '-r', './scripts/test-hook.cjs', file],
    { env, encoding: 'utf8', timeout: 120_000 });
  if (run.status === 0) continue;
  const output = `${run.stdout}\n${run.stderr}`;
  const names = [
    ...[...output.matchAll(/^not ok \d+ - (.+)$/gm)].map(match => match[1]),
    ...[...output.matchAll(/^\s*FAIL ([^:\n]+)/gm)].map(match => match[1]),
  ];
  for (const test of names.length ? names : ['(whole file)']) failures.push({ file, test, output });
}

const same = (a, b) => a.file === b.file && a.test === b.test;
const fresh = failures.filter(failure => !known.some(item => same(item, failure)));
const fixed = known.filter(item => !failures.some(failure => same(item, failure)));

console.log(`${files.length} test files run. ${fresh.length} new failures, ${known.length - fixed.length} known.`);
for (const item of fixed) console.log(`  Now passing, remove from known-failures.json: ${item.file} > ${item.test}`);
for (const failure of fresh) console.log(`\nNEW FAILURE: ${failure.file} > ${failure.test}`);
for (const output of new Set(fresh.map(failure => failure.output))) console.log(`\n${output.trim().slice(-4000)}`);
console.log(fresh.length ? '\nNot safe to ship.' : 'Safe to ship.');
process.exit(fresh.length ? 1 : 0);
