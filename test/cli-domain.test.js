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

function freshProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-domain-'));
  assert.equal(runQa(['init'], dir).status, 0);
  fs.cpSync(path.join(ROOT, 'qa-data', 'envelope'), path.join(dir, 'qa-data', 'envelope'), {
    recursive: true,
  });
  return dir;
}

test('the default help leads with QA commands and buries skills under developer/internal', () => {
  const help = runQa(['--help'], ROOT);
  assert.equal(help.status, 0);
  const text = help.stdout;

  // Every documented primary entry point is present.
  for (const command of [
    'overview [--json]',
    'risk report [--json]',
    'gate check [--strict] [--json]',
    'requirements list',
    'scenarios list',
    'cases list',
    'sets list',
    'sets resolve <setId>',
    'plans list',
    'plans resolve <planId>',
    'runs list',
    'failures list',
    'evidence list',
    'validate',
    'serve',
  ]) {
    assert.ok(text.includes(command), `help is missing the entry point "${command}"`);
  }

  const firstSkillMention = text.search(/skills list|skills show|skills eval/);
  const developerSection = text.indexOf('Developer / internal');
  assert.ok(developerSection > 0, 'help has a clearly separated developer/internal section');
  assert.ok(
    firstSkillMention > developerSection,
    'the skills commands only appear inside the developer/internal section',
  );
  const commandsBeforeDeveloper = text.slice(0, developerSection);
  assert.doesNotMatch(
    commandsBeforeDeveloper,
    /^\s{2}(skills|workflow)\b/m,
    'no skills or workflow command is presented as a primary QA command',
  );
  assert.ok(
    text.indexOf('overview [--json]') < text.indexOf('skills list'),
    'the QA overview comes before any skill command',
  );
});

test('skills commands still work and are labelled internal', () => {
  const list = runQa(['skills', 'list', '--json'], ROOT);
  assert.equal(list.status, 0, list.stderr);
  assert.equal(JSON.parse(list.stdout).counts.bundles, 9);

  const summary = runQa(['overview', '--json'], ROOT);
  assert.equal(summary.status, 0, summary.stderr);
  const payload = JSON.parse(summary.stdout);
  assert.equal(payload.project, 'agentic-qa-skills');
  assert.equal(payload.gate.passed, false);
  assert.equal(payload.objects.requirements, 2);
});

test('qa overview and qa dashboard report the same QA quality overview', () => {
  const overview = runQa(['overview'], ROOT);
  assert.equal(overview.status, 0, overview.stderr);
  assert.match(overview.stdout, /QA overview/);
  assert.match(overview.stdout, /Release gate: BLOCKED/);
  assert.match(overview.stdout, /requirements & rules: 2 · scenarios: 3/);
  assert.match(overview.stdout, /Failures & defects: 2 open of 3/);

  const dashboard = runQa(['dashboard'], ROOT);
  assert.equal(dashboard.status, 0, dashboard.stderr);
  assert.match(dashboard.stdout, /QA overview/);

  const viaDashboard = runQa(['dashboard', '--json'], ROOT);
  const viaOverview = runQa(['overview', '--json'], ROOT);
  assert.equal(
    JSON.parse(viaDashboard.stdout).objects.total,
    JSON.parse(viaOverview.stdout).objects.total,
  );
});

