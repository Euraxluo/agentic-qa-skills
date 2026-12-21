import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGates, mergeParams, resolvePlan, resolveTestSet } from '../src/lib/resolve.js';

function makeStore() {
  const assets = [
    {
      id: 'asset-a1',
      asset_type: 'api',
      tags: ['regression', 'smoke'],
      lifecycle_status: 'active',
      maturity_level: 'stable',
      related_component: 'c1',
      risk_level: 'high',
      provenance: { source: 'incident' },
    },
    {
      id: 'asset-a2',
      asset_type: 'api',
      tags: ['regression'],
      lifecycle_status: 'active',
      maturity_level: 'developing',
      related_component: 'c1',
      risk_level: 'critical',
      provenance: { source: 'manual' },
    },
    {
      id: 'asset-a3',
      asset_type: 'ui-flow',
      tags: ['smoke', 'regression'],
      lifecycle_status: 'proposed',
      maturity_level: 'experimental',
      related_component: 'c2',
      risk_level: 'low',
      provenance: { source: 'automation' },
    },
  ];
  const testSets = [
    {
      id: 'ts-reg',
      name: 'Regression by component',
      selector: {
        all: [{ related_component: '{{component}}' }, { tags: ['regression'] }],
      },
      params: { component: 'c1' },
    },
    {
      id: 'ts-tags',
      name: 'Tags intersection',
      selector: { all: [{ tags: '{{required}}' }] },
      params: { required: ['smoke'] },
    },
    {
      id: 'ts-nodefault',
      name: 'Requires plan param',
      selector: { related_component: '{{component}}' },
    },
  ];
  const evidence = [{ id: 'ev-1', run_id: 'run-1', asset_id: 'asset-a1', kind: 'log' }];
  return { assets, testSets, testPlans: [], testRuns: [], evidence };
}

test('resolveTestSet uses test set defaults and applies overrides', () => {
  const store = makeStore();
  const testSet = store.testSets[0];
  assert.deepEqual(resolveTestSet(testSet, store.assets, {}).ids, ['asset-a1', 'asset-a2']);
  assert.deepEqual(resolveTestSet(testSet, store.assets, { component: 'c2' }).ids, ['asset-a3']);

  const tagSet = store.testSets[1];
  assert.deepEqual(resolveTestSet(tagSet, store.assets, {}).ids, ['asset-a1', 'asset-a3']);
  assert.deepEqual(
    resolveTestSet(tagSet, store.assets, { required: ['smoke', 'regression'] }).ids,
    ['asset-a1', 'asset-a3'],
  );
  assert.deepEqual(
    resolveTestSet(tagSet, store.assets, { required: ['smoke', 'regression', 'missing'] }).ids,
    [],
  );
});

test('mergeParams later sources win and ignores non-objects', () => {
  assert.deepEqual(mergeParams({ a: 1, b: 2 }, null, { b: 3, c: 4 }, undefined), {
    a: 1,
    b: 3,
    c: 4,
  });
  assert.deepEqual(mergeParams(), {});
});

test('resolvePlan unions targets, sorts ids and respects parameter precedence', () => {
  const store = makeStore();
  const plan = {
    id: 'plan-1',
    name: 'Plan one',
    params: { component: 'c1' },
    targets: [
      { test_set: 'ts-reg' },
      { test_set: 'ts-reg', params: { component: 'c2' } },
      { selector: { all: [{ related_component: '{{component}}' }, { lifecycle_status: 'active' }] } },
    ],
    gates: [{ type: 'min_asset_count', value: 2 }],
  };
  const resolved = resolvePlan(plan, store, {});
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.ids, ['asset-a1', 'asset-a2', 'asset-a3']);
  assert.equal(resolved.targets[0].count, 2);
  assert.equal(resolved.targets[1].count, 1);
  assert.equal(resolved.targets[2].count, 2);
  assert.equal(resolved.targets[2].kind, 'selector');

  const withCliParam = resolvePlan(plan, store, { params: { component: 'c2' } });
  assert.equal(withCliParam.targets[1].params.component, 'c2');
  assert.deepEqual(withCliParam.ids, ['asset-a3']);
  assert.equal(withCliParam.ok, false);
  assert.equal(withCliParam.errors.length, 0);
  assert.equal(withCliParam.gates[0].passed, false);
});

test('resolvePlan reports target errors without throwing', () => {
  const store = makeStore();
  const plan = {
    id: 'plan-broken',
    name: 'Broken plan',
    targets: [
      { test_set: 'ts-missing' },
      'ts-nodefault',
      { test_set: 'ts-reg' },
    ],
  };
  const resolved = resolvePlan(plan, store, {});
  assert.equal(resolved.ok, false);
  assert.equal(resolved.errors.length, 2);
  assert.match(resolved.errors[0].message, /Unknown test set "ts-missing"/);
  assert.match(resolved.errors[1].message, /Missing selector parameter "component"/);
  assert.deepEqual(resolved.ids, ['asset-a1', 'asset-a2']);
  assert.equal(resolved.targets[1].error.includes('component'), true);
});

test('CLI params can supply a parameter that a test set does not default', () => {
  const store = makeStore();
  const plan = { id: 'plan-p', name: 'Param plan', targets: ['ts-nodefault'] };
  const resolved = resolvePlan(plan, store, { params: { component: 'c2' } });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.ids, ['asset-a3']);
});

test('gates evaluate every supported type and reject unknown types', () => {
  const store = makeStore();
  const assets = [store.assets[0], store.assets[1]];
  const gates = evaluateGates(
    [
      { type: 'min_asset_count', value: 2 },
      { type: 'min_asset_count', value: 3 },
      { type: 'max_asset_count', value: 2 },
      { type: 'require_asset', value: 'asset-a1' },
      { type: 'require_asset', value: 'asset-a3' },
      { type: 'require_risk_coverage', value: ['critical', 'high'] },
      { type: 'require_risk_coverage', value: ['critical', 'low'] },
      { type: 'require_evidence', value: true },
      { type: 'require_evidence', value: false },
      { type: 'made_up_gate', value: 1 },
    ],
    assets,
    store,
  );
  assert.deepEqual(
    gates.map((gate) => gate.passed),
    [true, false, true, true, false, true, false, false, true, false],
  );
  assert.match(gates[7].detail, /missing evidence for: asset-a2/);
  assert.match(gates[9].detail, /unknown gate type/);
});
