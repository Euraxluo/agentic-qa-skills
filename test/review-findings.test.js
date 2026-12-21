import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import { loadSkillTree, validateSkillTree } from '../src/lib/skill-bundles.js';
import { CHECK_STATUS, runEvals, summariseCase } from '../src/lib/evals.js';
import { validateJsonSchema } from '../src/lib/json-schema.js';
import { loadWorkflows } from '../src/lib/workflows.js';
import { buildEcosystemReport } from '../src/lib/ecosystem-report.js';
import { startServer } from '../src/lib/dashboard-server.js';
import { parseYaml, stringifyYaml } from '../src/lib/yaml.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'qa.js');
const HARNESS_RUN_EVALS = path.join(ROOT, 'harness', 'run-evals.mjs');
const DASHBOARD_DIR = path.join(ROOT, 'dashboard');

function copyEcosystem(prefix = 'qa-review-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  for (const name of ['skills', 'contracts', 'registry', 'workflows', 'qa-data', 'harness']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

function runQa(args, cwd) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function editJson(filePath, mutate) {
  const value = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  mutate(value);
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function editYaml(filePath, mutate) {
  const value = parseYaml(fs.readFileSync(filePath, 'utf8'));
  mutate(value);
  fs.writeFileSync(filePath, stringifyYaml(value));
}

function loadTemp(dir) {
  const paths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const contracts = loadContracts(paths);
  const tree = loadSkillTree(paths);
  return { paths, contracts, tree, report: validateSkillTree(tree, contracts) };
}

const SUB = (dir, bundle, sub) =>
  path.join(dir, 'skills', bundle, 'subskills', sub);

test('eval FAIL makes qa validate, qa skills validate, JSON reports and APIs non-passing', async (t) => {
  const dir = copyEcosystem();
  editJson(
    path.join(SUB(dir, 'qa-test-design', 'test-case-generation'), 'examples', 'test-case-generation-output.json'),
    (value) => {
      value.assets[0].asset_id = 'scn-wrong-prefix';
    },
  );

  const evalRun = runQa(['skills', 'eval', '--all', '--json'], dir);
  assert.equal(evalRun.status, 1);
  const evalPayload = JSON.parse(evalRun.stdout);
  assert.equal(evalPayload.ok, false);
  assert.equal(evalPayload.status, 'fail');
  assert.ok(evalPayload.summary.fail >= 1);

  const skillsValidate = runQa(['skills', 'validate', '--json'], dir);
  assert.equal(skillsValidate.status, 1);
  const skillsPayload = JSON.parse(skillsValidate.stdout);
  assert.equal(skillsPayload.ok, false);
  assert.notEqual(skillsPayload.status, 'pass');
  assert.ok(skillsPayload.errors.some((error) => error.code.startsWith('eval-')));

  const validateJson = runQa(['validate', '--json'], dir);
  assert.equal(validateJson.status, 1);
  const validatePayload = JSON.parse(validateJson.stdout);
  assert.equal(validatePayload.ok, false);
  assert.notEqual(validatePayload.status, 'pass');
  assert.ok(validatePayload.errors.some((error) => error.code.startsWith('eval-')));

  const validateHuman = runQa(['validate'], dir);
  assert.equal(validateHuman.status, 1);
  assert.doesNotMatch(validateHuman.stdout, /Validation passed/);
  assert.match(validateHuman.stdout, /Validation failed/);

  const started = await startServer({
    dataDir: path.join(dir, 'qa-data'),
    dashboardDir: DASHBOARD_DIR,
    projectRoot: dir,
    version: '0.1.0-test',
    host: '127.0.0.1',
    port: 0,
  });
  t.after(() => started.close());

  const apiValidate = await (await fetch(`${started.url}/api/validate`)).json();
  assert.equal(apiValidate.ok, false);
  assert.notEqual(apiValidate.status, 'pass');
  assert.equal(apiValidate.sections.eval_static_checks.status, 'fail');
  assert.equal(apiValidate.sections.runtime_evidence.status, 'NOT_RUN');

  const apiEcosystem = await (await fetch(`${started.url}/api/ecosystem`)).json();
  assert.equal(apiEcosystem.ok, false);
  assert.notEqual(apiEcosystem.status, 'pass');
  assert.equal(apiEcosystem.health.runtime_evidence.status, 'NOT_RUN');
});

test('an eval NOT_RUN never counts as PASS and drives non-zero strict exits', () => {
  const dir = copyEcosystem();
  const evalPath = path.join(
    SUB(dir, 'qa-test-intelligence', 'impact-analysis'),
    'evals',
    'impact-analysis-002-output.yaml',
  );
  editYaml(evalPath, (value) => {
    const check = value.checks.find((item) => item.id === 'no-live-claims');
    check.target = 'MISSING-NOT-RUN.md';
  });

  const evalRun = runQa(['skills', 'eval', '--all', '--json'], dir);
  assert.equal(evalRun.status, 1);
  const evalPayload = JSON.parse(evalRun.stdout);
  assert.equal(evalPayload.ok, false);
  assert.equal(evalPayload.summary.not_run, 1);
  assert.equal(evalPayload.summary.status, 'not_run');

  const skillsValidate = runQa(['skills', 'validate', '--json'], dir);
  assert.equal(skillsValidate.status, 1);
  const skillsPayload = JSON.parse(skillsValidate.stdout);
  assert.equal(skillsPayload.ok, false);
  assert.equal(skillsPayload.sections.eval_static_checks.status, 'not_run');

  const validateJson = runQa(['validate', '--json'], dir);
  assert.equal(validateJson.status, 1);
  assert.equal(JSON.parse(validateJson.stdout).ok, false);

  const report = buildEcosystemReport({ root: dir, dataDir: path.join(dir, 'qa-data') });
  assert.equal(report.ok, false);
  assert.equal(report.evals.ok, false);
  assert.equal(report.evals.summary.status, 'not_run');
  assert.equal(report.sections.runtime_evidence.status, 'NOT_RUN');
});

test('runEvals aggregation keeps fail, not_run, blocked and insufficient_evidence out of pass', () => {
  const contracts = loadContracts(ecosystemPaths(ROOT, path.join(ROOT, 'qa-data')));
  const tree = loadSkillTree(ecosystemPaths(ROOT, path.join(ROOT, 'qa-data')));
  const healthy = runEvals(tree, contracts);
  assert.equal(healthy.ok, true);
  assert.equal(healthy.summary.status, 'pass');
  assert.equal(healthy.summary.insufficient_evidence, 0);

  assert.equal(
    summariseCase([
      { status: CHECK_STATUS.PASS },
      { status: CHECK_STATUS.INSUFFICIENT_EVIDENCE },
    ]),
    CHECK_STATUS.INSUFFICIENT_EVIDENCE,
  );
  assert.equal(
    summariseCase([
      { status: CHECK_STATUS.PASS },
      { status: CHECK_STATUS.NOT_RUN },
      { status: CHECK_STATUS.FAIL },
    ]),
    CHECK_STATUS.FAIL,
  );
});

test('workflow gates must resolve to real harness files and stage inputs must be provided', () => {
  const shipped = loadWorkflows(ecosystemPaths(ROOT, path.join(ROOT, 'qa-data')), {
    tree: loadSkillTree(ecosystemPaths(ROOT, path.join(ROOT, 'qa-data'))),
  });
  assert.deepEqual(shipped.errors, []);

  const dir = copyEcosystem();
  const workflowPath = path.join(dir, 'workflows', 'change-to-test-execution.yaml');
  editYaml(workflowPath, (value) => {
    value.stages[1].gate.enforced_by = 'harness/check-contracts.mjs';
    value.stages[4].inputs.asset_types.push('test_data_unprovided_type');
  });

  const validate = runQa(['workflow', 'validate', '--json'], dir);
  assert.equal(validate.status, 1);
  const payload = JSON.parse(validate.stdout);
  assert.equal(payload.ok, false);
  const codes = payload.errors.map((error) => error.code);
  assert.ok(codes.includes('gate-enforcement-missing'), codes.join(','));
  assert.ok(codes.includes('stage-input-unprovided'), codes.join(','));
});

test('validation.yaml statements and enforceable_by bindings are verified beyond counts', () => {
  const dir = copyEcosystem();
  const validationPath = path.join(
    SUB(dir, 'qa-scenario-engineering', 'scenario-generation'),
    'validation.yaml',
  );
  editYaml(validationPath, (value) => {
    value.static_rules[0].statement = 'a rewritten statement that no longer matches skill.yaml';
    value.static_rules[0].enforceable_by = [
      'scripts/check.mjs',
      'evals/scenario-generation-002-output.yaml#ghost-check',
    ];
    value.static_rules[1].enforcement = 'static_check';
    value.static_rules[1].enforceable_by = [];
  });

  const { report } = loadTemp(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('validation-rules-drift'), codes.join(','));
  assert.ok(codes.includes('validation-rule-reference-missing'), codes.join(','));
  assert.ok(codes.includes('validation-rule-unenforced-claim'), codes.join(','));

  const source = fs.readFileSync(validationPath, 'utf8');
  assert.match(source, /enforceable_by/);
});

test('removing covers or derived_from from a traceability example fails the eval and harness', () => {
  const dir = copyEcosystem();
  editJson(
    path.join(SUB(dir, 'qa-test-design', 'test-case-generation'), 'examples', 'test-case-generation-output.json'),
    (value) => {
      value.assets[0].relationships = value.assets[0].relationships.filter(
        (relationship) => relationship.type !== 'covers',
      );
    },
  );

  const { contracts, tree } = loadTemp(dir);
  const result = runEvals(tree, contracts, { skillId: 'qa-test-design/test-case-generation' });
  assert.equal(result.ok, false);
  const failed = result.cases.flatMap((item) =>
    item.checks.filter((check) => check.status === CHECK_STATUS.FAIL).map((check) => check.id),
  );
  assert.ok(failed.includes('asset-traceability-policy'), failed.join(','));

  const harness = spawnSync(
    process.execPath,
    [HARNESS_RUN_EVALS, '--root', dir, '--data-dir', path.join(dir, 'qa-data')],
    { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } },
  );
  assert.equal(harness.status, 1, harness.stdout + harness.stderr);
});

test('sub-skill permissions must be a subset of the bundle and promote is governance-only', () => {
  const dir = copyEcosystem();
  editYaml(path.join(SUB(dir, 'qa-test-design', 'test-case-generation'), 'skill.yaml'), (value) => {
    value.permissions.propose.push('defect');
  });
  editYaml(path.join(dir, 'skills', 'qa-test-design', 'bundle.yaml'), (value) => {
    value.permissions.promote = ['test_case'];
  });

  const { report } = loadTemp(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('permission-subskill-exceeds-bundle'), codes.join(','));
  assert.ok(codes.includes('permission-promote-forbidden'), codes.join(','));
});

test('research snapshots are ignored, documented and excluded from npm packaging', () => {
  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /^research\/sources\/$/m);
  assert.match(gitignore, /^research\/raw\/tarballs\/$/m);
  assert.doesNotMatch(gitignore, /^research\/reports\//m);
  assert.doesNotMatch(gitignore, /^research\/manifest\.json$/m);

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.files.includes('!research/sources'));
  assert.ok(pkg.files.includes('!research/raw'));
  assert.ok(!pkg.files.includes('research'));

  const researchReadme = fs.readFileSync(path.join(ROOT, 'research', 'README.md'), 'utf8');
  assert.match(researchReadme, /not committed to Git/i);
  assert.match(researchReadme, /raw\/tarballs/);
});

