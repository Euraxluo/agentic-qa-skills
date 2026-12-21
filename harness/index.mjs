#!/usr/bin/env node
/**
 * Deterministic QA skill ecosystem harness.
 *
 * Every check here is static and offline: it reads the repository, validates
 * contracts, cross-checks the registry against disk and runs each eval case's
 * static checks. Nothing executes tests, calls a model or reaches the network.
 * A state that was not computed is reported as NOT_RUN / BLOCKED, never PASS.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEcosystemReport } from '../src/lib/ecosystem-report.js';
import { CHECK_STATUS } from '../src/lib/evals.js';
import {
  HARNESS_CHECKS,
  evalFindings,
  runHarnessChecks,
} from '../src/lib/harness-checks.js';

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HARNESS_DIR, '..');

/** Run every harness check over a repository root. */
export function runHarness({ root = REPO_ROOT, dataDir, skillId } = {}) {
  const report = buildEcosystemReport({ root, dataDir, skillId });
  const { checks, errors } = runHarnessChecks(report);
  return {
    ok: errors.length === 0,
    root: report.root,
    checks,
    sections: report.sections,
    evals: report.evals,
    report,
  };
}

export function runNamedCheck(name, options = {}) {
  if (!HARNESS_CHECKS[name]) {
    throw new Error(
      `Unknown harness check "${name}". Known: ${Object.keys(HARNESS_CHECKS).join(', ')}`,
    );
  }
  const result = runHarness(options);
  const check = result.checks.find((item) => item.id === name);
  return { check, sections: result.sections, ok: check.status === 'pass' };
}

/** Deterministic package check used by every sub-skill's scripts/check.mjs. */
export function runSubskillChecks(skillId, { root = REPO_ROOT, dataDir } = {}) {
  const report = buildEcosystemReport({ root, dataDir, skillId });
  const matchesPath = (item) =>
    typeof item.path === 'string' &&
    (item.path.startsWith(`skills/${skillId}/`) || item.path === `skills/${skillId}`);
  const scopedEvals = {
    cases: report.evals.cases.filter(
      (item) => item.skill_id === skillId || item.skill_id.startsWith(`${skillId}/`),
    ),
  };
  const findings = [
    ...[...report.skills.errors, ...report.errors, ...evalFindings(scopedEvals)]
      .filter(matchesPath)
      .map((item) => ({ level: 'error', ...item })),
    ...report.skills.warnings.filter(matchesPath).map((item) => ({ level: 'warn', ...item })),
  ];
  const checks = scopedEvals.cases.reduce((total, item) => total + item.checks.length, 0);
  return { skill_id: skillId, checks, findings };
}

function printCheck(check) {
  const label = check.status === 'pass' ? '\u2714' : '\u2716';
  process.stdout.write(
    `${label} ${check.id} — ${check.status}: ${check.errors.length} error(s), ${check.warnings.length} warning(s)\n`,
  );
  for (const item of check.errors) {
    process.stdout.write(`  ERROR [${item.code}] ${item.path ?? '(root)'}: ${item.message}\n`);
  }
  for (const item of check.warnings) {
    process.stdout.write(`  WARN  [${item.code}] ${item.path ?? '(root)'}: ${item.message}\n`);
  }
}

/** Entrypoint shared by the standalone harness scripts. */
export function runHarnessCli(names, { root = REPO_ROOT, dataDir, json = false } = {}) {
  const list = Array.isArray(names) ? names : [names];
  const result = runHarness({ root, dataDir });
  const selected = result.checks.filter(
    (check) => list.includes('all') || list.includes(check.id),
  );
  if (json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          root: result.root,
          ok: selected.every((check) => check.status === 'pass'),
          checks: selected,
          sections: result.sections,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    for (const check of selected) printCheck(check);
    process.stdout.write(
      `Static validation: ${selected.map((check) => `${check.id}=${check.status}`).join(' ')}\n`,
    );
    process.stdout.write(
      `Eval static checks: ${result.evals.summary.pass} pass / ${result.evals.summary.fail} fail / ${result.evals.summary.not_run} not_run / ${result.evals.summary.blocked} blocked / ${result.evals.summary.insufficient_evidence ?? 0} insufficient_evidence (status=${result.evals.summary.status})\n`,
    );
    process.stdout.write(
      `Runtime evidence: ${result.sections.runtime_evidence.status} — ${result.sections.runtime_evidence.reason}\n`,
    );
  }
  return selected.every((check) => check.status === 'pass') ? 0 : 1;
}

export function parseHarnessArgs(argv = process.argv.slice(2)) {
  const options = { json: argv.includes('--json') };
  const rootFlag = argv.indexOf('--root');
  if (rootFlag !== -1 && argv[rootFlag + 1]) options.root = path.resolve(argv[rootFlag + 1]);
  const dataFlag = argv.indexOf('--data-dir');
  if (dataFlag !== -1 && argv[dataFlag + 1]) options.dataDir = path.resolve(argv[dataFlag + 1]);
  return options;
}

export { CHECK_STATUS, HARNESS_CHECKS, buildEcosystemReport };
