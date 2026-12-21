import fs from 'node:fs';
import path from 'node:path';
import { QaError } from './errors.js';
import { resolvePlan, resolveTestSet } from './resolve.js';
import { ID_PATTERN, SCHEMA_VERSION } from './schema.js';
import {
  byId,
  canonicalStringify,
  ensureDir,
  isPlainObject,
  readJson,
  sha256Hex,
  writeJson,
} from './util.js';

const DIGESTED_COLLECTIONS = ['assets', 'testSets', 'testPlans', 'testRuns', 'evidence'];

/** Deterministic digest of the entire QA dataset (key-order independent). */
export function computeDataDigest(store) {
  const payload = {};
  for (const key of DIGESTED_COLLECTIONS) {
    payload[key] = [...(store[key] ?? [])].sort(byId);
  }
  return `sha256:${sha256Hex(canonicalStringify(payload))}`;
}

export function buildResolvedTestSets(store) {
  const out = {};
  for (const testSet of [...store.testSets].sort(byId)) {
    try {
      const resolved = resolveTestSet(testSet, store.assets, {});
      out[testSet.id] = {
        ids: resolved.ids,
        count: resolved.count,
        selector_digest: resolved.selectorDigest,
        error: null,
      };
    } catch (error) {
      out[testSet.id] = { ids: [], count: 0, selector_digest: null, error: error.message };
    }
  }
  return out;
}

export function buildResolvedPlans(store) {
  const out = {};
  for (const plan of [...store.testPlans].sort(byId)) {
    try {
      const resolved = resolvePlan(plan, store, {});
      out[plan.id] = {
        ids: resolved.ids,
        count: resolved.count,
        ok: resolved.ok,
        gates: resolved.gates.map((gate) => ({ type: gate.type, passed: gate.passed })),
        errors: resolved.errors.map((error) => error.message),
      };
    } catch (error) {
      out[plan.id] = { ids: [], count: 0, ok: false, gates: [], errors: [error.message] };
    }
  }
  return out;
}

function snapshotAssets(store) {
  return [...store.assets]
    .sort(byId)
    .map((asset) => ({
      id: asset.id,
      asset_type: asset.asset_type,
      lifecycle_status: asset.lifecycle_status,
      maturity_level: asset.maturity_level,
      risk_level: asset.risk_level,
      related_component: asset.related_component,
      tags: [...(Array.isArray(asset.tags) ? asset.tags : [])].sort(),
    }));
}

export function buildSnapshot(store, options = {}) {
  const dataDigest = computeDataDigest(store);
  const hex = dataDigest.slice('sha256:'.length);
  const id = options.id !== undefined ? String(options.id) : `snap-${hex.slice(0, 12)}`;
  if (!ID_PATTERN.test(id)) {
    throw new QaError(`Invalid snapshot id "${id}"`, { code: 'invalid-snapshot-id' });
  }
  return {
    id,
    schema_version: store.config?.schema_version ?? SCHEMA_VERSION,
    created_at: options.createdAt ?? new Date().toISOString(),
    data_digest: dataDigest,
    counts: {
      assets: store.assets.length,
      test_sets: store.testSets.length,
      test_plans: store.testPlans.length,
      test_runs: store.testRuns.length,
      evidence: store.evidence.length,
    },
    assets: snapshotAssets(store),
    resolved_test_sets: buildResolvedTestSets(store),
    resolved_plans: buildResolvedPlans(store),
  };
}

function diffMapKeys(stored, expected) {
  const keys = new Set([...Object.keys(stored ?? {}), ...Object.keys(expected ?? {})]);
  return [...keys]
    .sort()
    .filter((key) => canonicalStringify(stored?.[key]) !== canonicalStringify(expected?.[key]));
}

/**
 * Check that a snapshot still reproduces from the current dataset.
 * Reproducibility means: same data digest AND same resolved test sets/plans.
 */
export function verifySnapshot(snapshot, store) {
  if (!isPlainObject(snapshot)) {
    return {
      ok: false,
      expectedDigest: computeDataDigest(store),
      issues: [{ code: 'snapshot-invalid', message: 'Snapshot must be a JSON object' }],
    };
  }
  const expectedDigest = computeDataDigest(store);
  const issues = [];
  if (snapshot.data_digest !== expectedDigest) {
    issues.push({
      code: 'snapshot-digest-mismatch',
      message: `Snapshot data_digest is ${snapshot.data_digest ?? '(missing)'} but current data hashes to ${expectedDigest}`,
      expected: expectedDigest,
      actual: snapshot.data_digest ?? null,
    });
  }
  const storedTestSets = isPlainObject(snapshot.resolved_test_sets) ? snapshot.resolved_test_sets : {};
  const storedPlans = isPlainObject(snapshot.resolved_plans) ? snapshot.resolved_plans : {};
  const expectedTestSets = buildResolvedTestSets(store);
  const expectedPlans = buildResolvedPlans(store);

  const testSetDrift = diffMapKeys(storedTestSets, expectedTestSets);
  if (testSetDrift.length) {
    issues.push({
      code: 'snapshot-test-set-drift',
      message: `Resolved test sets differ from snapshot for: ${testSetDrift.join(', ')}`,
      details: testSetDrift,
    });
  }
  const planDrift = diffMapKeys(storedPlans, expectedPlans);
  if (planDrift.length) {
    issues.push({
      code: 'snapshot-plan-drift',
      message: `Resolved plans differ from snapshot for: ${planDrift.join(', ')}`,
      details: planDrift,
    });
  }
  const storedAssets = Array.isArray(snapshot.assets) ? snapshot.assets : [];
  if (canonicalStringify(storedAssets) !== canonicalStringify(snapshotAssets(store))) {
    issues.push({
      code: 'snapshot-asset-drift',
      message: 'Snapshot asset index differs from the current asset records',
    });
  }
  return { ok: issues.length === 0, expectedDigest, issues };
}

export function snapshotFilePath(dataDir, snapshotId) {
  return path.join(dataDir, 'snapshots', `${snapshotId}.json`);
}

/**
 * Create (or confirm) a snapshot file. Re-running against unchanged data is
 * idempotent: the existing snapshot is kept and `written` is false.
 */
export function createSnapshot(store, dataDir, options = {}) {
  let createdAt = options.createdAt;
  if (createdAt === undefined) {
    // Keep snapshot ordering monotonic even if the machine clock lags behind
    // an existing snapshot (e.g. sample data with fixed timestamps).
    const newest = store.snapshots.reduce(
      (max, snapshot) => Math.max(max, Date.parse(snapshot.created_at ?? '') || 0),
      0,
    );
    createdAt = new Date(Math.max(Date.now(), newest + 1000)).toISOString();
  }
  const snapshot = buildSnapshot(store, { ...options, createdAt });
  const file = snapshotFilePath(dataDir, snapshot.id);
  if (fs.existsSync(file)) {
    try {
      const existing = readJson(file);
      if (isPlainObject(existing) && existing.data_digest === snapshot.data_digest) {
        return { snapshot: existing, file, written: false };
      }
    } catch {
      // fall through and overwrite the unreadable file
    }
  }
  ensureDir(path.dirname(file));
  writeJson(file, snapshot);
  return { snapshot, file, written: true };
}

export function latestSnapshot(snapshots) {
  return (
    [...snapshots].sort((a, b) => {
      const timeDiff = (Date.parse(a.created_at ?? '') || 0) - (Date.parse(b.created_at ?? '') || 0);
      return timeDiff || String(a.id).localeCompare(String(b.id));
    })[snapshots.length - 1] ?? null
  );
}
