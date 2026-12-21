import path from 'node:path';
import { style } from '../lib/format.js';
import { loadStore, resolveDataDir, resolveSkillsDir } from '../lib/store.js';
import { validateStore } from '../lib/validate.js';
import { resolveEcosystemRoot } from '../lib/ecosystem.js';
import { buildEcosystemReport, stripInternals } from '../lib/ecosystem-report.js';

const findingKey = (finding) => `${finding.code}|${finding.path ?? ''}|${finding.message}`;

function mergeFindings(primary, secondary) {
  const seen = new Set(primary.map(findingKey));
  const merged = [...primary];
  for (const finding of secondary) {
    const key = findingKey(finding);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(finding);
  }
  return merged;
}

function printSections(sections, stdout) {
  const staticValidation = sections.static_validation;
  stdout.write(
    `Static validation: ${staticValidation.status} · ${staticValidation.errors} error(s), ${staticValidation.warnings} warning(s)\n`,
  );
  for (const [name, detail] of Object.entries(staticValidation.detail ?? {})) {
    stdout.write(
      `  ${name}: ${detail.status} (${detail.errors} error(s), ${detail.warnings} warning(s))\n`,
    );
  }
  const evals = sections.eval_static_checks;
  if (evals) {
    stdout.write(
      `Eval static checks: ${evals.status} · ${evals.pass} pass / ${evals.fail} fail / ${evals.not_run} not_run / ${evals.blocked} blocked / ${evals.insufficient_evidence ?? 0} insufficient_evidence of ${evals.cases}\n`,
    );
  }
  const runtime = sections.runtime_evidence;
  if (runtime) {
    stdout.write(`Runtime evidence: ${runtime.status} — ${runtime.reason}\n`);
  }
}

export function runValidate(positionals, flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const skillsDir = resolveSkillsDir(flags, dataDir, ctx.cwd);
  const store = loadStore(dataDir);
  const report = validateStore(store, {
    includeSkills: true,
    skillsDir,
    projectRoot: path.dirname(dataDir),
  });

  // The skill ecosystem (contracts, bundles, registry, workflows, asset
  // contracts, evals) is validated alongside qa-data. Each dimension keeps its
  // own verdict: static validation, eval static checks and missing runtime
  // evidence are reported separately and never merged into one green light.
  const ecosystemRoot = resolveEcosystemRoot({ cwd: ctx.cwd, dataDir });
  const ecosystem = buildEcosystemReport({ root: ecosystemRoot, dataDir });
  const includesEcosystem = ecosystem.skills.exists;

  const errors = includesEcosystem
    ? mergeFindings(report.errors, ecosystem.errors)
    : report.errors;
  const warnings = includesEcosystem
    ? mergeFindings(report.warnings, ecosystem.warnings)
    : report.warnings;
  const strictEcosystemOk =
    !includesEcosystem ||
    (ecosystem.ok &&
      ecosystem.evals.ok &&
      ecosystem.harness.ok &&
      ecosystem.sections.eval_static_checks.status === 'pass');
  const ok = errors.length === 0 && strictEcosystemOk;
  const status = ok ? 'pass' : includesEcosystem ? ecosystem.status : 'fail';

  const sections = {
    qa_data: {
      status: report.errors.length === 0 ? 'pass' : 'fail',
      errors: report.errors.length,
      warnings: report.warnings.length,
    },
    ...(includesEcosystem
      ? {
          static_validation: ecosystem.sections.static_validation,
          eval_static_checks: ecosystem.sections.eval_static_checks,
          runtime_evidence: ecosystem.sections.runtime_evidence,
        }
      : {}),
  };

  const checked = {
    ...report.checked,
    ...(includesEcosystem
      ? {
          bundles: ecosystem.skills.counts.bundles,
          subskills: ecosystem.skills.counts.subskills,
          eval_cases: ecosystem.skills.counts.eval_cases,
          asset_envelopes: ecosystem.envelopes.counts.total,
          workflows: ecosystem.workflows.items.length,
          harness_checks: ecosystem.harness.checks.length,
        }
      : {}),
  };

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          data_dir: dataDir,
          skills_dir: skillsDir,
          ecosystem_root: ecosystemRoot,
          ok,
          status,
          errors,
          warnings,
          checked,
          snapshot: report.snapshot,
          skills: report.skills,
          ecosystem: includesEcosystem ? stripInternals(ecosystem) : null,
          sections,
        },
        null,
        2,
      )}\n`,
    );
    return ok ? 0 : 1;
  }

  ctx.stdout.write(`${style.bold('QA validation')} — ${dataDir}\n`);
  ctx.stdout.write(
    `Checked: ${checked.assets} assets, ${checked.test_sets} test sets, ${checked.test_plans} plans, ${checked.test_runs} runs, ${checked.evidence} evidence, ${checked.snapshots} snapshots, ${checked.skills} skills\n`,
  );
  if (includesEcosystem) {
    ctx.stdout.write(
      `Ecosystem: ${checked.bundles} bundles, ${checked.subskills} sub-skills, ${checked.eval_cases} eval cases, ${checked.asset_envelopes} asset envelopes, ${checked.workflows} workflows\n`,
    );
  }
  for (const error of errors) {
    ctx.stdout.write(
      `${style.red('ERROR')} [${error.code}] ${error.path || '(root)'}: ${error.message}\n`,
    );
  }
  for (const warning of warnings) {
    ctx.stdout.write(
      `${style.yellow('WARN ')} [${warning.code}] ${warning.path || '(root)'}: ${warning.message}\n`,
    );
  }
  const snapshot = report.snapshot;
  const digestLabel =
    typeof snapshot.current_digest === 'string'
      ? `${snapshot.current_digest.slice(0, 19)}…`
      : '(none)';
  printSections(sections, ctx.stdout);
  if (ok) {
    ctx.stdout.write(
      `${style.green('✔')} Validation passed (static validation and eval static checks; runtime evidence stays NOT_RUN) with ${warnings.length} warning(s)\n`,
    );
    ctx.stdout.write(
      `Snapshots: ${snapshot.total} total · current data digest ${digestLabel}\n`,
    );
  } else {
    ctx.stdout.write(
      `${style.red('✖')} Validation failed (status=${status}): ${errors.length} error(s), ${warnings.length} warning(s)\n`,
    );
  }
  return ok ? 0 : 1;
}
