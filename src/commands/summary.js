import { QaError } from '../lib/errors.js';
import { shortDigest, style } from '../lib/format.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { computeSummary } from '../lib/summary.js';

function riskLabel(level) {
  return level ? `${level}` : 'unknown';
}

export function runSummary(positionals, flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const store = loadStore(dataDir);
  if (!store.exists) {
    throw new QaError(`QA data directory not found: ${dataDir}. Run "qa init" or pass --data-dir.`, {
      code: 'data-dir-missing',
    });
  }
  const summary = computeSummary(store);

  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify({ ...summary, data_dir: dataDir }, null, 2)}\n`);
    return 0;
  }

  const out = [];
  const write = (line = '') => out.push(line);
  write(`${style.bold('Agentic QA summary')} — ${summary.project ?? '(unnamed project)'}`);
  write(`Data: ${dataDir}`);
  write();

  const assets = summary.assets;
  write(
    `${style.bold('Assets')} (${assets.total} total): active ${assets.active} · proposed ${assets.proposed} · deprecated ${assets.deprecated} · archived ${assets.archived}`,
  );
  write(`  risk:  ${Object.entries(assets.byRisk).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  write(`  type:  ${Object.entries(assets.byType).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  write();

  const coverage = summary.coverage;
  write(
    `${style.bold('Coverage')}: ${coverage.overall_percent}% overall (${coverage.passing_assets}/${coverage.tracked_assets} passing latest result) · executed ${coverage.executed_percent}% · pass rate of executed ${coverage.pass_rate_percent}%`,
  );
  for (const component of coverage.by_component) {
    write(
      `  ${component.component.padEnd(22)} ${component.passing}/${component.total} passing (${component.percent}%)`,
    );
  }
  write();

  write(
    `${style.bold('High-risk uncovered')}: ${summary.risk.high_risk_uncovered} of ${summary.risk.high_risk_total} critical/high assets`,
  );
  for (const asset of summary.risk.uncovered) {
    write(
      `  [${riskLabel(asset.risk_level)}] ${asset.name} (${asset.id}) · latest=${asset.latest_status}${asset.latest_run_id ? ` · run=${asset.latest_run_id}` : ''}`,
    );
  }
  write();

  const runs = summary.runs;
  write(
    `${style.bold('Runs')} (${runs.total} total): ${Object.entries(runs.by_status).map(([k, v]) => `${k} ${v}`).join(' · ')} · run pass rate ${runs.pass_rate_percent}%`,
  );
  if (runs.latest) {
    const latest = runs.latest;
    write(
      `  latest: ${latest.id} (${latest.status}) · ${latest.plan_id ?? latest.test_set_id ?? 'no plan'} · ${latest.environment ?? 'unknown env'} @ ${latest.commit ?? 'unknown commit'}`,
    );
  }
  write();

  const failures = summary.failures;
  write(`${style.bold('Recent failures')}: ${failures.total} total, ${failures.open} open`);
  for (const item of failures.items) {
    const state = item.is_latest ? 'open' : 'resolved-since';
    write(
      `  [${state}] ${item.status} · ${item.asset_id} (${riskLabel(item.risk_level)}, ${item.related_component ?? 'unknown component'}) · run ${item.run_id} · evidence ${item.evidence.length}`,
    );
  }
  write();

  write(`${style.bold('Dynamic test sets')} (${summary.test_sets.total}):`);
  for (const testSet of summary.test_sets.items) {
    const detail = testSet.ok
      ? `${testSet.count} assets · ${testSet.selector_description}`
      : `ERROR: ${testSet.error}`;
    write(`  ${testSet.id}: ${detail}`);
  }
  write();

  write(`${style.bold('Plans')} (${summary.plans.total}):`);
  for (const plan of summary.plans.items) {
    const gateSummary = plan.gates.length
      ? plan.gates.map((gate) => `${gate.type}:${gate.passed ? 'ok' : 'FAIL'}`).join(', ')
      : 'no gates';
    write(
      `  ${plan.id}: ${plan.count} assets · ${plan.ok ? 'OK' : 'NOT OK'} · gates ${gateSummary}`,
    );
  }
  write();

  const snapshots = summary.snapshots;
  if (snapshots.latest) {
    write(
      `${style.bold('Snapshots')}: ${snapshots.total} total · latest ${snapshots.latest.id} ${snapshots.latest.reproducible ? 'reproducible ✔' : 'STALE ✖'} · ${shortDigest(snapshots.latest.data_digest)}`,
    );
  } else {
    write(`${style.bold('Snapshots')}: none (run "qa snapshot create")`);
  }

  const validation = summary.validation;
  write(
    `${style.bold('Validation')}: ${validation.ok ? 'OK' : 'FAILED'} (${validation.errors} errors, ${validation.warnings} warnings)`,
  );

  ctx.stdout.write(`${out.join('\n')}\n`);
  return 0;
}
