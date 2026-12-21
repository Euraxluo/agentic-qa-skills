import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { materializeStarterData } from '../src/lib/fixtures.js';
import { createSnapshot, verifySnapshot } from '../src/lib/snapshot.js';
import { loadStore } from '../src/lib/store.js';
import { validateStore } from '../src/lib/validate.js';
import { readJson, writeJson } from '../src/lib/util.js';

function tempProject(prefix = 'qa-validate-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dataDir = path.join(root, 'qa-data');
  materializeStarterData(dataDir, { project: 'validate-test' });
  return { root, dataDir };
}

function editJson(filePath, mutate) {
  const record = readJson(filePath);
  mutate(record);
  writeJson(filePath, record);
}

function errorCodes(report) {
  return report.errors.map((error) => error.code);
}

function warningCodes(report) {
  return report.warnings.map((warning) => warning.code);
}

test('starter dataset validates clean and is snapshot-reproducible', () => {
  const { dataDir } = tempProject();
  const store = loadStore(dataDir);
  const report = validateStore(store);
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.checked.assets, 16);
  assert.equal(report.checked.skills, 0);
  assert.deepEqual(report.snapshot.stale, []);

  const snapshot = store.snapshots[0];
  const verification = verifySnapshot(snapshot, store);
  assert.equal(verification.ok, true);
  assert.equal(verification.expectedDigest, snapshot.data_digest);
  assert.match(snapshot.data_digest, /^sha256:[0-9a-f]{64}$/);
});

test('validation errors are reported for a missing data directory', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-missing-'));
  const store = loadStore(path.join(root, 'qa-data'));
  const report = validateStore(store);
  assert.equal(report.ok, false);
  assert.equal(report.errors[0].code, 'data-dir-missing');
});

test('mutating an asset invalidates the latest snapshot; a fresh snapshot restores validation', () => {
  const { dataDir } = tempProject();
  const assetFile = path.join(dataDir, 'assets', 'asset-checkout-cart-totals.json');
  editJson(assetFile, (asset) => {
    asset.risk_level = 'low';
  });

  let store = loadStore(dataDir);
  let report = validateStore(store);
  assert.equal(report.ok, false);
  const codes = errorCodes(report);
  assert.ok(codes.includes('snapshot-digest-mismatch'), codes.join(','));
  assert.ok(codes.includes('snapshot-test-set-drift'), codes.join(','));
  assert.ok(codes.includes('snapshot-asset-drift'), codes.join(','));
  assert.ok(report.snapshot.stale.length === 1);

  const verification = verifySnapshot(store.snapshots[0], store);
  assert.equal(verification.ok, false);
  assert.ok(verification.issues.some((issue) => issue.code === 'snapshot-digest-mismatch'));

  const created = createSnapshot(store, dataDir);
  assert.equal(created.written, true);
  assert.notEqual(created.snapshot.id, store.snapshots[0].id);

  store = loadStore(dataDir);
  report = validateStore(store);
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  assert.equal(store.snapshots.length, 2);
  assert.ok(warningCodes(report).includes('snapshot-historical-drift'));
  assert.ok(verifySnapshot(created.snapshot, store).ok);
});

test('asset schema violations report required, enum, pattern and array errors', () => {
  const { dataDir } = tempProject();
  const assetFile = path.join(dataDir, 'assets', 'asset-auth-login-api.json');
  editJson(assetFile, (asset) => {
    delete asset.name;
    asset.asset_type = 'integration';
    asset.risk_level = 'urgent';
    asset.lifecycle_status = 'live';
    asset.maturity_level = 'mature';
    asset.tags = [];
    asset.provenance = { source: 'guesswork', created_at: 'yesterday' };
    asset.unknown_field = true;
    asset.links = { issues: 'not-an-array' };
  });

  const store = loadStore(dataDir);
  const report = validateStore(store);
  const errors = report.errors.filter((error) => error.path.startsWith('assets/asset-auth-login-api.json'));
  const codes = new Set(errors.map((error) => error.code));
  for (const code of [
    'schema-required',
    'schema-enum',
    'schema-min-items',
    'schema-format',
    'schema-type',
  ]) {
    assert.ok(codes.has(code), `expected ${code}, got ${[...codes].join(',')}`);
  }
  assert.ok(errors.some((error) => error.path === 'assets/asset-auth-login-api.json.asset_type'));
  assert.ok(
    errors.some((error) => error.path === 'assets/asset-auth-login-api.json.provenance.source'),
  );
  assert.ok(report.warnings.some((warning) => warning.code === 'schema-unknown-field'));
});

