import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'qa.js');

function runQa(args, cwd) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(prefix = 'qa-cli-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('help and version flags work, unknown commands fail with a clear message', () => {
  const cwd = tempDir();
  const help = runQa(['--help'], cwd);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);
  assert.match(help.stdout, /plans resolve/);
  assert.match(help.stdout, /serve/);

  const version = runQa(['--version'], cwd);
  assert.equal(version.status, 0);
  assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+$/);

  const unknown = runQa(['frobnicate'], cwd);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown command "frobnicate"/);
});

test('init scaffolds qa-data, refuses to overwrite without --force and reports JSON', () => {
  const cwd = tempDir();
  const first = runQa(['init', '--json'], cwd);
  assert.equal(first.status, 0, first.stderr);
  const payload = JSON.parse(first.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.project, path.basename(cwd));
  assert.deepEqual(payload.counts, {
    assets: 16,
    test_sets: 5,
    test_plans: 4,
    test_runs: 5,
    evidence: 20,
    snapshots: 1,
  });
  assert.equal(payload.files_written.length, 52);
  assert.ok(fs.existsSync(path.join(cwd, 'qa-data', 'config.json')));
  assert.ok(fs.existsSync(path.join(cwd, 'qa-data', 'assets', 'asset-auth-login-api.json')));
  assert.ok(fs.existsSync(path.join(cwd, 'qa-data', 'snapshots', `${payload.snapshot.id}.json`)));

  const second = runQa(['init'], cwd);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /Refusing to scaffold/);

  const forced = runQa(['init', '--force', '--project', 'custom-project', '--json'], cwd);
  assert.equal(forced.status, 0, forced.stderr);
  const forcedPayload = JSON.parse(forced.stdout);
  assert.equal(forcedPayload.project, 'custom-project');
  const config = JSON.parse(fs.readFileSync(path.join(cwd, 'qa-data', 'config.json'), 'utf8'));
  assert.equal(config.project, 'custom-project');
});

test('validate, summary, assets and plans commands work against scaffolded data', () => {
  const cwd = tempDir();
  assert.equal(runQa(['init'], cwd).status, 0);

  const validate = runQa(['validate', '--json'], cwd);
  assert.equal(validate.status, 0, validate.stderr);
  const report = JSON.parse(validate.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.checked.assets, 16);
  assert.equal(report.checked.snapshots, 1);
  assert.ok(report.warnings.some((warning) => warning.code === 'skills-dir-missing'));

  const validateHuman = runQa(['validate'], cwd);
  assert.equal(validateHuman.status, 0);
  assert.match(validateHuman.stdout, /Validation passed/);

  const summary = runQa(['summary', '--json'], cwd);
  assert.equal(summary.status, 0);
  const summaryPayload = JSON.parse(summary.stdout);
  assert.equal(summaryPayload.totals.assets, 16);
  assert.equal(summaryPayload.risk.high_risk_uncovered, 2);
  assert.equal(summaryPayload.coverage.overall_percent, 50);

  const summaryHuman = runQa(['summary'], cwd);
  assert.equal(summaryHuman.status, 0);
  assert.match(summaryHuman.stdout, /High-risk uncovered: 2 of 8/);
  assert.match(summaryHuman.stdout, /plan-auth-release: 8 assets/);

  const assetsByTag = runQa(['assets', 'list', '--tag', 'smoke', '--json'], cwd);
  assert.equal(assetsByTag.status, 0);
  assert.equal(JSON.parse(assetsByTag.stdout).count, 4);

  const assetsMultiTag = runQa(['assets', 'list', '--tag', 'auth', '--risk', 'critical', '--json'], cwd);
  const multiPayload = JSON.parse(assetsMultiTag.stdout);
  assert.equal(multiPayload.count, 1);
  assert.equal(multiPayload.items[0].id, 'asset-auth-mfa-challenge');

  const assetsHuman = runQa(['assets', 'list', '--component', 'payments-api'], cwd);
  assert.equal(assetsHuman.status, 0);
  assert.match(assetsHuman.stdout, /asset-payments-refund-ledger/);
  assert.match(assetsHuman.stdout, /2 of 16 assets/);

  const assetsBadSub = runQa(['assets', 'show'], cwd);
  assert.equal(assetsBadSub.status, 1);
});

