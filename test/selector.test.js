import test from 'node:test';
import assert from 'node:assert/strict';
import { SelectorError } from '../src/lib/errors.js';
import {
  collectPlaceholderNames,
  describeSelector,
  normalizeSelector,
  resolveSelector,
  substituteParams,
} from '../src/lib/selector.js';

const assets = [
  {
    id: 'asset-a-critical-auth',
    asset_type: 'api',
    tags: ['auth', 'smoke', 'regression'],
    lifecycle_status: 'active',
    maturity_level: 'stable',
    related_component: 'auth-service',
    risk_level: 'critical',
    owner: 'identity-team',
    provenance: { source: 'incident', reference: 'INC-1' },
  },
  {
    id: 'asset-b-high-checkout',
    asset_type: 'ui-flow',
    tags: ['checkout', 'smoke'],
    lifecycle_status: 'active',
    maturity_level: 'developing',
    related_component: 'checkout-web',
    risk_level: 'high',
    owner: 'checkout-team',
    provenance: { source: 'manual', reference: 'REQ-2' },
  },
  {
    id: 'asset-c-low-legacy',
    asset_type: 'unit',
    tags: ['legacy'],
    lifecycle_status: 'deprecated',
    maturity_level: 'stable',
    related_component: 'checkout-web',
    risk_level: 'low',
    owner: 'checkout-team',
    provenance: { source: 'migration' },
  },
  {
    id: 'asset-d-medium-search',
    asset_type: 'performance',
    tags: ['search', 'regression'],
    lifecycle_status: 'active',
    maturity_level: 'experimental',
    related_component: 'search-service',
    risk_level: 'medium',
    owner: 'discovery-team',
    provenance: { source: 'automation', reference: 'PERF-1' },
  },
];

test('top-level criterion fields are shorthand for all[]', () => {
  const shorthand = resolveSelector(assets, { tags: ['smoke'], lifecycle_status: 'active' });
  const explicit = resolveSelector(assets, {
    all: [{ tags: ['smoke'] }, { lifecycle_status: 'active' }],
  });
  assert.deepEqual(shorthand.ids, ['asset-a-critical-auth', 'asset-b-high-checkout']);
  assert.deepEqual(shorthand.ids, explicit.ids);
  assert.equal(shorthand.digest, explicit.digest);
});

test('all / any / none combine deterministically', () => {
  const result = resolveSelector(assets, {
    all: [{ lifecycle_status: 'active' }],
    any: [{ risk_level: 'critical' }, { risk_level: 'medium' }],
    none: [{ tags: ['smoke'] }],
  });
  assert.deepEqual(result.ids, ['asset-d-medium-search']);
  assert.equal(result.count, 1);

  const withoutNone = resolveSelector(assets, {
    all: [{ lifecycle_status: 'active' }],
    any: [{ risk_level: 'critical' }, { risk_level: 'medium' }],
  });
  assert.deepEqual(withoutNone.ids, ['asset-a-critical-auth', 'asset-d-medium-search']);
});

test('tags requires every tag, tags_any requires at least one', () => {
  assert.deepEqual(
    resolveSelector(assets, { tags: ['smoke', 'regression'] }).ids,
    ['asset-a-critical-auth'],
  );
  assert.deepEqual(resolveSelector(assets, { tags_any: ['legacy', 'search'] }).ids, [
    'asset-c-low-legacy',
    'asset-d-medium-search',
  ]);
});

test('criterion fields support scalar and any-of arrays', () => {
  assert.deepEqual(resolveSelector(assets, { asset_type: ['ui-flow', 'performance'] }).ids, [
    'asset-b-high-checkout',
    'asset-d-medium-search',
  ]);
  assert.deepEqual(resolveSelector(assets, { lifecycle_status: ['proposed', 'deprecated'] }).ids, [
    'asset-c-low-legacy',
  ]);
  assert.deepEqual(resolveSelector(assets, { maturity_level: 'experimental' }).ids, [
    'asset-d-medium-search',
  ]);
  assert.deepEqual(resolveSelector(assets, { related_component: ['search-service'] }).ids, [
    'asset-d-medium-search',
  ]);
  assert.deepEqual(resolveSelector(assets, { risk_level: ['high', 'low'] }).ids, [
    'asset-b-high-checkout',
    'asset-c-low-legacy',
  ]);
  assert.deepEqual(resolveSelector(assets, { owner: 'checkout-team' }).ids, [
    'asset-b-high-checkout',
    'asset-c-low-legacy',
  ]);
  assert.deepEqual(resolveSelector(assets, { id: ['asset-a-critical-auth'] }).ids, [
    'asset-a-critical-auth',
  ]);
});

