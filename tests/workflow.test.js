'use strict';
// The GitHub check (.github/workflows/check.yml): when it runs, what it runs, and that it can never publish.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/check.yml'), 'utf8');
const code = yml.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n'); // ignore comments
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

test('runs on every pull request and on pushes to main (plus manual runs)', () => {
  const on = code.slice(code.indexOf('\non:'), code.indexOf('\npermissions:'));
  assert.match(on, /\n {2}pull_request:\s*\n/);
  assert.match(on, /\n {2}push:\s*\n {4}branches: \[main\]/);
  assert.match(on, /\n {2}workflow_dispatch:/);
});

test('runs the data check, the translation check and the unit tests — the same commands as locally', () => {
  const runs = [...code.matchAll(/run: (.+)/g)].map((m) => m[1].trim());
  assert.deepEqual(runs, ['npm run check:data', 'npm run i18n:check', 'npm test']);
  for (const r of runs) { const name = r.replace(/^npm (run )?/, ''); assert.ok(pkg.scripts[name], `package.json has a "${name}" script`); }
  assert.match(code, /node-version: 22/);
  assert.equal(pkg.engines.node, '>=20');
});

test('only checks: read-only permissions, no secrets, no deployment, no installs from the internet', () => {
  assert.match(code, /permissions:\s*\n\s+contents: read/);
  assert.doesNotMatch(code, /secrets\.|deploy|pages|contents: write|npm (ci|install)|git push/i);
  assert.match(code, /jobs:\s*\n\s+check:\s*\n\s+name: check/, 'stable job name "check", for optional required status checks');
});

test('MAINTENANCE.md explains the safe pull-request workflow and that the check does not stop direct commits to main', () => {
  const guide = fs.readFileSync(path.join(ROOT, 'MAINTENANCE.md'), 'utf8');
  assert.match(guide, /\*\*Create a new branch for this commit and start a pull request\*\*/);
  assert.match(guide, /pages build and deployment/);
  assert.match(guide, /does \*\*not\*\* stop a direct commit to `main` from being published/);
  assert.match(guide, /Require status checks to pass/);
});
