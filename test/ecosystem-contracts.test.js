import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadContracts,
  ecosystemPaths,
  checkSchema,
  checkAssetContract,
  ASSET_TYPES,
} from '../src/lib/ecosystem.js';
import { parseYaml } from '../src/lib/yaml.js';
import {
  loadEnvelopeCorpus,
  validateEnvelopeCorpus,
} from '../src/lib/asset-contracts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'));

function copyEcosystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-eco-'));
  for (const name of ['contracts', 'qa-data']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

test('contract schemas load, agree with the YAML contract reference and cover every asset type', () => {
  const contracts = loadContracts(paths);
  assert.deepEqual(contracts.errors, []);
  assert.equal(contracts.ok, true);
  assert.equal(contracts.contractVersion, '1.0.0');
  assert.deepEqual(contracts.envelopeSchemaVersions, ['1.0.0']);
  assert.deepEqual(Object.keys(contracts.schemas.payloads).sort(), [...ASSET_TYPES].sort());

  const reference = parseYaml(
    fs.readFileSync(path.join(ROOT, 'contracts', 'skill-contract.yaml'), 'utf8'),
  );
  assert.equal(reference.schema, 'skill-contract.schema.json');
  assert.ok(reference.required_top_level.includes('traceability_policy'));
  for (const section of ['identity', 'inputs', 'outputs', 'procedure', 'tools', 'validation', 'evaluation', 'permissions', 'dependencies']) {
    assert.ok(reference.required_nested[section], `YAML contract must document ${section}`);
  }
});

test('YAML contract drift from the skill contract schema is reported', () => {
  const dir = copyEcosystem();
  const referencePath = path.join(dir, 'contracts', 'skill-contract.yaml');
  const text = fs.readFileSync(referencePath, 'utf8');
  fs.writeFileSync(referencePath, text.replace('  - traceability_policy\n', ''));

  const report = loadContracts(ecosystemPaths(dir));
  const drift = report.errors.filter((error) => error.code === 'contract-reference-drift');
  assert.equal(drift.length, 1);
  assert.match(drift[0].message, /required_top_level/);
  assert.match(drift[0].path, /skill-contract\.yaml#required_top_level/);
});

test('a missing contracts directory is an error, not a silent pass', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-eco-empty-'));
  const report = loadContracts(ecosystemPaths(dir));
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => error.code === 'contracts-dir-missing'));
});

test('payload schemas reject unknown enums, missing fields and extra properties', () => {
  const contracts = loadContracts(paths);
  const scenario = contracts.schemas.payloads.scenario;
  const problems = checkSchema(scenario, {
    actor: 'user',
    given: [],
    when: ['x'],
    then: ['y'],
    type: 'not-a-scenario-type',
    risk_level: 'critical',
    surprise: true,
  });
  const joined = problems.join(' | ');
  assert.match(joined, /given: Must contain at least 1 items/);
  assert.match(joined, /type: Must be one of/);
  assert.match(joined, /surprise: Unexpected property/);

  const evidence = contracts.schemas.payloads.evidence;
  const evidenceProblems = checkSchema(evidence, {
    kind: 'log',
    run_id: 'run-1',
    build_id: 'build-1',
    uri: 'artifacts/x.log',
    captured_at: '2026-12-20T08:00:00.000Z',
  }).join(' | ');
  assert.match(evidenceProblems, /commit: Missing required property/);
  assert.match(evidenceProblems, /target: Missing required property/);
});

test('the shipped asset envelope corpus validates against the asset contract', () => {
  const contracts = loadContracts(paths);
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  assert.equal(corpus.exists, true);
  assert.ok(corpus.assets.length >= 12);
  const report = validateEnvelopeCorpus(contracts, corpus);
  assert.deepEqual(report.errors.map((error) => `${error.code} ${error.path} ${error.message}`), []);
  assert.equal(report.ok, true);
  assert.equal(report.counts.total, corpus.assets.length);
});

test('an asset that claims a lifecycle it cannot support is rejected', () => {
  const contracts = loadContracts(paths);
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  const asset = corpus.assets.find((entry) => entry.asset.asset_id === 'scn-mfa-challenge-expired-cannot-verify').asset;
  asset.lifecycle = 'trusted';
  const report = validateEnvelopeCorpus(contracts, corpus);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('lifecycle-unsupported'), codes.join(','));
  assert.ok(codes.some((code) => code === 'lifecycle-unsupported'));
});

test('promotion without bound evidence and review records is refused', () => {
  const contracts = loadContracts(paths);
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  const asset = corpus.assets.find((entry) => entry.asset.asset_id === 'tc-mfa-challenge-expired-api').asset;
  // Drop the review record: a proven asset must not survive on static + runtime alone.
  asset.validation_records = asset.validation_records.filter((record) => record.kind !== 'review');
  const report = validateEnvelopeCorpus(contracts, corpus);
  const messages = report.errors.map((error) => `${error.code}:${error.message}`).join(' | ');
  assert.match(messages, /lifecycle-unsupported/);
  assert.match(messages, /reviewed level is unsupported/);
});

test('a runtime record without run/build/commit/target binding is an error', () => {
  const contracts = loadContracts(paths);
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  const asset = corpus.assets.find((entry) => entry.asset.asset_id === 'tc-mfa-challenge-expired-api').asset;
  const record = asset.validation_records.find((item) => item.kind === 'runtime');
  delete record.runtime.commit;
  const report = validateEnvelopeCorpus(contracts, corpus);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('runtime-record-unbound'), codes.join(','));
  assert.ok(codes.includes('evidence-binding-mismatch'), codes.join(','));
});

test('asset ids must use the prefix of their asset type', () => {
  const contracts = loadContracts(paths);
  const asset = JSON.parse(
    fs.readFileSync(path.join(paths.envelopeDir, 'scn-mfa-challenge-expires-at-boundary.json'), 'utf8'),
  );
  asset.asset_id = 'tc-wrong-prefix';
  const problems = checkAssetContract(contracts, asset).map((item) => item.code);
  assert.ok(problems.includes('asset-id-prefix-mismatch'), problems.join(','));
});