test('qa requirements, scenarios and cases list the QA corpus with filters', () => {
  const requirements = runQa(['requirements', 'list', '--json'], ROOT);
  assert.equal(requirements.status, 0, requirements.stderr);
  const reqPayload = JSON.parse(requirements.stdout);
  assert.equal(reqPayload.kind, 'requirements');
  assert.equal(reqPayload.total, 2);
  assert.equal(reqPayload.corpus_exists, true);
  const requirement = reqPayload.items.find((item) => item.asset_id === 'req-mfa-challenge-timeout');
  assert.equal(requirement.kind, 'requirement');
  assert.equal(requirement.priority, 'critical');
  assert.equal(requirement.covered, true);
  assert.equal(requirement.scenarios.length, 3);
  assert.equal(requirement.test_cases.length, 2);

  const rulesOnly = runQa(['requirements', 'list', '--kind', 'business_rule', '--json'], ROOT);
  assert.equal(JSON.parse(rulesOnly.stdout).count, 1);
  assert.equal(
    JSON.parse(rulesOnly.stdout).items[0].asset_id,
    'rule-mfa-challenge-window',
  );

  const gaps = runQa(['requirements', 'list', '--gap'], ROOT);
  assert.equal(gaps.status, 0);
  assert.match(gaps.stdout, /No requirements or business rules/);

  const humanRequirements = runQa(['requirements', 'list'], ROOT);
  assert.equal(humanRequirements.status, 0);
  assert.match(humanRequirements.stdout, /req-mfa-challenge-timeout/);
  assert.match(humanRequirements.stdout, /2 of 2 requirements & rules/);

  const scenarios = runQa(['scenarios', 'list', '--json'], ROOT);
  assert.equal(scenarios.status, 0, scenarios.stderr);
  const scenarioPayload = JSON.parse(scenarios.stdout);
  assert.equal(scenarioPayload.count, 3);
  const boundary = scenarioPayload.items.find(
    (item) => item.asset_id === 'scn-mfa-challenge-expires-at-boundary',
  );
  assert.deepEqual(boundary.derived_from, ['rule-mfa-challenge-window']);
  assert.equal(boundary.test_cases.length, 2);
  assert.equal(boundary.scenario_type, 'edge_case');

  const scenariosByTag = runQa(['scenarios', 'list', '--tag', 'boundary', '--json'], ROOT);
  assert.equal(JSON.parse(scenariosByTag.stdout).count, 1);

  const cases = runQa(['cases', 'list', '--json'], ROOT);
  assert.equal(cases.status, 0, cases.stderr);
  const casePayload = JSON.parse(cases.stdout);
  assert.equal(casePayload.total, 3);
  assert.deepEqual(
    casePayload.items.map((item) => item.kind).sort(),
    ['test_case', 'test_case', 'test_script'],
  );
  const script = casePayload.items.find((item) => item.kind === 'test_script');
  assert.deepEqual(script.covers, ['tc-mfa-challenge-expired-api']);

  const casesOnly = runQa(['cases', 'list', '--kind', 'test_case', '--json'], ROOT);
  assert.equal(JSON.parse(casesOnly.stdout).count, 2);

  const humanCases = runQa(['cases', 'list'], ROOT);
  assert.equal(humanCases.status, 0);
  assert.match(humanCases.stdout, /tc-mfa-challenge-expired-api/);

  const wrongSub = runQa(['cases', 'show'], ROOT);
  assert.equal(wrongSub.status, 1);
  assert.match(wrongSub.stderr, /Usage: qa cases list/);
});

test('qa sets, runs, failures and evidence are filterable domain commands', () => {
  const sets = runQa(['sets', 'list', '--json'], ROOT);
  assert.equal(sets.status, 0, sets.stderr);
  const setsPayload = JSON.parse(sets.stdout);
  assert.equal(setsPayload.count, 5);
  assert.ok(setsPayload.items.every((item) => item.ok));

  const setsByTag = runQa(['sets', 'list', '--tag', 'regression', '--json'], ROOT);
  assert.ok(JSON.parse(setsByTag.stdout).count >= 1);

  const resolvedSet = runQa(
    ['sets', 'resolve', 'ts-component-regression', '--param', 'component=auth-service', '--json'],
    ROOT,
  );
  assert.equal(resolvedSet.status, 0, resolvedSet.stderr);
  const resolvedPayload = JSON.parse(resolvedSet.stdout);
  assert.equal(resolvedPayload.ok, true);
  assert.equal(resolvedPayload.count, 3);

  const allSets = runQa(['sets', 'resolve', '--all', '--json'], ROOT);
  assert.equal(allSets.status, 0, allSets.stderr);
  assert.equal(JSON.parse(allSets.stdout).count, 5);

  const unknownSet = runQa(['sets', 'resolve', 'ts-ghost'], ROOT);
  assert.equal(unknownSet.status, 1);
  assert.match(unknownSet.stderr, /Unknown test set "ts-ghost"/);

  const humanSet = runQa(['sets', 'resolve', 'ts-smoke'], ROOT);
  assert.equal(humanSet.status, 0);
  assert.match(humanSet.stdout, /Test set ts-smoke/);
  assert.match(humanSet.stdout, /result:/);

  const runs = runQa(['runs', 'list', '--json'], ROOT);
  assert.equal(runs.status, 0, runs.stderr);
  const runsPayload = JSON.parse(runs.stdout);
  assert.equal(runsPayload.count, 5);
  assert.equal(runsPayload.items.at(-1).id, 'run-2026-12-19-01');
  const failedRuns = runQa(['runs', 'list', '--status', 'failed', '--json'], ROOT);
  assert.equal(JSON.parse(failedRuns.stdout).count, 2);

  const failures = runQa(['failures', 'list', '--json'], ROOT);
  assert.equal(failures.status, 0, failures.stderr);
  const failuresPayload = JSON.parse(failures.stdout);
  assert.equal(failuresPayload.total, 3);
  assert.equal(failuresPayload.open, 2);
  assert.equal(failuresPayload.defects.length, 1);
  assert.equal(failuresPayload.defects[0].severity, 'critical');
  const openFailures = runQa(['failures', 'list', '--open', '--json'], ROOT);
  assert.equal(JSON.parse(openFailures.stdout).count, 2);
  const componentFailures = runQa(
    ['failures', 'list', '--component', 'auth-service', '--json'],
    ROOT,
  );
  assert.equal(JSON.parse(componentFailures.stdout).count, 1);
  const humanFailures = runQa(['failures', 'list'], ROOT);
  assert.match(humanFailures.stdout, /Defects \(1\)/);

  const evidence = runQa(['evidence', 'list', '--json'], ROOT);
  assert.equal(evidence.status, 0, evidence.stderr);
  const evidencePayload = JSON.parse(evidence.stdout);
  assert.equal(evidencePayload.total, 20);
  assert.equal(evidencePayload.evidence_assets.count, 2);
  const logs = runQa(['evidence', 'list', '--kind', 'log', '--json'], ROOT);
  assert.equal(JSON.parse(logs.stdout).count, 1);
  const runEvidence = runQa(
    ['evidence', 'list', '--run', 'run-2026-12-17-01', '--json'],
    ROOT,
  );
  assert.equal(JSON.parse(runEvidence.stdout).count, 4);
});

