import { QaError } from '../lib/errors.js';
import { style } from '../lib/format.js';
import { resolveDataDir } from '../lib/store.js';
import { formatTable } from '../lib/util.js';
import { resolveEcosystemRoot } from '../lib/ecosystem.js';
import { buildEcosystemReport, stripInternals } from '../lib/ecosystem-report.js';

const USAGE =
  'Usage: qa skills list [--bundle <id>] [--status <status>] [--json]\n' +
  '       qa skills show <skill-id> [--json]\n' +
  '       qa skills validate [--json]\n' +
  '       qa skills eval --skill <skill-id> | --all [--json]';

function loadReport(flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const root = resolveEcosystemRoot({ cwd: ctx.cwd, dataDir });
  return { report: buildEcosystemReport({ root, dataDir }), root, dataDir };
}

function requireReport(flags, ctx) {
  const { report, root } = loadReport(flags, ctx);
  if (!report.skills.exists) {
    throw new QaError(`No skills directory found under ${root}. Run this from the repository root.`, {
      code: 'skills-dir-missing',
    });
  }
  return { report, root };
}

function runList(positionals, flags, ctx) {
  const { report, root } = requireReport(flags, ctx);
  const bundleFilter = typeof flags.bundle === 'string' ? flags.bundle : null;
  const statusFilter = typeof flags.status === 'string' ? flags.status : null;
  const items = report.skills.summary.bundles
    .filter((bundle) => !bundleFilter || bundle.bundle_id === bundleFilter)
    .flatMap((bundle) =>
      bundle.subskills
        .filter((sub) => !statusFilter || sub.status === statusFilter)
        .map((sub) => ({
          skill_id: sub.skill_id,
          bundle_id: bundle.bundle_id,
          name: sub.name,
          version: sub.version,
          status: sub.status,
          category: sub.category,
          outputs: sub.outputs,
          permissions: {
            propose: sub.permissions?.propose ?? [],
            write: sub.permissions?.write ?? [],
            promote: sub.permissions?.promote ?? [],
          },
          dependencies: sub.dependencies ?? { skills: [], assets: [] },
          eval_cases: sub.eval_cases.length,
        })),
    );

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          root,
          counts: report.skills.counts,
          registry_counts: report.registry.data?.counts ?? null,
          filters: { bundle: bundleFilter, status: statusFilter },
          bundles: report.skills.summary.bundles
            .filter((bundle) => !bundleFilter || bundle.bundle_id === bundleFilter)
            .map((bundle) => ({
              bundle_id: bundle.bundle_id,
              name: bundle.name,
              version: bundle.version,
              status: bundle.status,
              category: bundle.category,
              subskills: bundle.subskills.length,
            })),
          items,
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  }

  if (items.length === 0) {
    ctx.stdout.write('No sub-skills matched.\n');
    return 0;
  }
  const table = formatTable(items, [
    { header: 'SKILL', value: (row) => row.skill_id },
    { header: 'VERSION', value: (row) => row.version },
    { header: 'STATUS', value: (row) => row.status },
    { header: 'CATEGORY', value: (row) => row.category },
    { header: 'OUTPUTS', value: (row) => row.outputs.join(',') },
    { header: 'EVALS', value: (row) => row.eval_cases },
  ]);
  ctx.stdout.write(`${table}\n`);
  ctx.stdout.write(
    `${style.dim(`${items.length} of ${report.skills.counts.subskills} sub-skills · ${report.skills.counts.bundles} bundles · ${report.skills.counts.eval_cases} eval cases`)}\n`,
  );
  return 0;
}

function findSkill(report, skillId) {
  for (const bundle of report.skills.summary.bundles) {
    if (bundle.bundle_id === skillId) return { kind: 'bundle', skill: bundle, bundle };
    const sub = bundle.subskills.find((item) => item.skill_id === skillId || item.id === skillId);
    if (sub) return { kind: 'subskill', skill: sub, bundle };
  }
  return null;
}