test('dataset declarations, input-schema usage and eval enum tightening are enforced', () => {
  const dir = copyEcosystem();
  const subDir = SUB(dir, 'qa-scenario-engineering', 'scenario-generation');
  editYaml(path.join(subDir, 'skill.yaml'), (value) => {
    value.evaluation.datasets.push('evals/missing-004.yaml');
  });
  editYaml(path.join(subDir, 'evals', 'scenario-generation-001-contract.yaml'), (value) => {
    value.checks = value.checks.filter((check) => check.type !== 'eval_input_schema');
  });
  const extraEval = path.join(subDir, 'evals', 'scenario-generation-004-extra.yaml');
  fs.copyFileSync(path.join(subDir, 'evals', 'scenario-generation-001-contract.yaml'), extraEval);

  const { report } = loadTemp(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('evaluation-dataset-missing'), codes.join(','));
  assert.ok(codes.includes('evaluation-dataset-drift'), codes.join(','));
  assert.ok(codes.includes('subskill-input-schema-unused'), codes.join(','));
});

test('eval depth: input schemas, datasets, oracle/status enums and capability checks are enforced', () => {
  const { tree, report } = loadTemp(ROOT);
  assert.deepEqual(report.errors, []);

  for (const bundle of tree.bundles) {
    for (const sub of bundle.subskills) {
      assert.ok(
        sub.evalCases.some((evalCase) =>
          (evalCase.data?.checks ?? []).some((check) => check.type === 'eval_input_schema'),
        ),
        `${sub.skillId} must validate an input sample against its input schema`,
      );
      assert.ok(
        (sub.contract.evaluation.datasets ?? []).every((entry) =>
          fs.existsSync(path.join(sub.dir, entry)),
        ),
        `${sub.skillId} datasets must exist`,
      );
    }
  }

  const expectedCapabilities = {
    'qa-requirement-intelligence/requirement-ambiguity-analysis': 'ambiguity_profile',
    'qa-scenario-engineering/edge-case-discovery': 'edge_case_profile',
    'qa-scenario-engineering/state-transition-analysis': 'state_transition_profile',
    'qa-asset-governance/asset-deduplication': 'duplicate_resolution_profile',
    'qa-failure-intelligence/regression-analysis': 'historical_defect_profile',
    'qa-test-design/coverage-validation': 'coverage_profile',
  };
  for (const [skillId, type] of Object.entries(expectedCapabilities)) {
    const skill = tree.skills.find((item) => item.skillId === skillId);
    assert.ok(
      skill.evalCases.some((evalCase) =>
        (evalCase.data?.checks ?? []).some((check) => check.type === type),
      ),
      `${skillId} needs a ${type} check`,
    );
  }

  const dir = copyEcosystem();
  const evalDir = path.join(SUB(dir, 'qa-test-design', 'coverage-validation'), 'evals');
  editYaml(path.join(evalDir, 'coverage-validation-001-contract.yaml'), (value) => {
    value.oracle = 'live_model_judge';
    value.status = 'runtime';
  });
  editYaml(path.join(evalDir, 'coverage-validation-002-output.yaml'), (value) => {
    value.checks = value.checks.filter((check) => check.id !== 'coverage-profile');
  });
  const { report: mutated } = loadTemp(dir);
  const codes = mutated.errors.map((error) => error.code);
  assert.ok(codes.includes('eval-case-oracle-unsupported'), codes.join(','));
  assert.ok(codes.includes('eval-case-status-invalid'), codes.join(','));
});