test('provenance matches source strings, arrays and nested fields', () => {
  assert.deepEqual(resolveSelector(assets, { provenance: 'incident' }).ids, [
    'asset-a-critical-auth',
  ]);
  assert.deepEqual(resolveSelector(assets, { provenance: ['migration', 'automation'] }).ids, [
    'asset-c-low-legacy',
    'asset-d-medium-search',
  ]);
  assert.deepEqual(resolveSelector(assets, { provenance: { source: 'manual' } }).ids, [
    'asset-b-high-checkout',
  ]);
  assert.deepEqual(resolveSelector(assets, { provenance: { reference: ['REQ-2', 'PERF-1'] } }).ids, [
    'asset-b-high-checkout',
    'asset-d-medium-search',
  ]);
});

test('param substitution supports scalars, arrays, defaults and inline interpolation', () => {
  assert.deepEqual(substituteParams({ tags: '{{requiredTags}}' }, { requiredTags: ['a', 'b'] }), {
    tags: ['a', 'b'],
  });
  assert.deepEqual(substituteParams({ related_component: '{{component}}' }, { component: 'x' }), {
    related_component: 'x',
  });
  assert.equal(substituteParams('{{missing|fallback}}', {}), 'fallback');
  assert.equal(substituteParams('svc-{{name}}', { name: 'auth' }), 'svc-auth');
  assert.deepEqual(substituteParams('{{n}}', { n: 3 }), 3);
  assert.throws(
    () => substituteParams('{{missing}}', {}),
    (error) => error instanceof SelectorError && error.code === 'missing-param' && error.details.param === 'missing',
  );
  assert.throws(
    () => substituteParams('prefix-{{list}}', { list: ['a'] }),
    (error) => error instanceof SelectorError && error.code === 'non-scalar-param',
  );
  assert.deepEqual(collectPlaceholderNames({ all: [{ id: 'asset-{{component}}' }, { tags: '{{tags}}' }] }), new Set(['component', 'tags']));
});

test('resolveSelector applies params and keeps array param typing', () => {
  const result = resolveSelector(
    assets,
    { all: [{ related_component: '{{component}}' }, { tags: '{{requiredTags}}' }] },
    { component: 'checkout-web', requiredTags: ['smoke'] },
  );
  assert.deepEqual(result.ids, ['asset-b-high-checkout']);
  assert.equal(result.description, 'related_component=checkout-web & tags=[smoke]');
});

test('resolution is deterministic regardless of input order or key order', () => {
  const reversed = [...assets].reverse();
  const selectorA = {
    all: [{ tags: ['smoke'] }],
    none: [{ lifecycle_status: 'deprecated' }],
  };
  const selectorB = {
    none: [{ lifecycle_status: 'deprecated' }],
    all: [{ tags: ['smoke'] }],
  };
  const resultA = resolveSelector(assets, selectorA);
  const resultB = resolveSelector(reversed, selectorB);
  assert.deepEqual(resultA.ids, ['asset-a-critical-auth', 'asset-b-high-checkout']);
  assert.deepEqual(resultA.ids, resultB.ids);
  assert.equal(resultA.digest, resultB.digest);
  assert.match(resultA.digest, /^sha256:[0-9a-f]{64}$/);

  const other = resolveSelector(assets, { tags: ['smoke'] });
  assert.notEqual(resultA.digest, other.digest);
});

test('invalid selectors throw SelectorError', () => {
  assert.throws(
    () => resolveSelector(assets, { unknown_key: 'x' }),
    (error) => error instanceof SelectorError && error.code === 'unknown-field',
  );
  assert.throws(
    () => resolveSelector(assets, { tag: ['smoke'] }),
    (error) => error instanceof SelectorError && error.code === 'unknown-field',
  );
  assert.throws(
    () => resolveSelector(assets, { all: [{}] }),
    (error) => error instanceof SelectorError && error.code === 'invalid-criterion',
  );
  assert.throws(
    () => resolveSelector(assets, { tags: [] }),
    (error) => error instanceof SelectorError && error.code === 'invalid-criterion',
  );
  assert.throws(
    () => normalizeSelector('smoke'),
    (error) => error instanceof SelectorError && error.code === 'invalid-selector',
  );
  assert.throws(
    () => resolveSelector(assets, { provenance: { unknown: 'x' } }),
    (error) => error instanceof SelectorError && error.code === 'unknown-field',
  );
});

test('describeSelector summarises groups and tolerates invalid input', () => {
  assert.equal(describeSelector({}), 'all assets');
  const text = describeSelector({
    all: [{ related_component: 'auth-service' }],
    any: [{ risk_level: 'critical' }, { tags: ['smoke'] }],
    none: [{ lifecycle_status: 'deprecated' }],
  });
  assert.match(text, /related_component=auth-service/);
  assert.match(text, /any\(risk_level=critical \| tags=\[smoke\]\)/);
  assert.match(text, /none\(lifecycle_status=deprecated\)/);
  assert.match(describeSelector({ bogus: true }), /^invalid selector:/);
});
