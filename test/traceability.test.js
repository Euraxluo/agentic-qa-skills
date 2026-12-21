import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import { loadSkillTree } from '../src/lib/skill-bundles.js';
import {
  loadEnvelopeCorpus,
  validateEnvelopeCorpus,
  evaluateTraceability,
  evaluateLifecycle,
  TRACEABILITY_POLICY,
} from '../src/lib/asset-contracts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'));
const contracts = loadContracts(paths);

function loadCorpus(dir) {
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  return {
    contracts: loadContracts(dirPaths),
    corpus: loadEnvelopeCorpus(dirPaths.envelopeDir),
    tree: loadSkillTree(dirPaths),
  };
}

function copyCorpus() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-trace-'));
  for (const name of ['skills', 'contracts', 'registry', 'qa-data']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

const envelopeFile = (dir, id) => path.join(dir, 'qa-data', 'envelope', `${id}.json`);
const readAsset = (dir, id) => JSON.parse(fs.readFileSync(envelopeFile(dir, id), 'utf8'));
const writeAsset = (dir, id, asset) =>
  fs.writeFileSync(envelopeFile(dir, id), JSON.stringify(asset, null, 2));

test('requirement to scenario to test case coverage is complete and fully traced', () => {
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  const report = validateEnvelopeCorpus(contracts, corpus);
  assert.deepEqual(report.errors.map((error) => `${error.code}:${error.path}`), []);

  const traceability = report.traceability;
  assert.equal(traceability.totals.requirements, 1);
  assert.equal(traceability.totals.covered, 1);
  assert.equal(traceability.totals.uncovered, 0);
  assert.equal(traceability.totals.coverage_percent, 100);
  assert.ok(traceability.totals.scenarios >= 3);
  assert.ok(traceability.totals.test_cases >= 2);
  assert.ok(traceability.totals.test_scripts >= 1);

  const requirement = traceability.requirements[0];
  assert.equal(requirement.requirement_id, 'req-mfa-challenge-timeout');
  assert.equal(requirement.covered, true);
  assert.equal(requirement.gap, null);
  // scenarios reach the requirement both directly and through the business rule
  assert.ok(requirement.scenarios.includes('scn-mfa-challenge-verifies-within-window'));
  assert.ok(requirement.scenarios.includes('scn-mfa-challenge-expires-at-boundary'));
  assert.ok(requirement.test_cases.includes('tc-mfa-challenge-expired-api'));

  assert.deepEqual(traceability.orphans.scenarios, []);
  assert.deepEqual(traceability.orphans.test_cases, []);
  assert.deepEqual(traceability.orphans.test_scripts, []);
});

test('a missing covers edge shows up as a coverage gap and an orphan case', () => {
  const dir = copyCorpus();
  const testCase = readAsset(dir, 'tc-mfa-challenge-300s-boundary');
  testCase.relationships = testCase.relationships.filter((item) => item.type !== 'covers');
  writeAsset(dir, 'tc-mfa-challenge-300s-boundary', testCase);

  const { contracts: dirContracts, corpus } = loadCorpus(dir);
  const traceability = evaluateTraceability(corpus.assets.map((entry) => entry.asset));
  assert.deepEqual(traceability.orphans.test_cases, ['tc-mfa-challenge-300s-boundary']);
  const report = validateEnvelopeCorpus(dirContracts, corpus);
  assert.ok(
    report.errors.some((error) => error.code === 'traceability-relationship-missing'),
    report.errors.map((error) => error.code).join(','),
  );
});

test('removing the last covering test case leaves the requirement uncovered', () => {
  const dir = copyCorpus();
  for (const id of ['tc-mfa-challenge-expired-api', 'tc-mfa-challenge-300s-boundary']) {
    const asset = readAsset(dir, id);
    asset.lifecycle = 'deprecated';
    asset.relationships = asset.relationships.filter((item) => item.type !== 'covers');
    writeAsset(dir, id, asset);
  }
  const { corpus } = loadCorpus(dir);
  const traceability = evaluateTraceability(corpus.assets.map((entry) => entry.asset));
  assert.equal(traceability.requirements[0].covered, false);
  assert.equal(traceability.requirements[0].gap, 'no-case');
  assert.equal(traceability.totals.coverage_percent, 0);
});

test('relationships must point at real assets of the declared type', () => {
  const dir = copyCorpus();
  const script = readAsset(dir, 'script-mfa-challenge-expired-api');
  script.relationships[0].to = 'tc-does-not-exist';
  script.relationship_refs = ['rel-ghost-edge'];
  writeAsset(dir, 'script-mfa-challenge-expired-api', script);

  const { contracts: dirContracts, corpus } = loadCorpus(dir);
  const report = validateEnvelopeCorpus(dirContracts, corpus);
  const messages = report.errors.map((error) => `${error.code}:${error.message}`).join(' | ');
  assert.match(messages, /relationship-target-missing/);
  assert.match(messages, /relationship-ref-missing/);
});

test('a relationship whose target_type contradicts the target asset is rejected', () => {
  const dir = copyCorpus();
  const scenario = readAsset(dir, 'scn-mfa-challenge-verifies-within-window');
  scenario.relationships[0].target_type = 'scenario';
  writeAsset(dir, 'scn-mfa-challenge-verifies-within-window', scenario);

  const { contracts: dirContracts, corpus } = loadCorpus(dir);
  const report = validateEnvelopeCorpus(dirContracts, corpus);
  assert.ok(
    report.errors.some((error) => error.code === 'relationship-target-type-mismatch'),
    report.errors.map((error) => error.code).join(','),
  );
});

test('the traceability policy demands an upstream edge for every derived asset type', () => {
  assert.deepEqual(
    Object.keys(TRACEABILITY_POLICY).sort(),
    ['defect', 'evidence', 'scenario', 'test_case', 'test_script'],
  );
  const dir = copyCorpus();
  const scenario = readAsset(dir, 'scn-mfa-challenge-expires-at-boundary');
  scenario.relationships = [];
  writeAsset(dir, 'scn-mfa-challenge-expires-at-boundary', scenario);

  const { contracts: dirContracts, corpus } = loadCorpus(dir);
  const report = validateEnvelopeCorpus(dirContracts, corpus);
  const missing = report.errors.filter((error) => error.code === 'traceability-relationship-missing');
  assert.equal(missing.length, 1);
  assert.match(missing[0].message, /"derived_from" relationship to requirement or business_rule/);
});

test('skills that produce assets declare the id prefixes the traceability check enforces', () => {
  const tree = loadSkillTree(paths);
  for (const bundle of tree.bundles) {
    for (const sub of bundle.subskills) {
      const declared = sub.contract.traceability_policy.asset_id_prefixes;
      for (const assetType of sub.contract.outputs.asset_types) {
        assert.equal(
          declared[assetType],
          { requirement: 'req', business_rule: 'rule', scenario: 'scn', test_case: 'tc', test_script: 'script', defect: 'def', evidence: 'evd', test_data: 'data' }[assetType],
          `${sub.skillId} prefix for ${assetType}`,
        );
      }
    }
  }
});

test('lifecycle evidence chain is evaluated per asset, not assumed', () => {
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);
  const evidenceById = new Map(
    corpus.assets
      .filter((entry) => entry.asset.asset_type === 'evidence')
      .map((entry) => [entry.asset.asset_id, entry.asset]),
  );
  const trusted = corpus.assets.find((entry) => entry.asset.lifecycle === 'trusted').asset;
  const trustedLifecycle = evaluateLifecycle(trusted, evidenceById);
  assert.deepEqual(trustedLifecycle.supported, {
    draft: true,
    validated: true,
    reviewed: true,
    proven: true,
    trusted: true,
  });
  assert.deepEqual(trustedLifecycle.unresolvedEvidence, []);
  assert.ok(trustedLifecycle.provenanceSources.length >= 2);

  const draft = corpus.assets.find((entry) => entry.asset.lifecycle === 'draft').asset;
  const draftLifecycle = evaluateLifecycle(draft, evidenceById);
  assert.equal(draftLifecycle.supported.validated, false);
  assert.equal(draftLifecycle.supported.proven, false);
});