test('capability checks fail when the shipped example stops demonstrating the capability', () => {
  const mutations = [
    [
      'qa-requirement-intelligence',
      'requirement-ambiguity-analysis',
      'requirement-ambiguity-analysis-output.json',
      (value) => {
        value.assets[0].payload.priority = 'critical';
      },
    ],
    [
      'qa-scenario-engineering',
      'edge-case-discovery',
      'edge-case-discovery-output.json',
      (value) => {
        value.assets[0].payload.type = 'happy_path';
      },
    ],
    [
      'qa-scenario-engineering',
      'state-transition-analysis',
      'state-transition-analysis-output.json',
      (value) => {
        value.assets[0].payload.type = 'happy_path';
      },
    ],
    [
      'qa-asset-governance',
      'asset-deduplication',
      'asset-deduplication-output.json',
      (value) => {
        value.assets[0].relationships = value.assets[0].relationships.filter(
          (relationship) => relationship.type !== 'supersedes',
        );
      },
    ],
    [
      'qa-failure-intelligence',
      'regression-analysis',
      'regression-analysis-output.json',
      (value) => {
        value.assets[0].relationships = value.assets[0].relationships.filter(
          (relationship) => relationship.type !== 'reproduces',
        );
      },
    ],
    [
      'qa-test-design',
      'coverage-validation',
      'coverage-validation-output.json',
      (value) => {
        value.assets[0].payload.summary = '0 of 1 in-scope requirement covered; 0 blocking gaps.';
        value.assets[0].payload.status = 'pass';
      },
    ],
  ];

  for (const [bundle, sub, exampleFile, mutate] of mutations) {
    const dir = copyEcosystem();
    editJson(path.join(SUB(dir, bundle, sub), 'examples', exampleFile), mutate);
    const { contracts, tree } = loadTemp(dir);
    const result = runEvals(tree, contracts, { skillId: `${bundle}/${sub}` });
    assert.equal(result.ok, false, `${bundle}/${sub} capability check should fail`);
    const failed = result.cases.flatMap((item) =>
      item.checks.filter((check) => check.status === CHECK_STATUS.FAIL).map((check) => check.type),
    );
    assert.ok(
      failed.some((type) => type.endsWith('_profile')),
      `${bundle}/${sub}: ${failed.join(',')}`,
    );
  }
});