function runShow(positionals, flags, ctx) {
  const skillId = positionals[0];
  if (!skillId) throw new QaError(USAGE, { code: 'invalid-usage' });
  const { report, root } = requireReport(flags, ctx);
  const found = findSkill(report, skillId);
  if (!found) {
    throw new QaError(`Unknown skill "${skillId}". Run "qa skills list" to see what exists.`, {
      code: 'unknown-skill',
    });
  }
  const contractSource = found.skill;
  const resolvedSkillId = found.skill.skill_id ?? found.skill.bundle_id;
  const evalCases = report.evals.cases.filter((item) => item.skill_id === resolvedSkillId);

  const payload = {
    root,
    kind: found.kind,
    skill_id: found.skill.skill_id ?? found.skill.bundle_id,
    bundle_id: found.bundle.bundle_id,
    contract: contractSource,
    evals: evalCases.map((item) => ({
      id: item.id,
      title: item.title,
      verdict: item.verdict,
      status: item.status,
      oracle: item.oracle,
      checks: item.checks,
    })),
    runtime_evidence: report.sections.runtime_evidence,
  };

  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 0;
  }

  const lines = [];
  lines.push(`${style.bold(payload.skill_id)} — ${contractSource.name} v${contractSource.version}`);
  lines.push(`Kind: ${found.kind} · Category: ${contractSource.category} · Status: ${contractSource.status}`);
  lines.push(`Objective: ${contractSource.objective ?? '(see contract)'}`);
  lines.push(`Inputs: ${(contractSource.inputs ?? []).join(', ') || '—'}`);
  lines.push(`Outputs: ${(contractSource.outputs ?? []).join(', ') || '—'}`);
  if (found.kind === 'bundle') {
    lines.push(`Sub-skills: ${found.skill.subskills.map((sub) => sub.id).join(', ')}`);
  } else {
    lines.push(`Path: ${contractSource.path}`);
  }
  const permissions = contractSource.permissions;
  lines.push(
    `Permissions: propose=[${(permissions?.propose ?? []).join(', ')}] write=[${(permissions?.write ?? []).join(', ')}] promote=[${(permissions?.promote ?? []).join(', ')}]`,
  );
  const dependencies = contractSource.dependencies ?? { skills: [], assets: [] };
  lines.push(`Dependencies: skills=[${dependencies.skills.join(', ')}] assets=[${dependencies.assets.join(', ')}]`);
  lines.push(`Oracle policy: ${contractSource.oracle_policy ?? '(unknown)'}`);
  if (evalCases.length) {
    lines.push(`Eval cases (static checks only):`);
    for (const item of evalCases) {
      lines.push(`  ${item.verdict === 'PASS' ? '✔' : '✖'} ${item.id} · ${item.verdict}`);
      for (const check of item.checks) {
        if (check.status !== 'PASS') lines.push(`      ${check.status} ${check.id}: ${check.detail}`);
      }
    }
  }
  lines.push(`Runtime evidence: ${report.sections.runtime_evidence.status}`);
  ctx.stdout.write(`${lines.join('\n')}\n`);
  return 0;
}

function printSections(sections, stdout) {
  const staticValidation = sections.static_validation;
  stdout.write(
    `Static validation: ${staticValidation.status} · ${staticValidation.errors} error(s), ${staticValidation.warnings} warning(s)\n`,
  );
  for (const [name, detail] of Object.entries(staticValidation.detail ?? {})) {
    stdout.write(`  ${name}: ${detail.status} (${detail.errors} error(s), ${detail.warnings} warning(s))\n`);
  }
  const evals = sections.eval_static_checks;
  stdout.write(
    `Eval static checks: ${evals.status} · ${evals.pass} pass / ${evals.fail} fail / ${evals.not_run} not_run / ${evals.blocked} blocked / ${evals.insufficient_evidence ?? 0} insufficient_evidence of ${evals.cases}\n`,
  );
  const runtime = sections.runtime_evidence;
  stdout.write(`Runtime evidence: ${runtime.status} — ${runtime.reason}\n`);
}

