import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import { loadSkillTree, validateSkillTree } from '../src/lib/skill-bundles.js';
import { stringifyYaml, parseYaml } from '../src/lib/yaml.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'));
const contracts = loadContracts(paths);
const tree = loadSkillTree(paths);

const GOVERNANCE_ONLY_PROMOTERS = new Set(['qa-asset-governance']);

function copyEcosystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-perm-'));
  for (const name of ['skills', 'contracts', 'registry']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

test('every skill declares a read scope, forbidden side effects and a source', () => {
  for (const skill of tree.skills) {
    const permissions = skill.contract.permissions;
    assert.ok(permissions.read.length > 0, `${skill.skillId} needs a read scope`);
    assert.ok(
      permissions.forbidden_side_effects.length > 0,
      `${skill.skillId} must declare forbidden side effects`,
    );
    assert.ok(
      permissions.forbidden_side_effects.some((item) => /network/i.test(item)),
      `${skill.skillId} should forbid unapproved network access`,
    );
    assert.equal(skill.contract.identity.source, 'original', skill.skillId);
    assert.equal(skill.contract.tools.forbidden.length > 0, true, skill.skillId);
  }
});

test('only the governance bundle may promote assets', () => {
  for (const skill of tree.skills) {
    const bundleId = skill.bundleId ?? skill.id;
    const promote = skill.contract.permissions.promote;
    if (GOVERNANCE_ONLY_PROMOTERS.has(bundleId)) {
      assert.ok(promote.length > 0, `${skill.skillId} should be able to promote`);
    } else {
      assert.deepEqual(promote, [], `${skill.skillId} must not promote assets`);
    }
  }
});

test('write and propose scopes stay inside the assets a skill reads or produces', () => {
  for (const skill of tree.skills) {
    const contract = skill.contract;
    const readable = new Set([...contract.inputs.asset_types, ...contract.outputs.asset_types]);
    for (const assetType of [...contract.permissions.write, ...contract.permissions.propose]) {
      assert.ok(
        readable.has(assetType),
        `${skill.skillId} writes or proposes "${assetType}" which it does not read or produce`,
      );
    }
    for (const assetType of contract.permissions.promote) {
      assert.ok(
        readable.has(assetType),
        `${skill.skillId} promotes "${assetType}" which it does not read or produce`,
      );
    }
  }
});

test('producing skills propose drafts, governance writes, automation writes scripts', () => {
  const byId = new Map(tree.skills.map((skill) => [skill.skillId, skill.contract]));
  const decomposition = byId.get('qa-requirement-intelligence/requirement-decomposition');
  assert.deepEqual(decomposition.permissions.propose, ['requirement']);
  assert.deepEqual(decomposition.permissions.write, []);

  const automation = byId.get('qa-test-automation/test-automation-generation');
  assert.deepEqual(automation.permissions.write, ['test_script']);
  assert.deepEqual(automation.permissions.propose, []);

  const consoleReview = byId.get('qa-dashboard/qa-console-review');
  assert.deepEqual(consoleReview.permissions.write, []);
  assert.deepEqual(consoleReview.permissions.promote, []);

  const promotion = byId.get('qa-asset-governance/asset-promotion');
  assert.equal(promotion.permissions.promote.length, 8);
});

test('a skill that promotes or writes out of scope is rejected by the contract lint', () => {
  const dir = copyEcosystem();
  const contractPath = path.join(
    dir,
    'skills',
    'qa-test-design',
    'subskills',
    'test-case-generation',
    'skill.yaml',
  );
  const contract = parseYaml(fs.readFileSync(contractPath, 'utf8'));
  contract.permissions.write = ['evidence'];
  contract.permissions.propose = ['defect'];
  contract.permissions.promote = ['test_case'];
  fs.writeFileSync(contractPath, stringifyYaml(contract));

  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const dirTree = loadSkillTree(dirPaths);
  const report = validateSkillTree(dirTree, loadContracts(dirPaths));
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('permission-write-unbounded'), codes.join(','));
  assert.ok(codes.includes('permission-propose-unbounded'), codes.join(','));
  // Promoting a produced asset type is structurally allowed; whether the bundle
  // is allowed to promote is enforced by the registry, not by the contract.
  assert.equal(
    report.errors.filter((error) => error.code === 'permission-promote-unbounded').length,
    0,
  );
});

test('a bundle-level promotion grant propagates to writes but never to non-governance bundles', () => {
  const registry = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'registry', 'skills.json'), 'utf8'),
  );
  for (const bundle of registry.bundles) {
    if (GOVERNANCE_ONLY_PROMOTERS.has(bundle.bundle_id)) continue;
    assert.deepEqual(
      bundle.permissions.promote,
      [],
      `${bundle.bundle_id} must not hold promotion permission`,
    );
    for (const sub of bundle.subskills) {
      assert.deepEqual(sub.permissions.promote, [], `${sub.skill_id} must not hold promotion`);
    }
  }
});

test('tool policy forbids unscoped side effects for every skill', () => {
  for (const skill of tree.skills) {
    const tools = skill.contract.tools;
    assert.ok(tools.allowed.length > 0, skill.skillId);
    assert.ok(
      tools.forbidden.some((item) => /production/i.test(item)),
      `${skill.skillId} should forbid production writes`,
    );
    assert.ok(
      tools.forbidden.some((item) => /credential/i.test(item)),
      `${skill.skillId} should forbid credential access`,
    );
  }
});