test('JSON Schema subset supports minProperties and fails loudly on unsupported keywords', () => {
  const schema = {
    type: 'object',
    minProperties: 2,
    properties: { a: { type: 'number' }, b: { type: 'number' } },
  };
  const tooFew = validateJsonSchema(schema, { a: 1 });
  assert.equal(tooFew.valid, false);
  assert.ok(tooFew.errors.some((error) => error.keyword === 'minProperties'));
  assert.equal(validateJsonSchema(schema, { a: 1, b: 2 }).valid, true);

  const unsupported = validateJsonSchema(
    { type: 'object', patternProperties: { '^x': { type: 'string' } } },
    { x1: 'ok' },
  );
  assert.equal(unsupported.valid, false);
  assert.ok(unsupported.errors.some((error) => error.keyword === 'unsupported-keyword'));

  const dir = copyEcosystem();
  editJson(path.join(dir, 'contracts', 'payloads', 'requirement.schema.json'), (value) => {
    value.patternProperties = { '^x': { type: 'string' } };
  });
  const report = loadContracts(ecosystemPaths(dir, path.join(dir, 'qa-data')));
  assert.ok(
    report.errors.some((error) => error.code === 'contract-schema-unsupported-keyword'),
    report.errors.map((error) => error.code).join(','),
  );
});

