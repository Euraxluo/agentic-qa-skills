import { QaError } from '../lib/errors.js';
import { bulletList, style } from '../lib/format.js';
import { parseParamAssignments } from '../lib/params.js';
import { resolvePlan } from '../lib/resolve.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { formatTable } from '../lib/util.js';

function requireStore(flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const store = loadStore(dataDir);
  if (!store.exists) {
    throw new QaError(`QA data directory not found: ${dataDir}. Run "qa init" or pass --data-dir.`, {
      code: 'data-dir-missing',
    });
  }
  return { dataDir, store };
}

function runList(flags, ctx) {
  const { dataDir, store } = requireStore(flags, ctx);
  const plans = [...store.testPlans].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          count: plans.length,
          data_dir: dataDir,
          items: plans.map((plan) => ({
            id: plan.id,
            name: plan.name,
            objective: plan.objective ?? null,
            risk_level: plan.risk_level ?? null,
            owner: plan.owner ?? null,
            params: plan.params ?? {},
            target_count: Array.isArray(plan.targets) ? plan.targets.length : 0,
            gates: plan.gates ?? [],
          })),
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  }
  if (plans.length === 0) {
    ctx.stdout.write('No test plans found.\n');
    return 0;
  }
  const table = formatTable(plans, [
    { header: 'ID', value: (row) => row.id },
    { header: 'NAME', value: (row) => row.name },
    { header: 'RISK', value: (row) => row.risk_level ?? '-' },
    { header: 'TARGETS', value: (row) => (Array.isArray(row.targets) ? row.targets.length : 0) },
    { header: 'GATES', value: (row) => (Array.isArray(row.gates) ? row.gates.length : 0) },
    {
      header: 'PARAMS',
      value: (row) =>
        Object.entries(row.params ?? {})
          .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
          .join(' ') || '-',
    },
  ]);
  ctx.stdout.write(`${table}\n`);
  return 0;
}

function printResolution(result, write) {
  write(`${style.bold(`Plan ${result.planId}`)} — ${result.name ?? '(unnamed plan)'}`);
  write(`  risk: ${result.risk_level ?? 'unspecified'}`);
  const paramText = Object.entries(result.params ?? {})
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join(' ');
  if (paramText) write(`  params: ${paramText}`);
  write('  targets:');
  for (const target of result.targets) {
    if (target.error) {
      write(
        `    ${target.index + 1}. ${target.kind} ${target.ref} → ${style.red('ERROR')} ${target.error}`,
      );
    } else {
      const description = target.description ? ` · ${target.description}` : '';
      write(
        `    ${target.index + 1}. ${target.kind} ${target.ref} → ${target.count} assets${description}`,
      );
      if (target.ids && target.ids.length) write(`       ${bulletList(target.ids)}`);
    }
  }
  write(`  resolved assets (${result.count}):`);
  for (const asset of result.assets) {
    write(
      `    - ${asset.id} (${asset.asset_type}, ${asset.lifecycle_status}, ${asset.maturity_level}, risk ${asset.risk_level})`,
    );
  }
  if (result.gates.length) {
    write('  gates:');
    for (const gate of result.gates) {
      write(
        `    [${gate.passed ? style.green('pass') : style.red('FAIL')}] ${gate.type}: ${gate.detail}`,
      );
    }
  }
  write(`  result: ${result.ok ? style.green('OK') : style.red('NOT OK')}`);
}

function runResolve(positionals, flags, ctx) {
  const planIds = positionals.filter(Boolean);
  const resolveAll = Boolean(flags.all);
  if (!resolveAll && planIds.length === 0) {
    throw new QaError(
      'Usage: qa plans resolve <planId> [--param key=value]... [--strict] [--json] (or --all)',
      { code: 'invalid-usage' },
    );
  }
  const { dataDir, store } = requireStore(flags, ctx);
  const params = parseParamAssignments(flags.param);

  let plans;
  if (resolveAll) {
    plans = [...store.testPlans].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (plans.length === 0) {
      throw new QaError('No test plans found in qa-data/test-plans.', { code: 'no-plans' });
    }
  } else {
    plans = planIds.map((id) => {
      const plan = store.testPlans.find((item) => item.id === id);
      if (!plan) {
        const available = store.testPlans.map((item) => item.id).join(', ') || '(none)';
        throw new QaError(`Unknown plan "${id}"`, {
          code: 'unknown-plan',
          hint: `Available plans: ${available}`,
        });
      }
      return plan;
    });
  }

  const results = plans.map((plan) => resolvePlan(plan, store, { params }));
  const hasErrors = results.some((result) => result.errors.length > 0);
  const strictFailed = Boolean(flags.strict) && results.some((result) => !result.ok);

  if (flags.json) {
    const payload =
      results.length === 1
        ? { data_dir: dataDir, ...results[0] }
        : { data_dir: dataDir, count: results.length, results };
    ctx.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else {
    const lines = [];
    results.forEach((result, index) => {
      if (index > 0) lines.push('');
      printResolution(result, (line) => lines.push(line));
    });
    ctx.stdout.write(`${lines.join('\n')}\n`);
  }

  if (hasErrors) return 1;
  if (strictFailed) return 1;
  return 0;
}

export function runPlans(positionals, flags, ctx) {
  const subcommand = positionals[0];
  if (subcommand === 'list') return runList(flags, ctx);
  if (subcommand === 'resolve') return runResolve(positionals.slice(1), flags, ctx);
  throw new QaError('Usage: qa plans <list|resolve> ...', { code: 'invalid-usage' });
}
