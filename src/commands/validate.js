import path from 'node:path';
import { style } from '../lib/format.js';
import { loadStore, resolveDataDir, resolveSkillsDir } from '../lib/store.js';
import { validateStore } from '../lib/validate.js';

export function runValidate(positionals, flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const skillsDir = resolveSkillsDir(flags, dataDir, ctx.cwd);
  const store = loadStore(dataDir);
  const report = validateStore(store, {
    includeSkills: true,
    skillsDir,
    projectRoot: path.dirname(dataDir),
  });

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify({ data_dir: dataDir, skills_dir: skillsDir, ...report }, null, 2)}\n`,
    );
    return report.ok ? 0 : 1;
  }

  const checked = report.checked;
  ctx.stdout.write(`${style.bold('QA validation')} — ${dataDir}\n`);
  ctx.stdout.write(
    `Checked: ${checked.assets} assets, ${checked.test_sets} test sets, ${checked.test_plans} plans, ${checked.test_runs} runs, ${checked.evidence} evidence, ${checked.snapshots} snapshots, ${checked.skills} skills\n`,
  );
  for (const error of report.errors) {
    ctx.stdout.write(
      `${style.red('ERROR')} [${error.code}] ${error.path || '(root)'}: ${error.message}\n`,
    );
  }
  for (const warning of report.warnings) {
    ctx.stdout.write(
      `${style.yellow('WARN ')} [${warning.code}] ${warning.path || '(root)'}: ${warning.message}\n`,
    );
  }
  const snapshot = report.snapshot;
  const digestLabel =
    typeof snapshot.current_digest === 'string'
      ? `${snapshot.current_digest.slice(0, 19)}…`
      : '(none)';
  if (report.ok) {
    ctx.stdout.write(
      `${style.green('✔')} Validation passed with ${report.warnings.length} warning(s)\n`,
    );
    ctx.stdout.write(
      `Snapshots: ${snapshot.total} total · current data digest ${digestLabel}\n`,
    );
  } else {
    ctx.stdout.write(
      `${style.red('✖')} Validation failed: ${report.errors.length} error(s), ${report.warnings.length} warning(s)\n`,
    );
  }
  return report.ok ? 0 : 1;
}