test('malformed JSON, duplicate ids and file-name mismatches are surfaced', () => {
  const { dataDir } = tempProject();
  fs.writeFileSync(path.join(dataDir, 'assets', 'broken.json'), '{ this is not json');
  const original = readJson(path.join(dataDir, 'assets', 'asset-auth-login-api.json'));
  writeJson(path.join(dataDir, 'assets', 'asset-auth-login-api-copy.json'), original);

  const store = loadStore(dataDir);
  const report = validateStore(store);
  assert.equal(report.ok, false);
  assert.ok(
    report.errors.some(
      (error) => error.code === 'json-parse' && error.path === 'assets/broken.json',
    ),
  );
  assert.ok(
    report.errors.some(
      (error) => error.code === 'duplicate-id' && error.path.startsWith('assets/'),
    ),
  );
  assert.ok(
    report.warnings.some(
      (warning) =>
        warning.code === 'file-name-mismatch' &&
        warning.path === 'assets/asset-auth-login-api-copy.json',
    ),
  );
});

test('cross-entity relationship errors are reported with precise paths', () => {
  const { dataDir } = tempProject();
  editJson(path.join(dataDir, 'test-runs', 'run-2026-12-16-01.json'), (run) => {
    run.results[0].asset_id = 'asset-ghost';
  });
  editJson(path.join(dataDir, 'evidence', 'ev-2026-12-15-01-auth-login-api-report.json'), (evidence) => {
    evidence.run_id = 'run-ghost';
  });
  editJson(path.join(dataDir, 'test-plans', 'plan-auth-release.json'), (plan) => {
    plan.targets[0] = 'ts-ghost';
  });
  editJson(path.join(dataDir, 'test-sets', 'ts-smoke.json'), (testSet) => {
    testSet.selector = { all: [{ component: 'auth-service' }] };
  });

  const store = loadStore(dataDir);
  const report = validateStore(store);
  assert.equal(report.ok, false);
  const errors = report.errors;
  assert.ok(
    errors.some(
      (error) =>
        error.code === 'missing-reference' &&
        error.path === 'test-runs/run-2026-12-16-01.json.results[0].asset_id',
    ),
  );
  assert.ok(
    errors.some(
      (error) =>
        error.code === 'missing-reference' &&
        error.path === 'evidence/ev-2026-12-15-01-auth-login-api-report.json.run_id',
    ),
  );
  assert.ok(
    errors.some(
      (error) =>
        error.code === 'plan-target-invalid' &&
        error.path === 'test-plans/plan-auth-release.json.targets[0]',
    ),
  );
  assert.ok(
    errors.some(
      (error) =>
        error.code === 'selector-invalid' && error.path === 'test-sets/ts-smoke.json.selector',
    ),
  );
});

test('unresolved selector params are errors; params supplied by plans are deferred warnings', () => {
  // 1) A test set param that nobody declares or supplies.
  const first = tempProject();
  editJson(path.join(first.dataDir, 'test-sets', 'ts-smoke.json'), (testSet) => {
    testSet.selector = { all: [{ related_component: '{{who}}' }] };
  });
  let report = validateStore(loadStore(first.dataDir));
  assert.ok(
    report.errors.some(
      (error) => error.code === 'unresolved-param' && error.path === 'test-sets/ts-smoke.json.selector',
    ),
  );

  // 2) A param supplied only by a plan is valid data, with a deferred warning.
  const second = tempProject();
  editJson(path.join(second.dataDir, 'test-sets', 'ts-component-regression.json'), (testSet) => {
    delete testSet.params;
  });
  let store = loadStore(second.dataDir);
  createSnapshot(store, second.dataDir);
  store = loadStore(second.dataDir);
  report = validateStore(store);
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  assert.ok(warningCodes(report).includes('test-set-deferred-param'));
});

test('unsatisfied plan gates are warnings, not data errors', () => {
  const { dataDir } = tempProject();
  editJson(path.join(dataDir, 'test-plans', 'plan-full-regression.json'), (plan) => {
    plan.gates[0].value = 999;
  });
  let store = loadStore(dataDir);
  createSnapshot(store, dataDir);
  store = loadStore(dataDir);
  const report = validateStore(store);
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  const gateWarning = report.warnings.find((warning) => warning.code === 'plan-gate-unsatisfied');
  assert.ok(gateWarning);
  assert.match(gateWarning.path, /plan-full-regression\.json\.gates\[0\]/);
});

test('run status contradictions and evidence mismatches are validated', () => {
  const { dataDir } = tempProject();
  editJson(path.join(dataDir, 'test-runs', 'run-2026-12-16-01.json'), (run) => {
    run.results[0].status = 'failed';
  });
  editJson(path.join(dataDir, 'evidence', 'ev-2026-12-15-01-auth-login-api-report.json'), (evidence) => {
    evidence.asset_id = 'asset-auth-mfa-challenge';
  });
  editJson(path.join(dataDir, 'config.json'), (config) => {
    config.schema_version = 99;
    delete config.project;
  });

  const store = loadStore(dataDir);
  const report = validateStore(store);
  const codes = errorCodes(report);
  assert.ok(codes.includes('run-status-mismatch'));
  assert.ok(codes.includes('evidence-mismatch'));
  assert.ok(codes.includes('schema-version'));
  assert.ok(
    report.errors.some(
      (error) => error.code === 'schema-required' && error.path === 'config.json.project',
    ),
  );
});