function runValidate(positionals, flags, ctx) {
  const { report, root } = requireReport(flags, ctx);
  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify({ root, ok: report.ok, ...stripInternals(report) }, null, 2)}\n`,
    );
    return report.ok ? 0 : 1;
  }
  ctx.stdout.write(`${style.bold('Skill ecosystem validation')} — ${root}\n`);
  ctx.stdout.write(
    `Counts: ${report.skills.counts.bundles} bundles, ${report.skills.counts.subskills} sub-skills, ${report.skills.counts.eval_cases} eval cases, ${report.envelopes.counts.total} asset envelopes, ${report.workflows.items.length} workflows\n`,
  );
  for (const error of report.errors) {
    ctx.stdout.write(`${style.red('ERROR')} [${error.code}] ${error.path || '(root)'}: ${error.message}\n`);
  }
  for (const warning of report.warnings) {
    ctx.stdout.write(`${style.yellow('WARN ')} [${warning.code}] ${warning.path || '(root)'}: ${warning.message}\n`);
  }
  printSections(report.sections, ctx.stdout);
  if (report.ok) ctx.stdout.write(`${style.green('✔')} Skill ecosystem validation passed\n`);
  else ctx.stdout.write(`${style.red('✖')} Skill ecosystem validation failed: ${report.errors.length} error(s)\n`);
  return report.ok ? 0 : 1;
}

function runEval(positionals, flags, ctx) {
  const skillId = typeof flags.skill === 'string' ? flags.skill : null;
  if (!skillId && !flags.all) {
    throw new QaError(USAGE, { code: 'invalid-usage' });
  }
  const { report, root } = requireReport(flags, ctx);
  if (skillId && !findSkill(report, skillId)) {
    throw new QaError(`Unknown skill "${skillId}". Run "qa skills list" to see what exists.`, {
      code: 'unknown-skill',
    });
  }
  const evals = report.evals;
  const cases = skillId
    ? evals.cases.filter(
        (item) => item.skill_id === skillId || item.skill_id.startsWith(`${skillId}/`),
      )
    : evals.cases;
  const summary = skillId
    ? {
        total: cases.length,
        pass: cases.filter((item) => item.verdict === 'PASS').length,
        fail: cases.filter((item) => item.verdict === 'FAIL').length,
        not_run: cases.filter((item) => item.verdict === 'NOT_RUN').length,
        blocked: cases.filter((item) => item.verdict === 'BLOCKED').length,
        insufficient_evidence: cases.filter((item) => item.verdict === 'INSUFFICIENT_EVIDENCE').length,
      }
    : evals.summary;
  const summaryStatus =
    summary.fail > 0
      ? 'fail'
      : summary.blocked > 0
        ? 'blocked'
        : summary.not_run > 0
          ? 'not_run'
          : (summary.insufficient_evidence ?? 0) > 0
            ? 'insufficient_evidence'
            : 'pass';
  const checks = skillId
    ? cases
        .flatMap((item) => item.checks)
        .reduce(
          (counts, check) => {
            counts.total += 1;
            counts[check.status.toLowerCase()] = (counts[check.status.toLowerCase()] ?? 0) + 1;
            return counts;
          },
          { total: 0, pass: 0, fail: 0, not_run: 0, blocked: 0, insufficient_evidence: 0 },
        )
    : evals.checks;
  const ok =
    summary.fail === 0 &&
    summary.not_run === 0 &&
    summary.blocked === 0 &&
    (summary.insufficient_evidence ?? 0) === 0;

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          root,
          ok,
          status: summaryStatus,
          skill: skillId,
          summary: { ...summary, status: summaryStatus },
          checks,
          unsupported_check_types: evals.unsupported_check_types,
          runtime_evidence: report.sections.runtime_evidence,
          cases,
        },
        null,
        2,
      )}\n`,
    );
    return ok ? 0 : 1;
  }

  ctx.stdout.write(`${style.bold('Eval static checks')} — ${root}\n`);
  for (const item of cases) {
    const tone = item.verdict === 'PASS' ? style.green : style.red;
    ctx.stdout.write(`${tone(item.verdict.padEnd(7))} ${item.id} · ${item.title}\n`);
    for (const check of item.checks) {
      if (check.status === 'PASS') continue;
      ctx.stdout.write(`        ${check.status} ${check.id}: ${check.detail}\n`);
    }
  }
  ctx.stdout.write(
    `Summary: ${summary.pass} pass / ${summary.fail} fail / ${summary.not_run} not_run / ${summary.blocked} blocked of ${summary.total} cases (${summary.insufficient_evidence ?? 0} insufficient_evidence, status=${summaryStatus})\n`,
  );
  ctx.stdout.write(
    `Checks: ${checks.pass} pass / ${checks.fail} fail / ${checks.not_run} not_run / ${checks.blocked} blocked of ${checks.total} (${checks.insufficient_evidence ?? 0} insufficient_evidence)\n`,
  );
  ctx.stdout.write(
    `Oracle policy: static_only — no model or live evaluation was run, and none is claimed.\n`,
  );
  ctx.stdout.write(
    `Runtime evidence: ${report.sections.runtime_evidence.status} — ${report.sections.runtime_evidence.reason}\n`,
  );
  return ok ? 0 : 1;
}

export function runSkills(positionals, flags, ctx) {
  const subcommand = positionals[0];
  const rest = positionals.slice(1);
  switch (subcommand) {
    case 'list':
      return runList(rest, flags, ctx);
    case 'show':
      return runShow(rest, flags, ctx);
    case 'validate':
      return runValidate(rest, flags, ctx);
    case 'eval':
      return runEval(rest, flags, ctx);
    default:
      throw new QaError(USAGE, { code: 'invalid-usage' });
  }
}
