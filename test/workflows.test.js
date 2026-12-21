import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, ecosystemPaths } from '../src/lib/ecosystem.js';
import { loadSkillTree } from '../src/lib/skill-bundles.js';
import { loadWorkflows } from '../src/lib/workflows.js';
import { parseYaml, stringifyYaml } from '../src/lib/yaml.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-wf-'));
  for (const name of ['skills', 'contracts', 'workflows']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  const paths = ecosystemPaths(dir, path.join(dir, 'qa-data'));
  const tree = loadSkillTree(paths);
  void loadContracts(paths);
  return { dir, paths, tree };
}

const workflowFile = (dir, id) => path.join(dir, 'workflows', `${id}.yaml`);

function mutateWorkflow(dir, id, mutate) {
  const file = workflowFile(dir, id);
  const data = parseYaml(fs.readFileSync(file, 'utf8'));
  mutate(data);
  fs.writeFileSync(file, stringifyYaml(data));
}

test('the shipped workflows validate and cover the required stages', () => {
  const { paths, tree } = setup();
  const report = loadWorkflows(paths, { tree });
  assert.deepEqual(report.errors, []);
  assert.equal(report.workflows.length, 2);

  const requirement = report.workflows.find((item) => item.id === 'requirement-to-qa-assets');
  assert.ok(requirement);
  assert.deepEqual(
    requirement.data.stages.map((stage) => stage.actor),
    ['Requirement Analyst', 'Scenario Designer', 'Test Designer', 'QA Critic', 'Asset Governor'],
  );
  for (const stage of requirement.data.stages) {
    assert.ok(stage.inputs, `${stage.id} needs inputs`);
    assert.ok(stage.outputs, `${stage.id} needs outputs`);
    assert.ok(stage.skills.length > 0, `${stage.id} needs skills`);
    assert.equal(stage.gate.type, 'deterministic', `${stage.id} needs a deterministic gate`);
    assert.ok(stage.gate.checks.length > 0);
    assert.ok('return_to' in stage.on_fail, `${stage.id} needs an explicit return path`);
    assert.ok(stage.on_fail.conditions.length > 0);
    assert.ok(stage.on_fail.rework_actions.length > 0);
  }
  assert.equal(requirement.data.stages[0].on_fail.return_to, null);
  assert.equal(requirement.data.stages[1].on_fail.return_to, 'requirement-analysis');

  const change = report.workflows.find((item) => item.id === 'change-to-test-execution');
  assert.ok(change);
  assert.deepEqual(
    change.data.stages.map((stage) => stage.id),
    [
      'impact-analysis',
      'test-set-curation',
      'execution-planning',
      'execution',
      'failure-analysis',
      'asset-evolution',
    ],
  );
  for (const stage of change.data.stages) {
    assert.ok(stage.on_fail.return_to === null || change.stageIds.includes(stage.on_fail.return_to));
  }
});

test('a workflow that returns forward in time is rejected', () => {
  const { dir, paths, tree } = setup();
  mutateWorkflow(dir, 'requirement-to-qa-assets', (data) => {
    data.stages[1].on_fail.return_to = 'governance';
  });
  const report = loadWorkflows(paths, { tree });
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('stage-return-target-forward'), codes.join(','));
});

test('a stage that references an unknown skill or omits a gate is rejected', () => {
  const { dir, paths, tree } = setup();
  mutateWorkflow(dir, 'requirement-to-qa-assets', (data) => {
    data.stages[2].skills = ['qa-test-design/ghost-skill'];
    delete data.stages[2].on_fail;
    data.stages[2].gate.checks = [];
  });
  const report = loadWorkflows(paths, { tree });
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('stage-skill-unresolved'), codes.join(','));
  assert.ok(codes.includes('stage-field-missing'), codes.join(','));
  assert.ok(codes.includes('gate-no-checks'), codes.join(','));
});

test('stage outputs must be producible by the stage skills', () => {
  const { dir, paths, tree } = setup();
  mutateWorkflow(dir, 'change-to-test-execution', (data) => {
    data.stages[0].outputs.asset_types = ['test_script'];
  });
  const report = loadWorkflows(paths, { tree });
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('stage-output-unproduced'), codes.join(','));
});

test('a workflow without any deterministic gate is rejected', () => {
  const { dir, paths, tree } = setup();
  mutateWorkflow(dir, 'requirement-to-qa-assets', (data) => {
    for (const stage of data.stages) stage.gate.type = 'manual';
  });
  const report = loadWorkflows(paths, { tree });
  assert.ok(
    report.errors.some((error) => error.code === 'workflow-without-deterministic-gate'),
    report.errors.map((error) => error.code).join(','),
  );
});

test('workflow file names, ids and artifact contracts are enforced', () => {
  const { dir, paths, tree } = setup();
  const file = workflowFile(dir, 'requirement-to-qa-assets');
  const data = parseYaml(fs.readFileSync(file, 'utf8'));
  data.id = 'renamed-workflow';
  data.artifact_contracts = ['contracts/does-not-exist.schema.json'];
  fs.writeFileSync(path.join(dir, 'workflows', 'workflow-with-odd-name.yaml'), stringifyYaml(data));
  fs.rmSync(file);
  const report = loadWorkflows(paths, { tree });
  const codes = report.errors.map((error) => error.code);
  assert.ok(codes.includes('workflow-id-mismatch'), codes.join(','));
  assert.ok(codes.includes('workflow-artifact-contract-missing'), codes.join(','));
});
