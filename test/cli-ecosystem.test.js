import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'qa.js');

function runQa(args, cwd = ROOT) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function copyEcosystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-cli-eco-'));
  for (const name of ['skills', 'contracts', 'registry', 'workflows', 'qa-data']) {
    fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

test('qa skills list reports bundles, sub-skills and filters', () => {
  const all = runQa(['skills', 'list', '--json']);
  assert.equal(all.status, 0, all.stderr);
  const payload = JSON.parse(all.stdout);
  assert.equal(payload.counts.bundles, 9);
  assert.equal(payload.counts.subskills, 28);
  assert.equal(payload.items.length, 28);
  assert.equal(payload.registry_counts.bundles, 9);
  const automation = payload.items.find((item) => item.skill_id === 'qa-test-automation/test-automation-generation');
  assert.deepEqual(automation.outputs, ['test_script']);
  assert.deepEqual(automation.permissions.write, ['test_script']);

  const scoped = JSON.parse(runQa(['skills', 'list', '--bundle', 'qa-dashboard', '--json']).stdout);
  assert.equal(scoped.items.length, 1);
  assert.equal(scoped.items[0].skill_id, 'qa-dashboard/qa-console-review');

  const deprecated = JSON.parse(runQa(['skills', 'list', '--status', 'deprecated', '--json']).stdout);
  assert.equal(deprecated.items.length, 0);

  const human = runQa(['skills', 'list', '--bundle', 'qa-test-intelligence']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /qa-test-intelligence\/impact-analysis/);
  assert.match(human.stdout, /3 of 28 sub-skills/);
});

test('qa skills show prints a bundle or sub-skill and fails clearly for unknown ids', () => {
  const sub = runQa(['skills', 'show', 'qa-requirement-intelligence/business-rule-extraction', '--json']);
  assert.equal(sub.status, 0, sub.stderr);
  const payload = JSON.parse(sub.stdout);
  assert.equal(payload.kind, 'subskill');
  assert.equal(payload.skill_id, 'qa-requirement-intelligence/business-rule-extraction');
  assert.equal(payload.contract.permissions.propose[0], 'business_rule');
  assert.ok(payload.evals.length >= 2);
  for (const evalCase of payload.evals) assert.equal(evalCase.verdict, 'PASS');
  assert.equal(payload.runtime_evidence.status, 'NOT_RUN');

  const bundle = JSON.parse(runQa(['skills', 'show', 'qa-test-automation', '--json']).stdout);
  assert.equal(bundle.kind, 'bundle');
  assert.equal(bundle.contract.subskills.length, 1);

  const human = runQa(['skills', 'show', 'qa-failure-intelligence/failure-triage']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Oracle policy: static_only/);
  assert.match(human.stdout, /Runtime evidence: NOT_RUN/);

  const unknown = runQa(['skills', 'show', 'qa-nope/nothing']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown skill "qa-nope\/nothing"/);
});

test('qa skills validate separates static validation, eval checks and missing runtime evidence', () => {
  const result = runQa(['skills', 'validate', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.skills.counts.bundles, 9);
  assert.equal(report.skills.counts.subskills, 28);
  assert.equal(report.sections.static_validation.status, 'pass');
  assert.equal(report.sections.eval_static_checks.status, 'pass');
  assert.equal(report.sections.runtime_evidence.status, 'NOT_RUN');
  assert.match(report.sections.runtime_evidence.reason, /No runtime execution/);
  assert.ok(Array.isArray(report.sections.runtime_evidence.assets_without_runtime_evidence));

  const human = runQa(['skills', 'validate']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Static validation: pass/);
  assert.match(human.stdout, /Eval static checks: pass/);
  assert.match(human.stdout, /Runtime evidence: NOT_RUN/);
});

test('qa skills validate exits 1 when a contract breaks', () => {
  const dir = copyEcosystem();
  const contractPath = path.join(
    dir,
    'skills',
    'qa-scenario-engineering',
    'subskills',
    'scenario-generation',
    'skill.yaml',
  );
  fs.writeFileSync(
    contractPath,
    fs.readFileSync(contractPath, 'utf8').replace('  - scenario\n', '  - not_an_asset_type\n'),
  );

  const result = runQa(['skills', 'validate', '--json'], dir);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => error.code === 'skill-contract-invalid'));
});

