import { QaError } from './errors.js';
import {
  resolveSelector,
  substituteParams,
} from './selector.js';
import { GATE_TYPES } from './schema.js';
import { isPlainObject, sortedUnique, toArray } from './util.js';

export { GATE_TYPES };

/** Merge parameter objects left-to-right (later sources win). */
export function mergeParams(...sources) {
  const out = {};
  for (const source of sources) {
    if (!isPlainObject(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      if (value !== undefined) out[key] = value;
    }
  }
  return out;
}

function findRecord(records, id) {
  return records.find((record) => record.id === id) ?? null;
}

/**
 * Resolve a test set using test-set defaults overridden by `paramOverrides`.
 * Deterministic: matched assets are sorted by id.
 */
export function resolveTestSet(testSet, assets, paramOverrides = {}) {
  const params = mergeParams(testSet.params, paramOverrides);
  const result = resolveSelector(assets, testSet.selector ?? {}, params);
  return {
    testSetId: testSet.id,
    name: testSet.name,
    params,
    selector: result.selector,
    description: result.description,
    selectorDigest: result.digest,
    count: result.count,
    ids: result.ids,
    assets: result.assets,
  };
}

function resolveTarget(target, store, planParams, cliParams) {
  const paramSources = [planParams];
  if (isPlainObject(target) && isPlainObject(target.params)) paramSources.push(target.params);
  paramSources.push(cliParams);
  const params = mergeParams(...paramSources);

  if (typeof target === 'string') {
    const testSetId = String(substituteParams(target, params));
    const testSet = findRecord(store.testSets, testSetId);
    if (!testSet) {
      throw new QaError(`Unknown test set "${testSetId}"`, { code: 'unknown-test-set' });
    }
    const resolved = resolveTestSet(testSet, store.assets, params);
    return {
      kind: 'test_set',
      ref: testSetId,
      params: resolved.params,
      description: resolved.description,
      ids: resolved.ids,
      count: resolved.count,
      digest: resolved.selectorDigest,
    };
  }

  if (isPlainObject(target)) {
    if (typeof target.test_set === 'string') {
      const testSetId = String(substituteParams(target.test_set, params));
      const testSet = findRecord(store.testSets, testSetId);
      if (!testSet) {
        throw new QaError(`Unknown test set "${testSetId}"`, { code: 'unknown-test-set' });
      }
      const resolved = resolveTestSet(testSet, store.assets, params);
      return {
        kind: 'test_set',
        ref: testSetId,
        params: resolved.params,
        description: resolved.description,
        ids: resolved.ids,
        count: resolved.count,
        digest: resolved.selectorDigest,
      };
    }
    if (isPlainObject(target.selector)) {
      const result = resolveSelector(store.assets, target.selector, params);
      return {
        kind: 'selector',
        ref: 'inline',
        params,
        description: result.description,
        selector: result.selector,
        ids: result.ids,
        count: result.count,
        digest: result.digest,
      };
    }
  }

  throw new QaError('Invalid target: expected a test set id, { test_set }, or { selector }', {
    code: 'invalid-target',
  });
}

export function evaluateGates(gates, resolvedAssets, store) {
  const list = Array.isArray(gates) ? gates : [];
  return list.map((gate) => {
    const type = gate?.type;
    const value = gate?.value;
    switch (type) {
      case 'min_asset_count': {
        const minimum = Number(value);
        const passed = Number.isFinite(minimum) && resolvedAssets.length >= minimum;
        return { type, value, passed, detail: `${resolvedAssets.length} resolved assets (minimum ${value})` };
      }
      case 'max_asset_count': {
        const maximum = Number(value);
        const passed = Number.isFinite(maximum) && resolvedAssets.length <= maximum;
        return { type, value, passed, detail: `${resolvedAssets.length} resolved assets (maximum ${value})` };
      }
      case 'require_asset': {
        const passed = resolvedAssets.some((asset) => asset.id === value);
        return {
          type,
          value,
          passed,
          detail: passed ? `asset "${value}" is included` : `asset "${value}" is missing from the resolution`,
        };
      }
      case 'require_risk_coverage': {
        const required = toArray(value);
        const present = new Set(resolvedAssets.map((asset) => asset.risk_level));
        const missing = required.filter((level) => !present.has(level));
        return {
          type,
          value,
          passed: required.length > 0 && missing.length === 0,
          detail:
            missing.length === 0
              ? `risk coverage satisfied: ${required.join(', ')}`
              : `missing risk levels: ${missing.join(', ')}`,
        };
      }
      case 'require_evidence': {
        if (value === false) return { type, value, passed: true, detail: 'evidence not required' };
        const evidenceAssets = new Set(store.evidence.map((item) => item.asset_id));
        const missing = resolvedAssets.filter((asset) => !evidenceAssets.has(asset.id)).map((asset) => asset.id);
        return {
          type,
          value: true,
          passed: missing.length === 0,
          detail:
            missing.length === 0
              ? 'every resolved asset has evidence'
              : `missing evidence for: ${missing.join(', ')}`,
        };
      }
      default:
        return { type: type ?? '(missing)', value, passed: false, detail: `unknown gate type "${type}"` };
    }
  });
}

/**
 * Resolve a test plan into a deterministic set of assets plus gate results.
 * Parameter precedence: test-set defaults < plan.params < target.params < cli params.
 */
export function resolvePlan(plan, store, options = {}) {
  const cliParams = isPlainObject(options.params) ? options.params : {};
  const planParams = isPlainObject(plan.params) ? plan.params : {};
  const rawTargets = Array.isArray(plan.targets) ? plan.targets : [];
  const targets = [];
  const errors = [];

  rawTargets.forEach((target, index) => {
    try {
      const resolved = resolveTarget(target, store, planParams, cliParams);
      targets.push({ index, ...resolved });
    } catch (error) {
      const isTestSet =
        typeof target === 'string' || (isPlainObject(target) && typeof target.test_set === 'string');
      const ref =
        typeof target === 'string'
          ? target
          : isPlainObject(target) && typeof target.test_set === 'string'
            ? target.test_set
            : 'inline';
      const kind = isTestSet ? 'test_set' : 'selector';
      targets.push({ index, kind, ref, params: {}, ids: [], count: 0, error: error.message });
      errors.push({ index, kind, ref, message: error.message, code: error.code ?? 'target-error' });
    }
  });

  const ids = sortedUnique(targets.flatMap((target) => target.ids ?? []));
  const assets = ids.map((id) => findRecord(store.assets, id)).filter(Boolean);
  const gates = evaluateGates(plan.gates, assets, store);
  return {
    planId: plan.id,
    name: plan.name,
    risk_level: plan.risk_level ?? null,
    params: mergeParams(planParams, cliParams),
    targets: targets.map((target) => ({ ...target, assets: undefined })),
    ids,
    count: ids.length,
    assets,
    gates,
    errors,
    ok: errors.length === 0 && gates.every((gate) => gate.passed),
  };
}
