import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import { loadSkillTree, validateSkillTree, listEvalCases } from '../src/lib/skill-bundles.js';
import {
  CHECK_STATUS,
  summariseCase,
  runEvalCase,
  runEvals,
  runCheck,
} from '../src/lib/evals.js';
import { stringifyYaml, parseYaml } from '../src/lib/yaml.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'));
const contracts = loadContracts(paths);
const tree = loadSkillTree(paths);

const REQUIRED_EVAL_FIELDS = [
  'id',
  'input',
  'expected',
  'anti_patterns',
  'checks',
  'oracle',
  'status',
];

function copyEcosystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-eval-'));
  for (const name of ['skills', 'contracts', 'registry', 'qa-data']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

test('every eval case declares the standard fields and only static checks', () => {
  const cases = listEvalCases(tree);
  assert.ok(cases.length >= 65, `expected at least 65 eval cases, got ${cases.length}`);
  for (const evalCase of cases) {
    for (const field of REQUIRED_EVAL_FIELDS) {
      assert.ok(field in evalCase.data, `${evalCase.path} is missing "${field}"`);
    }
    assert.equal(evalCase.data.oracle, 'static_only', evalCase.path);
    assert.equal(evalCase.data.status, 'static', evalCase.path);
    assert.ok(evalCase.data.checks.length >= 5, evalCase.path);
    assert.ok(Array.isArray(evalCase.data.anti_patterns) && evalCase.data.anti_patterns.length > 0);
    assert.ok(Array.isArray(evalCase.data.expected) && evalCase.data.expected.length > 0);
  }
});

test('every sub-skill ships at least two eval cases and a validation rule set', () => {
  for (const bundle of tree.bundles) {
    for (const sub of bundle.subskills) {
      assert.ok(sub.evalCases.length >= 2, `${sub.skillId} has ${sub.evalCases.length} eval cases`);
      assert.ok(sub.contract.validation.static_rules.length >= 1, sub.skillId);
      assert.equal(
        sub.validation.static_rules.length,
        sub.contract.validation.static_rules.length,
        `${sub.skillId} validation.yaml drifted from skill.yaml`,
      );
    }
  }
});

test('all shipped eval static checks pass, and no live or model evaluation is claimed', () => {
  const report = runEvals(tree, contracts);
  assert.equal(report.summary.fail, 0, JSON.stringify(report.cases.filter((item) => item.verdict !== 'PASS'), null, 2).slice(0, 2000));
  assert.equal(report.summary.blocked, 0);
  assert.equal(report.summary.not_run, 0);
  assert.equal(report.summary.pass, report.summary.total);
  assert.deepEqual(report.unsupported_check_types, []);
  assert.equal(report.ok, true);
  for (const evalCase of report.cases) {
    assert.equal(evalCase.oracle, 'static_only');
    for (const check of evalCase.checks) {
      assert.equal(check.status, CHECK_STATUS.PASS, `${evalCase.id} · ${check.id}: ${check.detail}`);
    }
  }
});

test('a not_run or blocked check never rounds up to PASS', () => {
  assert.equal(summariseCase([]), CHECK_STATUS.BLOCKED);
  assert.equal(
    summariseCase([{ status: CHECK_STATUS.PASS }, { status: CHECK_STATUS.NOT_RUN }]),
    CHECK_STATUS.NOT_RUN,
  );
  assert.equal(
    summariseCase([{ status: CHECK_STATUS.PASS }, { status: CHECK_STATUS.BLOCKED }]),
    CHECK_STATUS.BLOCKED,
  );
  assert.equal(
    summariseCase([{ status: CHECK_STATUS.NOT_RUN }, { status: CHECK_STATUS.FAIL }]),
    CHECK_STATUS.FAIL,
  );
  assert.equal(
    summariseCase([{ status: CHECK_STATUS.PASS }, { status: CHECK_STATUS.PASS }]),
    CHECK_STATUS.PASS,
  );
});

test('an unimplemented check type is BLOCKED, with the reason recorded', () => {
  const outcome = runCheck(
    { id: 'mystery', type: 'llm_judge' },
    { owner: tree.bundles[0], tree, contracts },
  );
  assert.equal(outcome.status, CHECK_STATUS.BLOCKED);
  assert.match(outcome.detail, /not implemented by the static harness/);
});

test('a missing example target reports NOT_RUN rather than a silent pass', () => {
  const outcome = runCheck(
    { id: 'gone', type: 'forbidden_regex', target: 'SKILL-missing.md', pattern: 'x' },
    { owner: tree.bundles[0], tree, contracts },
  );
  assert.equal(outcome.status, CHECK_STATUS.NOT_RUN);
});

test('an invalid sample output fails the eval case and the report separates fail from not_run', () => {
  const dir = copyEcosystem();
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const subDir = path.join(dir, 'skills', 'qa-test-design', 'subskills', 'test-case-generation');
  const examplePath = path.join(subDir, 'examples', 'test-case-generation-output.json');
  const example = JSON.parse(fs.readFileSync(examplePath, 'utf8'));
  example.assets[0].asset_id = 'tc-mislabeled-asset';
  example.assets[0].asset_type = 'scenario';
  fs.writeFileSync(examplePath, JSON.stringify(example, null, 2));

  const dirContracts = loadContracts(dirPaths);
  const dirTree = loadSkillTree(dirPaths);
  const report = runEvals(dirTree, dirContracts, { skillId: 'qa-test-design/test-case-generation' });
  assert.equal(report.ok, false);
  assert.equal(report.summary.fail, 1, JSON.stringify(report.summary));
  assert.equal(report.summary.pass, 1);
  const failed = report.cases.flatMap((item) =>
    item.checks.filter((check) => check.status === CHECK_STATUS.FAIL).map((check) => check.id),
  );
  assert.ok(failed.includes('example-matches-output-schema'), failed.join(','));
  assert.ok(failed.includes('asset-id-prefix'), failed.join(','));
});

test('an eval case with an unsupported oracle is rejected by the contract lint', () => {
  const dir = copyEcosystem();
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const evalPath = path.join(
    dir,
    'skills',
    'qa-scenario-engineering',
    'subskills',
    'scenario-generation',
    'evals',
    'scenario-generation-001-contract.yaml',
  );
  const data = parseYaml(fs.readFileSync(evalPath, 'utf8'));
  data.oracle = 'live_model_judge';
  fs.writeFileSync(evalPath, stringifyYaml(data));

  const dirTree = loadSkillTree(dirPaths);
  const report = validateSkillTree(dirTree, loadContracts(dirPaths));
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('eval-case-oracle-unsupported'), codes.join(','));
});