test('qa skills eval runs every case, honours --skill and never reports not_run as pass', () => {
  const all = runQa(['skills', 'eval', '--all', '--json']);
  assert.equal(all.status, 0, all.stderr);
  const report = JSON.parse(all.stdout);
  assert.equal(report.summary.total, 65);
  assert.equal(report.summary.pass, 65);
  assert.equal(report.summary.fail, 0);
  assert.equal(report.summary.not_run, 0);
  assert.equal(report.summary.blocked, 0);
  assert.ok(report.checks.total > report.summary.total);
  assert.deepEqual(report.unsupported_check_types, []);
  for (const evalCase of report.cases) {
    assert.equal(evalCase.oracle, 'static_only');
    assert.equal(evalCase.status, 'static');
  }

  const scoped = runQa(['skills', 'eval', '--skill', 'qa-test-intelligence/test-set-curation', '--json']);
  assert.equal(scoped.status, 0, scoped.stderr);
  const scopedReport = JSON.parse(scoped.stdout);
  assert.equal(scopedReport.summary.total, 2);
  assert.equal(scopedReport.skill, 'qa-test-intelligence/test-set-curation');

  const human = runQa(['skills', 'eval', '--all']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /65 pass \/ 0 fail \/ 0 not_run \/ 0 blocked of 65 cases/);
  assert.match(human.stdout, /no model or live evaluation was run/);

  const usage = runQa(['skills', 'eval']);
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /qa skills eval --skill <skill-id> \| --all/);
});

test('qa assets validate-contracts reports envelope, lifecycle and coverage stats', () => {
  const result = runQa(['assets', 'validate-contracts', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.contract_version, '1.0.0');
  assert.equal(report.payload_schemas.length, 8);
  assert.equal(report.counts.total, 12);
  assert.equal(report.traceability.totals.coverage_percent, 100);
  assert.equal(report.counts.by_lifecycle.draft, 1);
  assert.equal(report.counts.by_lifecycle.trusted, 1);
  assert.equal(report.runtime_evidence.status, 'NOT_RUN');

  const human = runQa(['assets', 'validate-contracts']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Traceability: 1\/1 requirements covered \(100%\)/);
  assert.match(human.stdout, /Asset contracts valid/);
});

test('qa workflow show and validate expose stages, gates and return paths', () => {
  const show = runQa(['workflow', 'show', 'requirement-to-qa-assets', '--json']);
  assert.equal(show.status, 0, show.stderr);
  const payload = JSON.parse(show.stdout);
  assert.equal(payload.workflow.stages.length, 5);
  for (const stage of payload.workflow.stages) {
    assert.ok(stage.gate.id);
    assert.ok(stage.gate.checks.length > 0);
    assert.ok('return_to' in stage.on_fail);
  }

  const human = runQa(['workflow', 'show', 'change-to-test-execution']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /execution-planning — Execution Planning/);
  assert.match(human.stdout, /on fail: return_to=/);

  const validate = runQa(['workflow', 'validate', '--json']);
  assert.equal(validate.status, 0, validate.stderr);
  const report = JSON.parse(validate.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.workflows.length, 2);

  const unknown = runQa(['workflow', 'show', 'nope']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown workflow "nope"/);
});

test('qa validate reports qa-data, static validation, eval checks and runtime evidence separately', () => {
  const result = runQa(['validate', '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.checked.skills, 9);
  assert.equal(report.checked.bundles, 9);
  assert.equal(report.checked.subskills, 28);
  assert.equal(report.checked.eval_cases, 65);
  assert.equal(report.checked.asset_envelopes, 12);
  assert.equal(report.checked.workflows, 2);
  assert.equal(report.sections.qa_data.status, 'pass');
  assert.equal(report.sections.static_validation.status, 'pass');
  assert.equal(report.sections.eval_static_checks.status, 'pass');
  assert.equal(report.sections.runtime_evidence.status, 'NOT_RUN');
  assert.equal(report.ecosystem.ok, true);
  assert.equal(report.checked.harness_checks, 8);
  assert.equal(report.sections.static_validation.detail.harness.status, 'pass');
  assert.deepEqual(
    report.sections.static_validation.detail.harness.checks.map((check) => check.id),
    [
      'lint-skills',
      'validate-contracts',
      'check-registry',
      'check-dependencies',
      'check-traceability',
      'check-evidence',
      'check-versions',
      'run-evals',
    ],
  );

  const human = runQa(['validate']);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Ecosystem: 9 bundles, 28 sub-skills, 65 eval cases/);
  assert.match(human.stdout, /Runtime evidence: NOT_RUN/);
});

test('qa validate stays green for a fresh project without skills, contracts or registry', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-cli-fresh-'));
  assert.equal(runQa(['init'], dir).status, 0);
  const result = runQa(['validate', '--json'], dir);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.ok(report.warnings.some((warning) => warning.code === 'skills-dir-missing'));
});