test('qa risk report and qa gate check report the QA verdict honestly', () => {
  const risk = runQa(['risk', 'report', '--json'], ROOT);
  assert.equal(risk.status, 0, risk.stderr);
  const riskPayload = JSON.parse(risk.stdout);
  assert.equal(riskPayload.status, 'fail');
  assert.equal(riskPayload.risk.high_risk_uncovered, 2);
  assert.equal(riskPayload.coverage.overall_percent, 50);
  assert.equal(riskPayload.requirements.covered, 2);
  assert.equal(riskPayload.requirements.coverage_percent, 100);
  assert.equal(riskPayload.blockers.length, 2);
  assert.equal(riskPayload.corpus.total, 12);

  const humanRisk = runQa(['risk', 'report'], ROOT);
  assert.equal(humanRisk.status, 0);
  assert.match(humanRisk.stdout, /High-risk uncovered: 2 of 8/);
  assert.match(humanRisk.stdout, /Requirement coverage: 2\/2 traced \(100%\)/);

  const gate = runQa(['gate', 'check', '--json'], ROOT);
  assert.equal(gate.status, 0, 'the gate reports its verdict without failing the shell by default');
  const gatePayload = JSON.parse(gate.stdout);
  assert.equal(gatePayload.passed, false);
  assert.equal(gatePayload.status, 'fail');
  assert.equal(gatePayload.summary.total, 7);
  assert.equal(gatePayload.summary.pass, 5);
  assert.deepEqual(
    gatePayload.checks.filter((item) => item.status === 'fail').map((item) => item.id),
    ['no-open-failures', 'high-risk-covered'],
  );
  assert.match(gatePayload.policy.scope, /internal skill linting is not part of the release gate/);

  const strictGate = runQa(['gate', 'check', '--strict'], ROOT);
  assert.equal(strictGate.status, 1, '--strict turns a blocked gate into a non-zero exit');
  assert.match(strictGate.stdout, /Release gate/);
  assert.match(strictGate.stdout, /Blockers \(2\)/);

  const wrongSub = runQa(['gate', 'open'], ROOT);
  assert.equal(wrongSub.status, 1);
  assert.match(wrongSub.stderr, /Usage: qa gate check/);
});

test('a project with no QA asset corpus degrades gracefully instead of failing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-domain-empty-'));
  assert.equal(runQa(['init'], dir).status, 0);

  const requirements = runQa(['requirements', 'list', '--json'], dir);
  assert.equal(requirements.status, 0, requirements.stderr);
  const payload = JSON.parse(requirements.stdout);
  assert.equal(payload.corpus_exists, false);
  assert.equal(payload.count, 0);

  const human = runQa(['requirements', 'list'], dir);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /No QA asset corpus yet/);

  const gate = runQa(['gate', 'check', '--json'], dir);
  assert.equal(gate.status, 0, gate.stderr);
  const gatePayload = JSON.parse(gate.stdout);
  assert.deepEqual(
    gatePayload.checks.filter((item) => item.status === 'skipped').map((item) => item.id),
    ['qa-asset-contracts', 'requirement-traceability'],
  );

  const risk = runQa(['risk', 'report', '--json'], dir);
  assert.equal(risk.status, 0, risk.stderr);
  assert.equal(JSON.parse(risk.stdout).requirements.total, 0);
});

test('domain commands fail cleanly when qa-data is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-domain-missing-'));
  for (const args of [
    ['overview'],
    ['requirements', 'list'],
    ['cases', 'list'],
    ['sets', 'list'],
    ['runs', 'list'],
    ['failures', 'list'],
    ['evidence', 'list'],
    ['risk', 'report'],
    ['gate', 'check'],
  ]) {
    const result = runQa(args, dir);
    assert.equal(result.status, 1, `qa ${args.join(' ')} should fail without qa-data`);
    assert.match(result.stderr, /QA data directory not found/);
  }
});
