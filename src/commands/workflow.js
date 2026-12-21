import { QaError } from '../lib/errors.js';
import { style } from '../lib/format.js';
import { resolveDataDir } from '../lib/store.js';
import { resolveEcosystemRoot } from '../lib/ecosystem.js';
import { buildEcosystemReport } from '../lib/ecosystem-report.js';

const USAGE = 'Usage: qa workflow show <workflow-id> [--json]\n       qa workflow validate [--json]';

function loadReport(flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const root = resolveEcosystemRoot({ cwd: ctx.cwd, dataDir });
  return { report: buildEcosystemReport({ root, dataDir }), root };
}

function runShow(positionals, flags, ctx) {
  const workflowId = positionals[0];
  if (!workflowId) throw new QaError(USAGE, { code: 'invalid-usage' });
  const { report, root } = loadReport(flags, ctx);
  const workflow = report.workflows.items.find((item) => item.id === workflowId);
  if (!workflow) {
    const known = report.workflows.items.map((item) => item.id).join(', ') || 'none';
    throw new QaError(`Unknown workflow "${workflowId}". Known workflows: ${known}`, {
      code: 'unknown-workflow',
    });
  }
  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify({ root, workflow }, null, 2)}\n`);
    return 0;
  }
  const lines = [];
  lines.push(`${style.bold(workflow.id)} — ${workflow.name} v${workflow.version}`);
  lines.push(`File: ${workflow.file}`);
  lines.push(`Description: ${workflow.description}`);
  lines.push(`Entry criteria:`);
  for (const item of workflow.entry_criteria) lines.push(`  - ${item}`);
  lines.push(`Exit criteria:`);
  for (const item of workflow.exit_criteria) lines.push(`  - ${item}`);
  lines.push(`Stages:`);
  workflow.stages.forEach((stage, index) => {
    lines.push(`  ${index + 1}. ${stage.id} — ${stage.name} (actor: ${stage.actor})`);
    lines.push(`     skills: ${stage.skills.join(', ')}`);
    lines.push(
      `     inputs: assets=[${(stage.inputs?.asset_types ?? []).join(', ')}] artifacts=[${(stage.inputs?.artifacts ?? []).join(', ')}]`,
    );
    lines.push(
      `     outputs: assets=[${(stage.outputs?.asset_types ?? []).join(', ')}] artifacts=[${(stage.outputs?.artifacts ?? []).join(', ')}]`,
    );
    lines.push(`     gate: ${stage.gate?.id} (${stage.gate?.type}) enforced by ${stage.gate?.enforced_by}`);
    for (const check of stage.gate?.checks ?? []) lines.push(`       - ${check}`);
    lines.push(
      `     on fail: return_to=${stage.on_fail?.return_to ?? 'null'} conditions=[${(stage.on_fail?.conditions ?? []).length}] rework=[${(stage.on_fail?.rework_actions ?? []).length}]`,
    );
  });
  ctx.stdout.write(`${lines.join('\n')}\n`);
  return 0;
}

function runValidate(positionals, flags, ctx) {
  const { report, root } = loadReport(flags, ctx);
  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          root,
          ok: report.workflows.ok,
          errors: report.workflows.errors,
          warnings: report.workflows.warnings,
          workflows: report.workflows.items,
          runtime_evidence: report.sections.runtime_evidence,
        },
        null,
        2,
      )}\n`,
    );
    return report.workflows.ok ? 0 : 1;
  }
  ctx.stdout.write(`${style.bold('Workflow validation')} — ${root}\n`);
  for (const workflow of report.workflows.items) {
    const stageCount = workflow.stages.length;
    const gates = workflow.stages.filter((stage) => stage.gate?.type === 'deterministic').length;
    ctx.stdout.write(
      `  ${workflow.id}: ${stageCount} stages, ${gates} deterministic gate(s), ${workflow.stages.filter((stage) => stage.on_fail?.return_to).length} return path(s)\n`,
    );
  }
  for (const error of report.workflows.errors) {
    ctx.stdout.write(`${style.red('ERROR')} [${error.code}] ${error.path || '(root)'}: ${error.message}\n`);
  }
  for (const warning of report.workflows.warnings) {
    ctx.stdout.write(`${style.yellow('WARN ')} [${warning.code}] ${warning.path || '(root)'}: ${warning.message}\n`);
  }
  ctx.stdout.write(
    `Runtime evidence: ${report.sections.runtime_evidence.status} — workflows declare gates; no execution was run.\n`,
  );
  if (report.workflows.ok) {
    ctx.stdout.write(`${style.green('✔')} ${report.workflows.items.length} workflow(s) valid\n`);
  } else {
    ctx.stdout.write(`${style.red('✖')} Workflow validation failed: ${report.workflows.errors.length} error(s)\n`);
  }
  return report.workflows.ok ? 0 : 1;
}

export function runWorkflow(positionals, flags, ctx) {
  const subcommand = positionals[0];
  const rest = positionals.slice(1);
  switch (subcommand) {
    case 'show':
      return runShow(rest, flags, ctx);
    case 'validate':
      return runValidate(rest, flags, ctx);
    default:
      throw new QaError(USAGE, { code: 'invalid-usage' });
  }
}
