import { resolvePlan, resolveTestSet } from './resolve.js';
import {
  ASSET_TYPES,
  LIFECYCLE_STATUSES,
  MATURITY_LEVELS,
  RESULT_STATUSES,
  RISK_LEVELS,
  RUN_STATUSES,
  SCHEMA_VERSION,
} from './schema.js';
import { describeSelector } from './selector.js';
import { computeDataDigest, latestSnapshot, verifySnapshot } from './snapshot.js';
import { byId, compareIsoDate, percent, sortedUnique } from './util.js';
import { validateStore } from './validate.js';

const RISK_SEVERITY = { critical: 0, high: 1, medium: 2, low: 3 };

export function compareRuns(a, b) {
  const diff = compareIsoDate(a.started_at, b.started_at);
  return diff || String(a.id).localeCompare(String(b.id));
}

export function countBy(items, keyFn, keys = []) {
  const out = {};
  for (const key of keys) out[key] = 0;
  for (const item of items) {
    const key = keyFn(item) ?? 'unknown';
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/** Latest result per asset (by run started_at, then run id). */
export function computeLatestResults(store) {
  const map = new Map();
  for (const run of [...store.testRuns].sort(compareRuns)) {
    const results = Array.isArray(run.results) ? run.results : [];
    for (const result of results) {
      if (!result || typeof result.asset_id !== 'string') continue;
      map.set(result.asset_id, {
        status: result.status,
        run_id: run.id,
        run_status: run.status,
        run_started_at: run.started_at ?? null,
        run_finished_at: run.finished_at ?? null,
        duration_ms: result.duration_ms ?? null,
        evidence: Array.isArray(result.evidence) ? result.evidence : [],
      });
    }
  }
  return map;
}

function serializeRun(run) {
  const results = (Array.isArray(run.results) ? run.results : []).filter(Boolean);
  return {
    id: run.id,
    name: run.name ?? null,
    plan_id: run.plan_id ?? null,
    test_set_id: run.test_set_id ?? null,
    status: run.status ?? 'unknown',
    environment: run.environment ?? null,
    commit: run.commit ?? null,
    triggered_by: run.triggered_by ?? null,
    started_at: run.started_at ?? null,
    finished_at: run.finished_at ?? null,
    notes: run.notes ?? null,
    result_total: results.length,
    result_counts: countBy(results, (result) => result.status, RESULT_STATUSES),
  };
}

/**
 * Every failing, flaky or blocked result, newest run first. `is_latest` marks a
 * record that is still the latest result for its asset (i.e. still open).
 */
export function collectFailures(store, latestByAsset = computeLatestResults(store)) {
  const failureItems = [];
  for (const run of [...store.testRuns].sort(compareRuns).reverse()) {
    const results = Array.isArray(run.results) ? run.results : [];
    for (const result of results) {
      if (!result || !['failed', 'flaky', 'blocked'].includes(result.status)) continue;
      const asset = store.assets.find((item) => item.id === result.asset_id) ?? null;
      const latest = latestByAsset.get(result.asset_id) ?? null;
      failureItems.push({
        run_id: run.id,
        run_name: run.name ?? null,
        run_status: run.status ?? null,
        run_started_at: run.started_at ?? null,
        run_environment: run.environment ?? null,
        asset_id: result.asset_id,
        asset_name: asset?.name ?? '(unknown asset)',
        related_component: asset?.related_component ?? null,
        risk_level: asset?.risk_level ?? null,
        status: result.status,
        duration_ms: result.duration_ms ?? null,
        evidence: Array.isArray(result.evidence) ? result.evidence : [],
        latest_status: latest?.status ?? null,
        latest_run_id: latest?.run_id ?? null,
        is_latest: Boolean(latest && latest.run_id === run.id && latest.status === result.status),
      });
    }
  }
  return failureItems;
}

function summarizeTestSets(store) {
  return [...store.testSets].sort(byId).map((testSet) => {
    const base = {
      id: testSet.id,
      name: testSet.name,
      description: testSet.description ?? null,
      selector_description: describeSelector(testSet.selector),
      params: testSet.params ?? {},
      tags: testSet.tags ?? [],
      owner: testSet.owner ?? null,
    };
    try {
      const resolved = resolveTestSet(testSet, store.assets, {});
      return {
        ...base,
        selector_description: resolved.description,
        ok: true,
        count: resolved.count,
        ids: resolved.ids,
        digest: resolved.selectorDigest,
        error: null,
      };
    } catch (error) {
      return { ...base, ok: false, count: 0, ids: [], digest: null, error: error.message };
    }
  });
}

function summarizePlans(store) {
  return [...store.testPlans].sort(byId).map((plan) => {
    const base = {
      id: plan.id,
      name: plan.name,
      objective: plan.objective ?? null,
      risk_level: plan.risk_level ?? null,
      owner: plan.owner ?? null,
    };
    try {
      const resolved = resolvePlan(plan, store, {});
      return {
        ...base,
        ok: resolved.ok,
        count: resolved.count,
        ids: resolved.ids,
        params: resolved.params,
        gates: resolved.gates,
        targets: resolved.targets.map((target) => ({
          index: target.index,
          kind: target.kind,
          ref: target.ref,
          count: target.count,
          ids: target.ids,
          description: target.description ?? null,
          error: target.error ?? null,
        })),
        errors: resolved.errors,
      };
    } catch (error) {
      return {
        ...base,
        ok: false,
        count: 0,
        ids: [],
        params: plan.params ?? {},
        gates: [],
        targets: [],
        errors: [{ message: error.message }],
      };
    }
  });
}

/**
 * Compute the QA health summary consumed by `qa summary` and the dashboard.
 * Pure function of the store: no timestamps or randomness inside.
 */
export function computeSummary(store) {
  const validation = validateStore(store, {});
  const runsAsc = [...store.testRuns].sort(compareRuns);
  const runsDesc = [...runsAsc].reverse();
  const latestByAsset = computeLatestResults(store);
  const trackedAssets = store.assets.filter((asset) => asset.lifecycle_status !== 'archived');

  const byComponent = countBy(store.assets, (asset) => asset.related_component);
  const sortedByComponent = Object.fromEntries(
    Object.entries(byComponent).sort(([a], [b]) => a.localeCompare(b)),
  );

  const assetsSummary = {
    total: store.assets.length,
    active: store.assets.filter((asset) => asset.lifecycle_status === 'active').length,
    proposed: store.assets.filter((asset) => asset.lifecycle_status === 'proposed').length,
    deprecated: store.assets.filter((asset) => asset.lifecycle_status === 'deprecated').length,
    archived: store.assets.filter((asset) => asset.lifecycle_status === 'archived').length,
    byType: countBy(store.assets, (asset) => asset.asset_type, ASSET_TYPES),
    byLifecycle: countBy(store.assets, (asset) => asset.lifecycle_status, LIFECYCLE_STATUSES),
    byMaturity: countBy(store.assets, (asset) => asset.maturity_level, MATURITY_LEVELS),
    byRisk: countBy(store.assets, (asset) => asset.risk_level, RISK_LEVELS),
    byComponent: sortedByComponent,
  };

  const executed = trackedAssets.filter((asset) => latestByAsset.has(asset.id));
  const passing = trackedAssets.filter((asset) => latestByAsset.get(asset.id)?.status === 'passed');
  const coverage = {
    tracked_assets: trackedAssets.length,
    executed_assets: executed.length,
    passing_assets: passing.length,
    not_executed_assets: trackedAssets.length - executed.length,
    overall_percent: percent(passing.length, trackedAssets.length),
    executed_percent: percent(executed.length, trackedAssets.length),
    pass_rate_percent: percent(passing.length, executed.length),
    by_component: sortedUnique(trackedAssets.map((asset) => asset.related_component)).map((component) => {
      const list = trackedAssets.filter((asset) => asset.related_component === component);
      const executedCount = list.filter((asset) => latestByAsset.has(asset.id)).length;
      const passingCount = list.filter((asset) => latestByAsset.get(asset.id)?.status === 'passed').length;
      return {
        component,
        total: list.length,
        executed: executedCount,
        passing: passingCount,
        percent: percent(passingCount, list.length),
      };
    }),
  };

  const highRiskAssets = trackedAssets.filter(
    (asset) => asset.risk_level === 'critical' || asset.risk_level === 'high',
  );
  const uncovered = highRiskAssets
    .filter((asset) => latestByAsset.get(asset.id)?.status !== 'passed')
    .map((asset) => {
      const latest = latestByAsset.get(asset.id) ?? null;
      return {
        id: asset.id,
        name: asset.name,
        risk_level: asset.risk_level,
        related_component: asset.related_component,
        lifecycle_status: asset.lifecycle_status,
        latest_status: latest?.status ?? 'not_executed',
        latest_run_id: latest?.run_id ?? null,
      };
    })
    .sort(
      (a, b) =>
        (RISK_SEVERITY[a.risk_level] ?? 9) - (RISK_SEVERITY[b.risk_level] ?? 9) ||
        a.id.localeCompare(b.id),
    );
  const risk = {
    distribution: assetsSummary.byRisk,
    high_risk_total: highRiskAssets.length,
    high_risk_uncovered: uncovered.length,
    uncovered,
  };

  const runStatusCounts = countBy(store.testRuns, (run) => run.status, RUN_STATUSES);
  const completedRuns =
    (runStatusCounts.passed ?? 0) +
    (runStatusCounts.failed ?? 0) +
    (runStatusCounts.blocked ?? 0) +
    (runStatusCounts.cancelled ?? 0);
  const latestRun = runsAsc.length ? runsAsc[runsAsc.length - 1] : null;
  const runs = {
    total: store.testRuns.length,
    by_status: runStatusCounts,
    pass_rate_percent: percent(runStatusCounts.passed ?? 0, completedRuns),
    latest: latestRun ? serializeRun(latestRun) : null,
    recent: runsDesc.slice(0, 5).map(serializeRun),
  };

  const failureItems = collectFailures(store, latestByAsset);
  const failures = {
    total: failureItems.length,
    open: failureItems.filter((item) => item.is_latest).length,
    items: failureItems.slice(0, 20),
  };

  const testSetItems = summarizeTestSets(store);
  const planItems = summarizePlans(store);

  const latestSnap = latestSnapshot(store.snapshots);
  let latestSnapshotInfo = null;
  if (latestSnap) {
    const verification = verifySnapshot(latestSnap, store);
    latestSnapshotInfo = {
      id: latestSnap.id,
      created_at: latestSnap.created_at ?? null,
      data_digest: latestSnap.data_digest ?? null,
      reproducible: verification.ok,
      issue_count: verification.issues.length,
    };
  }
  const snapshots = {
    total: store.snapshots.length,
    latest: latestSnapshotInfo,
    current_digest: computeDataDigest(store),
  };

  return {
    project: store.config?.project ?? null,
    description: store.config?.description ?? null,
    dashboard: store.config?.dashboard ?? null,
    schema_version: store.config?.schema_version ?? SCHEMA_VERSION,
    totals: {
      assets: store.assets.length,
      test_sets: store.testSets.length,
      test_plans: store.testPlans.length,
      test_runs: store.testRuns.length,
      evidence: store.evidence.length,
      snapshots: store.snapshots.length,
    },
    assets: assetsSummary,
    coverage,
    risk,
    runs,
    failures,
    test_sets: { total: testSetItems.length, items: testSetItems },
    plans: { total: planItems.length, items: planItems },
    snapshots,
    validation: {
      ok: validation.ok,
      errors: validation.errors.length,
      warnings: validation.warnings.length,
    },
  };
}
