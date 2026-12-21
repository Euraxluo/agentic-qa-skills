import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStore } from '../src/lib/store.js';
import { computeSummary } from '../src/lib/summary.js';
import { validateStore } from '../src/lib/validate.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('repository qa-data validates cleanly with skills and reproducible snapshot', () => {
  const store = loadStore(path.join(ROOT, 'qa-data'));
  assert.equal(store.exists, true);
  const report = validateStore(store, {
    includeSkills: true,
    skillsDir: path.join(ROOT, 'skills'),
  });
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.checked.assets, 16);
  assert.equal(report.checked.test_sets, 5);
  assert.equal(report.checked.test_plans, 4);
  assert.equal(report.checked.test_runs, 5);
  assert.equal(report.checked.evidence, 20);
  assert.equal(report.checked.snapshots, 1);
  assert.equal(report.checked.skills, 9);
  assert.deepEqual(report.snapshot.stale, []);

  const summary = computeSummary(store);
  assert.equal(summary.project, 'agentic-qa-skills');
  assert.equal(summary.snapshots.latest.reproducible, true);
  assert.equal(summary.coverage.overall_percent, 50);
  assert.equal(summary.risk.high_risk_uncovered, 2);
  assert.equal(summary.validation.ok, true);
  assert.equal(summary.validation.errors, 0);
});

test('repository metadata and required files are present', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'agentic-qa-skills');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.bin.qa, './bin/qa.js');
  assert.match(pkg.engines.node, />=20/);
  assert.equal(pkg.scripts.test, 'node --test test/');
  assert.equal(pkg.dependencies, undefined);

  for (const file of [
    'README.md',
    'ARCHITECTURE.md',
    'CONTRIBUTING.md',
    'LICENSE',
    '.gitignore',
    'bin/qa.js',
    'src/index.js',
    'dashboard/index.html',
    'dashboard/styles.css',
    'dashboard/app.js',
    'skills/README.md',
    '.github/workflows/ci.yml',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `missing ${file}`);
  }

  const skillDirs = fs
    .readdirSync(path.join(ROOT, 'skills'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(skillDirs, [
    'qa-asset-governance',
    'qa-dashboard',
    'qa-exploratory-testing',
    'qa-failure-intelligence',
    'qa-requirement-intelligence',
    'qa-scenario-engineering',
    'qa-test-automation',
    'qa-test-design',
    'qa-test-intelligence',
  ]);
});