test('skill contract reference documents adapters/traceability and relationship schemas stay identical', () => {
  const dir = copyEcosystem();
  const yamlPath = path.join(dir, 'contracts', 'skill-contract.yaml');
  fs.writeFileSync(
    yamlPath,
    fs
      .readFileSync(yamlPath, 'utf8')
      .replace('  adapters:\n    - id\n    - kind\n    - description\n', ''),
  );
  editJson(path.join(dir, 'contracts', 'asset-relationship.schema.json'), (value) => {
    value.properties.extra = { type: 'string' };
  });
  const report = loadContracts(ecosystemPaths(dir, path.join(dir, 'qa-data')));
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('contract-reference-drift'), codes.join(','));
  assert.ok(
    report.errors.some(
      (error) =>
        error.code === 'contract-reference-drift' && /required_nested\.adapters/.test(error.message),
    ),
    report.errors.map((error) => error.message).join(' | '),
  );
  assert.ok(codes.includes('relationship-schema-drift'), codes.join(','));
});

test('qa skills show prints bundle inputs/outputs; validate-contracts reports envelope dir and payload versions', () => {
  const bundle = JSON.parse(runQa(['skills', 'show', 'qa-test-automation', '--json']).stdout);
  assert.ok(Array.isArray(bundle.contract.inputs));
  assert.ok(bundle.contract.inputs.includes('test_case'));
  assert.ok(Array.isArray(bundle.contract.outputs));
  assert.ok(bundle.contract.outputs.includes('test_script'));

  const human = runQa(['skills', 'show', 'qa-test-automation']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Inputs: test_case, test_data/);
  assert.match(human.stdout, /Outputs: test_script/);

  const contracts = JSON.parse(runQa(['assets', 'validate-contracts', '--json']).stdout);
  assert.equal(contracts.envelope_dir, path.join(ROOT, 'qa-data', 'envelope'));
  assert.equal(contracts.envelope_dir_exists, true);
  for (const [assetType, version] of Object.entries(contracts.payload_versions)) {
    assert.equal(typeof version, 'string', `${assetType} version must not be null`);
    assert.match(version, /^\d+\.\d+\.\d+$/);
  }
});

test('adapter entries must exist and documentation entries must be marked metadata_only', () => {
  const dir = copyEcosystem();
  const bundlePath = path.join(dir, 'skills', 'qa-test-automation', 'bundle.yaml');
  editYaml(bundlePath, (value) => {
    value.adapters[0].entry = 'subskills/does-not-exist/SKILL.md';
    delete value.adapters[1].metadata_only;
  });
  const { report } = loadTemp(dir);
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('adapter-entry-missing'), codes.join(','));
  assert.ok(codes.includes('adapter-metadata-claimed'), codes.join(','));
});