test('plans resolve supports params, --all, --strict and error exits', () => {
  const cwd = tempDir();
  assert.equal(runQa(['init'], cwd).status, 0);

  const list = runQa(['plans', 'list', '--json'], cwd);
  assert.equal(list.status, 0);
  assert.equal(JSON.parse(list.stdout).count, 4);

  const resolved = runQa(['plans', 'resolve', 'plan-auth-release', '--json'], cwd);
  assert.equal(resolved.status, 0, resolved.stderr);
  const auth = JSON.parse(resolved.stdout);
  assert.equal(auth.planId, 'plan-auth-release');
  assert.equal(auth.count, 8);
  assert.equal(auth.ok, true);
  assert.equal(auth.gates.length, 3);

  const overridden = runQa(
    ['plans', 'resolve', 'plan-checkout-hotfix', '--param', 'component=checkout-web', '--json'],
    cwd,
  );
  assert.equal(overridden.status, 0);
  const hotfix = JSON.parse(overridden.stdout);
  assert.equal(hotfix.count, 4);
  assert.equal(hotfix.params.component, 'checkout-web');

  const all = runQa(['plans', 'resolve', '--all', '--strict', '--json'], cwd);
  assert.equal(all.status, 0, all.stderr);
  const allPayload = JSON.parse(all.stdout);
  assert.equal(allPayload.count, 4);
  assert.ok(allPayload.results.every((result) => result.ok));

  const human = runQa(['plans', 'resolve', 'plan-payments-canary'], cwd);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Plan plan-payments-canary/);
  assert.match(human.stdout, /result: OK/);

  const unknownPlan = runQa(['plans', 'resolve', 'plan-does-not-exist'], cwd);
  assert.equal(unknownPlan.status, 1);
  assert.match(unknownPlan.stderr, /Unknown plan "plan-does-not-exist"/);

  const missingId = runQa(['plans', 'resolve'], cwd);
  assert.equal(missingId.status, 1);
  assert.match(missingId.stderr, /Usage: qa plans resolve/);

  const badParam = runQa(['plans', 'resolve', 'plan-auth-release', '--param', 'broken'], cwd);
  assert.equal(badParam.status, 1);
  assert.match(badParam.stderr, /Invalid --param/);
});

test('snapshot commands create, verify, list and detect drift', () => {
  const cwd = tempDir();
  const init = runQa(['init', '--json'], cwd);
  assert.equal(init.status, 0);
  const initPayload = JSON.parse(init.stdout);

  const list = runQa(['snapshot', 'list', '--json'], cwd);
  assert.equal(list.status, 0);
  const listPayload = JSON.parse(list.stdout);
  assert.equal(listPayload.count, 1);
  assert.equal(listPayload.items[0].id, initPayload.snapshot.id);
  assert.equal(listPayload.items[0].reproducible, true);

  const verify = runQa(['snapshot', 'verify', '--json'], cwd);
  assert.equal(verify.status, 0);
  assert.equal(JSON.parse(verify.stdout).ok, true);

  // No-op create should be idempotent.
  const noop = runQa(['snapshot', 'create', '--json'], cwd);
  assert.equal(noop.status, 0);
  const noopPayload = JSON.parse(noop.stdout);
  assert.equal(noopPayload.written, false);
  assert.equal(noopPayload.snapshot.id, initPayload.snapshot.id);

  // Mutate an asset: validation and snapshot verification should fail.
  const assetPath = path.join(cwd, 'qa-data', 'assets', 'asset-checkout-cart-totals.json');
  const asset = JSON.parse(fs.readFileSync(assetPath, 'utf8'));
  asset.risk_level = 'low';
  fs.writeFileSync(assetPath, `${JSON.stringify(asset, null, 2)}\n`);

  const staleVerify = runQa(['snapshot', 'verify', '--json'], cwd);
  assert.equal(staleVerify.status, 1);
  const stalePayload = JSON.parse(staleVerify.stdout);
  assert.equal(stalePayload.ok, false);
  assert.ok(stalePayload.results[0].issues.some((issue) => issue.code === 'snapshot-digest-mismatch'));

  const staleValidate = runQa(['validate', '--json'], cwd);
  assert.equal(staleValidate.status, 1);
  assert.ok(
    JSON.parse(staleValidate.stdout).errors.some((error) => error.code === 'snapshot-digest-mismatch'),
  );

  // New snapshot restores a clean validation; old snapshot becomes historical.
  const created = runQa(['snapshot', 'create', '--json'], cwd);
  assert.equal(created.status, 0);
  const createdPayload = JSON.parse(created.stdout);
  assert.equal(createdPayload.written, true);
  assert.notEqual(createdPayload.snapshot.id, initPayload.snapshot.id);

  const secondCreate = runQa(['snapshot', 'create', '--json'], cwd);
  assert.equal(JSON.parse(secondCreate.stdout).written, false);

  const freshVerify = runQa(['snapshot', 'verify', '--json'], cwd);
  assert.equal(freshVerify.status, 0);

  const freshValidate = runQa(['validate', '--json'], cwd);
  assert.equal(freshValidate.status, 0, freshValidate.stdout);
  const freshReport = JSON.parse(freshValidate.stdout);
  assert.equal(freshReport.ok, true);
  assert.ok(freshReport.warnings.some((warning) => warning.code === 'snapshot-historical-drift'));

  const show = runQa(['snapshot', 'show', '--json'], cwd);
  assert.equal(show.status, 0);
  assert.equal(JSON.parse(show.stdout).id, createdPayload.snapshot.id);

  const verifyAll = runQa(['snapshot', 'verify', '--all', '--json'], cwd);
  assert.equal(verifyAll.status, 1);
});

test('commands fail cleanly when qa-data is missing', () => {
  const cwd = tempDir();
  const validate = runQa(['validate', '--json'], cwd);
  assert.equal(validate.status, 1);
  const report = JSON.parse(validate.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.errors[0].code, 'data-dir-missing');

  const summary = runQa(['summary'], cwd);
  assert.equal(summary.status, 1);
  assert.match(summary.stderr, /QA data directory not found/);

  const assets = runQa(['assets', 'list'], cwd);
  assert.equal(assets.status, 1);
});
