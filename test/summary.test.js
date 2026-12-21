import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { materializeStarterData } from '../src/lib/fixtures.js';
import { loadStore } from '../src/lib/store.js';
import { computeLatestResults, computeSummary } from '../src/lib/summary.js';

function starterStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-summary-'));
  const dataDir = path.join(root, 'qa-data');
  materializeStarterData(dataDir, { project: 'agentic-qa-skills' });
  return loadStore(dataDir);
}

test('summary totals, risk and lifecycle distributions match the starter dataset', () => {
  const summary = computeSummary(starterStore());
  assert.equal(summary.project, 'agentic-qa-skills');
  assert.equal(summary.dashboard.title, 'Agentic QA Dashboard');
  assert.deepEqual(summary.totals, {
    assets: 16,
    test_sets: 5,
    test_plans: 4,
    test_runs: 5,
    evidence: 20,
    snapshots: 1,
  });
  assert.equal(summary.assets.total, 16);
  assert.equal(summary.assets.active, 13);
  assert.equal(summary.assets.proposed, 2);
  assert.equal(summary.assets.deprecated, 1);
  assert.equal(summary.assets.archived, 0);
  assert.deepEqual(summary.assets.byRisk, { low: 3, medium: 5, high: 5, critical: 3 });
  assert.equal(summary.assets.byLifecycle.active, 13);
  assert.equal(summary.assets.byComponent['checkout-web'], 5);
  assert.equal(summary.assets.byType.contract, 2);
});

test('coverage is computed from the latest result per asset', () => {
  const store = starterStore();
  const summary = computeSummary(store);
  assert.deepEqual(
    {
      tracked: summary.coverage.tracked_assets,
      executed: summary.coverage.executed_assets,
      passing: summary.coverage.passing_assets,
      notExecuted: summary.coverage.not_executed_assets,
      overall: summary.coverage.overall_percent,
      executedPercent: summary.coverage.executed_percent,
      passRate: summary.coverage.pass_rate_percent,
    },
    {
      tracked: 16,
      executed: 10,
      passing: 8,
      notExecuted: 6,
      overall: 50,
      executedPercent: 62.5,
      passRate: 80,
    },
  );

  const latest = computeLatestResults(store);
  assert.equal(latest.get('asset-auth-mfa-challenge').status, 'passed');
  assert.equal(latest.get('asset-auth-mfa-challenge').run_id, 'run-2026-12-18-01');
  assert.equal(latest.get('asset-auth-login-api').run_id, 'run-2026-12-19-01');
  assert.equal(latest.get('asset-payments-refund-ledger').status, 'failed');
  assert.equal(latest.has('asset-checkout-promo-codes'), false);

  const authComponent = summary.coverage.by_component.find((item) => item.component === 'auth-service');
  assert.deepEqual(authComponent, {
    component: 'auth-service',
    total: 4,
    executed: 4,
    passing: 4,
    percent: 100,
  });
  const payments = summary.coverage.by_component.find((item) => item.component === 'payments-api');
  assert.equal(payments.passing, 0);
  assert.equal(payments.percent, 0);
});

test('high-risk uncovered assets and recent failures are identified correctly', () => {
  const summary = computeSummary(starterStore());
  assert.equal(summary.risk.high_risk_total, 8);
  assert.equal(summary.risk.high_risk_uncovered, 2);
  assert.deepEqual(
    summary.risk.uncovered.map((asset) => [asset.id, asset.risk_level, asset.latest_status]),
    [
      ['asset-payments-refund-ledger', 'critical', 'failed'],
      ['asset-payments-webhook-retry', 'high', 'flaky'],
    ],
  );

  assert.equal(summary.failures.total, 3);
  assert.equal(summary.failures.open, 2);
  assert.equal(summary.failures.items.length, 3);
  const refund = summary.failures.items.find((item) => item.asset_id === 'asset-payments-refund-ledger');
  assert.equal(refund.is_latest, true);
  assert.equal(refund.status, 'failed');
  assert.equal(refund.run_id, 'run-2026-12-17-01');
  assert.equal(refund.evidence.length, 2);
  const mfa = summary.failures.items.find((item) => item.asset_id === 'asset-auth-mfa-challenge');
  assert.equal(mfa.is_latest, false);
  assert.equal(mfa.latest_status, 'passed');
  assert.equal(mfa.latest_run_id, 'run-2026-12-18-01');
});

test('run summary exposes latest run, status distribution and pass rate', () => {
  const summary = computeSummary(starterStore());
  assert.equal(summary.runs.total, 5);
  assert.deepEqual(summary.runs.by_status, {
    passed: 2,
    failed: 2,
    running: 1,
    blocked: 0,
    cancelled: 0,
  });
  assert.equal(summary.runs.pass_rate_percent, 50);
  assert.equal(summary.runs.latest.id, 'run-2026-12-19-01');
  assert.equal(summary.runs.latest.status, 'running');
  assert.equal(summary.runs.latest.plan_id, 'plan-full-regression');
  assert.equal(summary.runs.latest.result_total, 2);
  assert.equal(summary.runs.latest.result_counts.passed, 2);
  assert.equal(summary.runs.recent.length, 5);
  assert.equal(summary.runs.recent[0].id, 'run-2026-12-19-01');
});

test('dynamic test sets and plans resolve to the expected asset counts', () => {
  const summary = computeSummary(starterStore());
  const setCounts = Object.fromEntries(
    summary.test_sets.items.map((item) => [item.id, item.ok ? item.count : `error:${item.error}`]),
  );
  assert.deepEqual(setCounts, {
    'ts-component-regression': 2,
    'ts-dynamic-tagged': 2,
    'ts-high-risk-production': 6,
    'ts-incident-regressions': 3,
    'ts-smoke': 4,
  });
  assert.ok(summary.test_sets.items.every((item) => item.ok));
  const smoke = summary.test_sets.items.find((item) => item.id === 'ts-smoke');
  assert.equal(smoke.selector_description, 'tags=[smoke] & lifecycle_status=active');

  const planCounts = Object.fromEntries(
    summary.plans.items.map((item) => [item.id, { count: item.count, ok: item.ok }]),
  );
  assert.deepEqual(planCounts, {
    'plan-auth-release': { count: 8, ok: true },
    'plan-checkout-hotfix': { count: 4, ok: true },
    'plan-full-regression': { count: 10, ok: true },
    'plan-payments-canary': { count: 3, ok: true },
  });
  const authPlan = summary.plans.items.find((item) => item.id === 'plan-auth-release');
  assert.deepEqual(
    authPlan.gates.map((gate) => [gate.type, gate.passed]),
    [
      ['min_asset_count', true],
      ['require_risk_coverage', true],
      ['require_evidence', true],
    ],
  );
  assert.equal(authPlan.targets.length, 3);
});

test('summary reports snapshot reproducibility and validation status', () => {
  const summary = computeSummary(starterStore());
  assert.equal(summary.snapshots.total, 1);
  assert.equal(summary.snapshots.latest.reproducible, true);
  assert.equal(summary.snapshots.latest.id, summary.snapshots.latest.id);
  assert.equal(summary.snapshots.current_digest, summary.snapshots.latest.data_digest);
  assert.deepEqual(summary.validation, { ok: true, errors: 0, warnings: 0 });
});

test('summary is deterministic for identical data', () => {
  const first = computeSummary(starterStore());
  const second = computeSummary(starterStore());
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});