test('an eval case missing a required field is reported', () => {
  const dir = copyEcosystem();
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const evalPath = path.join(
    dir,
    'skills',
    'qa-test-intelligence',
    'subskills',
    'impact-analysis',
    'evals',
    'impact-analysis-001-contract.yaml',
  );
  const data = parseYaml(fs.readFileSync(evalPath, 'utf8'));
  delete data.anti_patterns;
  fs.writeFileSync(evalPath, stringifyYaml(data));

  const dirTree = loadSkillTree(dirPaths);
  const report = validateSkillTree(dirTree, loadContracts(dirPaths));
  assert.ok(
    report.errors.some(
      (error) => error.code === 'eval-case-invalid' && /anti_patterns/.test(error.message),
    ),
    report.errors.map((error) => `${error.code}:${error.message}`).join(' | '),
  );
});

test('a skill document that claims a live evaluation result is caught', () => {
  const dir = copyEcosystem();
  const dirPaths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const skillPath = path.join(
    dir,
    'skills',
    'qa-failure-intelligence',
    'subskills',
    'failure-triage',
    'SKILL.md',
  );
  fs.appendFileSync(skillPath, '\nLive eval passed with score 0.98 against the sample set.\n');

  const dirContracts = loadContracts(dirPaths);
  const dirTree = loadSkillTree(dirPaths);
  const report = runEvals(dirTree, dirContracts, { skillId: 'qa-failure-intelligence/failure-triage' });
  assert.equal(report.ok, false);
  const detail = report.cases
    .flatMap((item) => item.checks)
    .filter((check) => check.status === CHECK_STATUS.FAIL)
    .map((check) => `${check.id}:${check.detail}`)
    .join(' | ');
  assert.match(detail, /no-live-claims/);
  assert.match(detail, /forbidden claim/);
});

test('runEvalCase keeps case metadata alongside per-check verdicts', () => {
  const [entry] = listEvalCases(tree);
  const result = runEvalCase(entry, { tree, contracts });
  assert.equal(result.id, entry.data.id);
  assert.equal(result.skill_id, entry.data.skill_id);
  assert.equal(result.oracle, 'static_only');
  assert.ok(result.checks.length >= 5);
  for (const check of result.checks) {
    assert.ok(check.id && check.type && check.status && check.detail);
  }
});
