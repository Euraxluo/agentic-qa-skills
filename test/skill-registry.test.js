import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import {
  loadSkillTree,
  validateSkillTree,
  loadRegistry,
  compareRegistry,
  buildRegistry,
  listEvalCases,
} from '../src/lib/skill-bundles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'));

function copyEcosystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-reg-'));
  for (const name of ['skills', 'contracts', 'registry', 'workflows', 'qa-data']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

const load = (dir) => {
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const contracts = loadContracts(dirPaths);
  const tree = loadSkillTree(dirPaths);
  return { dirPaths, contracts, tree, report: validateSkillTree(tree, contracts) };
};

test('the repository skill tree validates and matches registry/skills.json', () => {
  const { tree, report, dirPaths } = load(ROOT);
  assert.deepEqual(report.errors, []);
  assert.equal(tree.bundles.length, 9);
  assert.equal(tree.skills.length, 9 + 28);

  const registry = loadRegistry(dirPaths);
  assert.deepEqual(registry.errors, []);
  const comparison = compareRegistry(registry.data, tree);
  assert.deepEqual(comparison.errors, []);
  assert.deepEqual(comparison.drift, []);

  const expected = buildRegistry(tree);
  assert.deepEqual(registry.data.counts, expected.counts);
  assert.equal(registry.data.counts.bundles, 9);
  assert.equal(registry.data.counts.subskills, 28);
  assert.equal(registry.data.counts.eval_cases, listEvalCases(tree).length);
});

test('the registry documents the license and source boundary', () => {
  const registry = loadRegistry(paths).data;
  assert.equal(registry.license_boundary.project_license, 'MIT');
  assert.equal(registry.license_boundary.skill_source, 'original');
  assert.equal(registry.license_boundary.upstream_copies, 0);
  assert.match(registry.license_boundary.note, /PolyForm Noncommercial/);
  for (const bundle of registry.bundles) {
    assert.equal(bundle.license, 'MIT');
    assert.equal(bundle.source, 'original');
    for (const sub of bundle.subskills) {
      assert.equal(sub.license, 'MIT', sub.skill_id);
      assert.equal(sub.source, 'original', sub.skill_id);
      assert.ok(sub.eval_cases >= 2, `${sub.skill_id} needs at least 2 eval cases`);
    }
  }
});

test('registry entries carry version, category, permissions, dependencies and adapters', () => {
  const registry = loadRegistry(paths).data;
  const automation = registry.bundles.find((bundle) => bundle.bundle_id === 'qa-test-automation');
  assert.deepEqual(
    automation.adapters,
    ['api', 'browser', 'mobile', 'integration'],
  );
  assert.equal(automation.category, 'automation');
  assert.equal(automation.version, '1.0.0');
  assert.equal(automation.status, 'active');
  assert.deepEqual(automation.permissions.write, ['test_script']);

  const governance = registry.bundles.find((bundle) => bundle.bundle_id === 'qa-asset-governance');
  assert.equal(governance.permissions.promote.length, 8);
  for (const sub of governance.subskills) {
    assert.ok(sub.permissions.promote.length > 0, `${sub.skill_id} should be able to promote`);
  }
});

test('registry drift is detected field by field', () => {
  const dir = copyEcosystem();
  const registryPath = path.join(dir, 'registry', 'skills.json');
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  registry.bundles[0].subskills[0].version = '9.9.9';
  registry.bundles[0].subskills[0].eval_ids = [];
  fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2));

  const { tree, dirPaths } = load(dir);
  const comparison = compareRegistry(loadRegistry(dirPaths).data, tree);
  const messages = comparison.errors.map((error) => `${error.code}:${error.path}`).join(' | ');
  assert.match(messages, /registry-drift/);
  assert.match(messages, /\.version/);
  assert.match(messages, /\.eval_ids/);
});

test('registry and disk disagreement in both directions is reported', () => {
  const dir = copyEcosystem();
  const registryPath = path.join(dir, 'registry', 'skills.json');
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  registry.bundles.push({
    bundle_id: 'qa-ghost',
    subskills: [{ skill_id: 'qa-ghost/ghost', version: '1.0.0' }],
  });
  registry.bundles[1].subskills = registry.bundles[1].subskills.filter(
    (sub) => sub.id !== registry.bundles[1].subskills[0].id,
  );
  fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2));

  const { tree, dirPaths } = load(dir);
  const comparison = compareRegistry(loadRegistry(dirPaths).data, tree);
  const codes = comparison.errors.map((error) => error.code);
  assert.ok(codes.includes('registry-unknown-bundle'), codes.join(','));
  assert.ok(codes.includes('registry-unknown-skill'), codes.join(','));
  assert.ok(codes.includes('registry-missing-skill'), codes.join(','));
});

test('a missing registry is an error that names the fix', () => {
  const dir = copyEcosystem();
  fs.rmSync(path.join(dir, 'registry'), { recursive: true, force: true });
  const registry = loadRegistry(ecosystemPaths(dir));
  assert.equal(registry.exists, false);
  assert.equal(registry.errors[0].code, 'registry-missing');
  assert.match(registry.errors[0].message, /sync-registry/);
});

test('sub-skill packages must ship contracts, schemas, evals, references, examples and a script', () => {
  const dir = copyEcosystem();
  const subDir = path.join(dir, 'skills', 'qa-test-design', 'subskills', 'test-case-generation');
  fs.rmSync(path.join(subDir, 'evals'), { recursive: true, force: true });
  fs.rmSync(path.join(subDir, 'output.schema.json'));
  fs.rmSync(path.join(subDir, 'scripts'), { recursive: true, force: true });

  const { report } = load(dir);
  const incomplete = report.errors.filter((error) => error.code === 'subskill-package-incomplete');
  const messages = incomplete.map((error) => error.message).join(' | ');
  assert.match(messages, /missing output\.schema\.json/);
  assert.match(messages, /at least one file under evals/);
  assert.match(messages, /deterministic script/);
  assert.ok(report.errors.some((error) => error.code === 'subskill-no-evals'));
});

test('a bundle without sub-skills, an unlinked example and a missing contract are errors', () => {
  const dir = copyEcosystem();
  fs.rmSync(path.join(dir, 'skills', 'qa-dashboard', 'subskills'), { recursive: true, force: true });
  const examplePath = path.join(dir, 'skills', 'qa-test-design', 'examples', 'bundle-routing-example.json');
  fs.writeFileSync(examplePath, JSON.stringify({ bundle: 'qa-test-design' }));
  const skillMd = path.join(dir, 'skills', 'qa-test-design', 'SKILL.md');
  fs.writeFileSync(
    skillMd,
    fs.readFileSync(skillMd, 'utf8').replaceAll('examples/bundle-routing-example.json', 'examples/none.json'),
  );
  fs.rmSync(path.join(dir, 'skills', 'qa-test-automation', 'bundle.yaml'));

  const { report } = load(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('bundle-without-subskills'), codes.join(','));
  assert.ok(codes.includes('skill-resource-unlinked'), codes.join(','));
  assert.ok(codes.includes('skill-contract-missing'), codes.join(','));
});

test('contract, kind and path mismatches plus unresolved dependencies are errors', () => {
  const dir = copyEcosystem();
  const contractPath = path.join(
    dir,
    'skills',
    'qa-requirement-intelligence',
    'subskills',
    'requirement-decomposition',
    'skill.yaml',
  );
  const text = fs.readFileSync(contractPath, 'utf8');
  fs.writeFileSync(
    contractPath,
    text
      .replace('skill_id: qa-requirement-intelligence/requirement-decomposition', 'skill_id: qa-other/x')
      .replace('kind: subskill', 'kind: bundle')
      .replace('  skills: []', '  skills:\n    - qa-does-not-exist/ghost'),
  );

  const { report } = load(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('skill-id-mismatch'), codes.join(','));
  assert.ok(codes.includes('skill-kind-mismatch'), codes.join(','));
  assert.ok(codes.includes('dependency-unresolved'), codes.join(','));
});
