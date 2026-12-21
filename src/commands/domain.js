import { QaError } from '../lib/errors.js';
import { shortDigest, style } from '../lib/format.js';
import { parseParamAssignments } from '../lib/params.js';
import {
  computeGateReport,
  computeRiskReport,
  countDomainObjects,
  listDomainCases,
  listDomainEvidenceAssets,
  listDomainRequirements,
  listDomainScenarios,
  listFailures,
  loadDomainCorpus,
  requirementCoverage,
} from '../lib/qa-domain.js';
import { resolveTestSet } from '../lib/resolve.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { computeSummary } from '../lib/summary.js';
import { formatTable } from '../lib/util.js';
import { validateStore } from '../lib/validate.js';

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

function writeJson(ctx, payload) {
  ctx.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function emptyHint(domain, what) {
  return domain.exists
    ? `No ${what} yet in qa-data/envelope.`
    : `No QA asset corpus yet (qa-data/envelope/ missing), so there are no ${what} to list.`;
}

/* ------------------------------------------------------------------ */
/* qa overview / qa dashboard                                          */
/* ------------------------------------------------------------------ */

export function runOverview(positionals, flags, ctx) {
  const { dataDir, store } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const summary = computeSummary(store);
  const validation = validateStore(store, {});
  const objects = countDomainObjects(domain);
  const coverage = requirementCoverage(domain);
  const gate = computeGateReport(store, domain, { summary, validation, cwd: ctx.cwd });

  if (flags.json) {
    writeJson(ctx, {
      ...summary,
      data_dir: dataDir,
      objects,
      requirement_coverage: coverage,
      gate: { status: gate.status, passed: gate.passed, blockers: gate.blockers, summary: gate.summary },
    });
    return 0;
  }

  const out = [];
  const write = (line = '') => out.push(line);
  write(`${style.bold('QA overview')} — ${summary.project ?? '(unnamed project)'}`);
  write(`Data: ${dataDir}`);
  write();

  write(`${style.bold('Release gate')}: ${gate.passed ? style.green('PASS') : style.red('BLOCKED')}`);
  if (gate.passed) {
    write(`  ${gate.summary.pass} check(s) passed${gate.summary.skipped ? `, ${gate.summary.skipped} skipped` : ''}`);
  } else {
    for (const blocker of gate.blockers) write(`  ${style.red('✖')} ${blocker}`);
    write(`  ${style.dim('details: qa gate check')}`);
  }
  write();

  write(`${style.bold('QA objects')} (${objects.total} assets in qa-data/envelope):`);
  write(
    `  requirements & rules: ${objects.requirements} · scenarios: ${objects.scenarios} · test cases & scripts: ${objects.cases} · defects: ${objects.defects} · evidence assets: ${objects.evidence_assets} · test data: ${objects.test_data}`,
  );
  if (coverage) {
    write(
      `  requirement coverage: ${coverage.covered}/${coverage.total} traced to a test case (${coverage.coverage_percent}%)${coverage.gaps.length ? ` · ${coverage.gaps.length} gap(s)` : ''}`,
    );
  } else {
    write(`  requirement coverage: none (no requirement assets yet)`);
  }
  write();

  write(
    `${style.bold('Test assets')} (${summary.totals.assets} total): active ${summary.assets.active} · proposed ${summary.assets.proposed} · deprecated ${summary.assets.deprecated} · archived ${summary.assets.archived}`,
  );
  write(
    `  coverage ${summary.coverage.overall_percent}% (${summary.coverage.passing_assets}/${summary.coverage.tracked_assets} passing latest result) · risk: ${Object.entries(summary.assets.byRisk)
      .map(([key, value]) => `${key} ${value}`)
      .join(' · ')}`,
  );
  write(
    `  high-risk uncovered: ${summary.risk.high_risk_uncovered} of ${summary.risk.high_risk_total}`,
  );
  write();

  write(
    `${style.bold('Test runs')} (${summary.runs.total}): ${Object.entries(summary.runs.by_status)
      .map(([key, value]) => `${key} ${value}`)
      .join(' · ')} · pass rate ${summary.runs.pass_rate_percent}%`,
  );
  if (summary.runs.latest) {
    const latest = summary.runs.latest;
    write(
      `  latest: ${latest.id} (${latest.status}) · ${latest.plan_id ?? latest.test_set_id ?? 'no plan'} · ${latest.environment ?? 'unknown env'}`,
    );
  }
  write(
    `${style.bold('Failures & defects')}: ${summary.failures.open} open of ${summary.failures.total} failure record(s) · ${objects.defects} defect(s)`,
  );
  write(
    `${style.bold('Evidence')}: ${summary.totals.evidence} run evidence record(s) · ${objects.evidence_assets} evidence asset(s)`,
  );
  write();

  write(`${style.bold('Test sets')} (${summary.test_sets.total}):`);
  for (const testSet of summary.test_sets.items) {
    write(
      `  ${testSet.id}: ${testSet.ok ? `${testSet.count} assets · ${testSet.selector_description}` : `ERROR: ${testSet.error}`}`,
    );
  }
  write(`${style.bold('Test plans')} (${summary.plans.total}):`);
  for (const plan of summary.plans.items) {
    const gates = plan.gates.length
      ? plan.gates.map((gate) => `${gate.type}:${gate.passed ? 'ok' : 'FAIL'}`).join(', ')
      : 'no gates';
    write(`  ${plan.id}: ${plan.count} assets · ${plan.ok ? 'OK' : 'NOT OK'} · gates ${gates}`);
  }
  write();

  if (summary.snapshots.latest) {
    write(
      `${style.bold('Snapshots')}: ${summary.snapshots.total} total · latest ${summary.snapshots.latest.id} ${summary.snapshots.latest.reproducible ? 'reproducible ✔' : 'STALE ✖'} · ${shortDigest(summary.snapshots.latest.data_digest)}`,
    );
  } else {
    write(`${style.bold('Snapshots')}: none (run "qa snapshot create")`);
  }
  write(
    `${style.bold('Validation')}: ${validation.ok ? 'OK' : 'FAILED'} (${validation.errors.length} errors, ${validation.warnings.length} warnings)`,
  );

  ctx.stdout.write(`${out.join('\n')}\n`);
  return 0;
}

/* ------------------------------------------------------------------ */
/* qa requirements / scenarios / cases                                 */
/* ------------------------------------------------------------------ */

function domainListPayload(kind, result, { dataDir, corpus }) {
  return {
    kind,
    data_dir: dataDir,
    corpus_exists: corpus.exists,
    corpus_assets: corpus.assets.length,
    count: result.count,
    total: result.total,
    filters: result.filters,
    items: result.items,
  };
}

export function runRequirements(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa requirements list [--kind <requirement|business_rule>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--gap] [--q <text>] [--json]', { code: 'invalid-usage' });
  const { dataDir } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const result = listDomainRequirements(domain, {
    kind: flags.kind,
    lifecycle: flags.lifecycle,
    tag: flags.tag,
    component: flags.component,
    q: flags.q,
    gap: flags.gap === true,
  });
  if (flags.json) {
    writeJson(ctx, domainListPayload('requirements', result, { dataDir, corpus: domain }));
    return 0;
  }
  if (result.items.length === 0) {
    ctx.stdout.write(`${emptyHint(domain, 'requirements or business rules')}\n`);
    return 0;
  }
  ctx.stdout.write(
    `${formatTable(result.items, [
      { header: 'ID', value: (row) => row.asset_id },
      { header: 'KIND', value: (row) => row.kind },
      { header: 'LIFECYCLE', value: (row) => row.lifecycle ?? '-' },
      { header: 'PRIORITY', value: (row) => row.priority ?? '-' },
      { header: 'SCENARIOS', value: (row) => row.scenarios.length },
      { header: 'CASES', value: (row) => row.test_cases.length },
      { header: 'GAP', value: (row) => row.gap ?? '-' },
      { header: 'TITLE', value: (row) => row.title },
    ])}\n`,
  );
  ctx.stdout.write(`${style.dim(`${result.count} of ${result.total} requirements & rules`)}\n`);
  return 0;
}

export function runScenarios(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa scenarios list [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]', { code: 'invalid-usage' });
  const { dataDir } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const result = listDomainScenarios(domain, {
    lifecycle: flags.lifecycle,
    tag: flags.tag,
    component: flags.component,
    q: flags.q,
  });
  if (flags.json) {
    writeJson(ctx, domainListPayload('scenarios', result, { dataDir, corpus: domain }));
    return 0;
  }
  if (result.items.length === 0) {
    ctx.stdout.write(`${emptyHint(domain, 'scenarios')}\n`);
    return 0;
  }
  ctx.stdout.write(
    `${formatTable(result.items, [
      { header: 'ID', value: (row) => row.asset_id },
      { header: 'LIFECYCLE', value: (row) => row.lifecycle ?? '-' },
      { header: 'TYPE', value: (row) => row.scenario_type ?? '-' },
      { header: 'RISK', value: (row) => row.risk_level ?? '-' },
      { header: 'DERIVED FROM', value: (row) => row.derived_from.join(', ') || '-' },
      { header: 'CASES', value: (row) => row.test_cases.length },
      { header: 'TITLE', value: (row) => row.title },
    ])}\n`,
  );
  ctx.stdout.write(`${style.dim(`${result.count} of ${result.total} scenarios`)}\n`);
  return 0;
}

export function runCases(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa cases list [--kind <test_case|test_script>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]', { code: 'invalid-usage' });
  const { dataDir } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const result = listDomainCases(domain, {
    kind: flags.kind,
    lifecycle: flags.lifecycle,
    tag: flags.tag,
    component: flags.component,
    q: flags.q,
  });
  if (flags.json) {
    writeJson(ctx, domainListPayload('cases', result, { dataDir, corpus: domain }));
    return 0;
  }
  if (result.items.length === 0) {
    ctx.stdout.write(`${emptyHint(domain, 'test cases or scripts')}\n`);
    return 0;
  }
  ctx.stdout.write(
    `${formatTable(result.items, [
      { header: 'ID', value: (row) => row.asset_id },
      { header: 'KIND', value: (row) => row.kind },
      { header: 'LIFECYCLE', value: (row) => row.lifecycle ?? '-' },
      { header: 'LAYER', value: (row) => row.layer ?? '-' },
      { header: 'PRIORITY', value: (row) => row.priority ?? '-' },
      { header: 'COVERS', value: (row) => row.covers.join(', ') || '-' },
      { header: 'TITLE', value: (row) => row.title },
    ])}\n`,
  );
  ctx.stdout.write(`${style.dim(`${result.count} of ${result.total} test cases & scripts`)}\n`);
  return 0;
}

/* ------------------------------------------------------------------ */
/* qa sets                                                             */
/* ------------------------------------------------------------------ */

export function runSets(positionals, flags, ctx) {
  const sub = positionals[0];
  const { dataDir, store } = requireStore(flags, ctx);

  if (!sub || sub === 'list') {
    const sets = [...store.testSets].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const rows = sets.map((testSet) => {
      try {
        const resolved = resolveTestSet(testSet, store.assets, {});
        return {
          id: testSet.id,
          name: testSet.name,
          ok: true,
          count: resolved.count,
          description: resolved.description,
          tags: testSet.tags ?? [],
          error: null,
        };
      } catch (error) {
        return {
          id: testSet.id,
          name: testSet.name,
          ok: false,
          count: 0,
          description: null,
          tags: testSet.tags ?? [],
          error: error.message,
        };
      }
    });
    const tagFilters = flags.tag === undefined ? [] : Array.isArray(flags.tag) ? flags.tag : [flags.tag];
    const items = tagFilters.length
      ? rows.filter((row) => tagFilters.every((tag) => row.tags.includes(tag)))
      : rows;
    if (flags.json) {
      writeJson(ctx, { data_dir: dataDir, count: items.length, total: rows.length, items });
      return 0;
    }
    if (items.length === 0) {
      ctx.stdout.write('No test sets found.\n');
      return 0;
    }
    ctx.stdout.write(
      `${formatTable(items, [
        { header: 'ID', value: (row) => row.id },
        { header: 'NAME', value: (row) => row.name },
        { header: 'ASSETS', value: (row) => (row.ok ? row.count : 'ERROR') },
        { header: 'SELECTOR', value: (row) => row.description ?? row.error ?? '-' },
      ])}\n`,
    );
    ctx.stdout.write(`${style.dim(`${items.length} of ${rows.length} test sets`)}\n`);
    return 0;
  }

  if (sub === 'resolve') {
    const ids = positionals.slice(1).filter(Boolean);
    if (ids.length === 0 && !flags.all) {
      throw new QaError(
        'Usage: qa sets resolve <setId> [--param key=value]... [--strict] [--json] (or --all)',
        { code: 'invalid-usage' },
      );
    }
    const params = parseParamAssignments(flags.param);
    const targets = flags.all
      ? [...store.testSets].sort((a, b) => String(a.id).localeCompare(String(b.id)))
      : ids.map((id) => {
          const found = store.testSets.find((item) => item.id === id);
          if (!found) {
            const available = store.testSets.map((item) => item.id).join(', ') || '(none)';
            throw new QaError(`Unknown test set "${id}"`, {
              code: 'unknown-test-set',
              hint: `Available test sets: ${available}`,
            });
          }
          return found;
        });
    const results = targets.map((testSet) => {
      try {
        const resolved = resolveTestSet(testSet, store.assets, params);
        return {
          ok: true,
          id: testSet.id,
          name: testSet.name,
          params: resolved.params,
          selector_description: resolved.description,
          selector_digest: resolved.selectorDigest,
          count: resolved.count,
          ids: resolved.ids,
          assets: resolved.assets.map((asset) => ({
            id: asset.id,
            name: asset.name,
            asset_type: asset.asset_type,
            lifecycle_status: asset.lifecycle_status,
            risk_level: asset.risk_level,
          })),
          error: null,
        };
      } catch (error) {
        return {
          ok: false,
          id: testSet.id,
          name: testSet.name,
          params,
          selector_description: null,
          selector_digest: null,
          count: 0,
          ids: [],
          assets: [],
          error: error.message,
        };
      }
    });
    const failed = results.filter((result) => !result.ok);
    if (flags.json) {
      writeJson(
        ctx,
        results.length === 1
          ? { data_dir: dataDir, ...results[0] }
          : { data_dir: dataDir, count: results.length, results },
      );
    } else {
      for (const result of results) {
        ctx.stdout.write(
          `${style.bold(`Test set ${result.id}`)} — ${result.name ?? '(unnamed set)'}\n`,
        );
        if (result.ok) {
          ctx.stdout.write(`  selector: ${result.selector_description}\n`);
          ctx.stdout.write(`  assets (${result.count}):\n`);
          for (const asset of result.assets) {
            ctx.stdout.write(`    - ${asset.id} (${asset.asset_type}, ${asset.lifecycle_status}, risk ${asset.risk_level})\n`);
          }
          ctx.stdout.write(`  result: ${style.green('OK')}\n`);
        } else {
          ctx.stdout.write(`  result: ${style.red('ERROR')} ${result.error}\n`);
        }
      }
    }
    if (failed.length) return 1;
    if (flags.strict && results.some((result) => result.count === 0)) return 1;
    return 0;
  }

  throw new QaError('Usage: qa sets <list|resolve> ...', { code: 'invalid-usage' });
}

/* ------------------------------------------------------------------ */
/* qa runs / failures / evidence                                       */
/* ------------------------------------------------------------------ */

export function runRuns(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa runs list [--status <s>] [--plan <planId>] [--json]', { code: 'invalid-usage' });
  const { dataDir, store } = requireStore(flags, ctx);
  const statuses = flags.status === undefined ? [] : Array.isArray(flags.status) ? flags.status : [flags.status];
  const items = [...store.testRuns]
    .sort((a, b) => {
      const diff = (Date.parse(a.started_at ?? '') || 0) - (Date.parse(b.started_at ?? '') || 0);
      return diff || String(a.id).localeCompare(String(b.id));
    })
    .filter((run) => {
      if (statuses.length && !statuses.includes(run.status)) return false;
      if (typeof flags.plan === 'string' && run.plan_id !== flags.plan) return false;
      return true;
    })
    .map((run) => {
      const results = Array.isArray(run.results) ? run.results : [];
      const passed = results.filter((result) => result.status === 'passed').length;
      const failed = results.filter((result) => ['failed', 'flaky', 'blocked'].includes(result.status)).length;
      return {
        id: run.id,
        name: run.name ?? null,
        plan_id: run.plan_id ?? null,
        test_set_id: run.test_set_id ?? null,
        status: run.status ?? 'unknown',
        environment: run.environment ?? null,
        commit: run.commit ?? null,
        started_at: run.started_at ?? null,
        finished_at: run.finished_at ?? null,
        result_total: results.length,
        results_passed: passed,
        results_failed: failed,
      };
    });
  if (flags.json) {
    writeJson(ctx, { data_dir: dataDir, count: items.length, total: store.testRuns.length, items });
    return 0;
  }
  if (items.length === 0) {
    ctx.stdout.write('No test runs found.\n');
    return 0;
  }
  ctx.stdout.write(
    `${formatTable(items, [
      { header: 'ID', value: (row) => row.id },
      { header: 'STATUS', value: (row) => row.status },
      { header: 'PLAN', value: (row) => row.plan_id ?? row.test_set_id ?? '-' },
      { header: 'ENV', value: (row) => row.environment ?? '-' },
      { header: 'RESULTS', value: (row) => `${row.results_passed}/${row.result_total}` },
      { header: 'STARTED', value: (row) => row.started_at ?? '-' },
    ])}\n`,
  );
  ctx.stdout.write(`${style.dim(`${items.length} of ${store.testRuns.length} runs`)}\n`);
  return 0;
}

export function runFailures(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa failures list [--open] [--asset <id>] [--component <c>] [--json]', { code: 'invalid-usage' });
  const { dataDir, store } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const result = listFailures(store, domain, {
    open: flags.open === true,
    asset: flags.asset,
    component: flags.component,
    tag: flags.tag,
  });
  if (flags.json) {
    writeJson(ctx, { data_dir: dataDir, ...result });
    return 0;
  }
  if (result.items.length === 0 && result.defects.length === 0) {
    ctx.stdout.write('No failures or defects recorded.\n');
    return 0;
  }
  if (result.items.length === 0) {
    ctx.stdout.write('No failing, flaky or blocked results match the filters.\n');
  } else {
    ctx.stdout.write(
      `${formatTable(result.items, [
        { header: 'STATE', value: (row) => (row.is_latest ? 'open' : 'resolved-since') },
        { header: 'RESULT', value: (row) => row.status },
        { header: 'ASSET', value: (row) => row.asset_id },
        { header: 'RISK', value: (row) => row.risk_level ?? '-' },
        { header: 'COMPONENT', value: (row) => row.related_component ?? '-' },
        { header: 'RUN', value: (row) => row.run_id },
        { header: 'EVIDENCE', value: (row) => row.evidence.length },
      ])}\n`,
    );
    ctx.stdout.write(
      `${style.dim(`${result.count} of ${result.total} failure records · ${result.open} open`)}\n`,
    );
  }
  if (result.defects.length) {
    ctx.stdout.write(`\n${style.bold('Defects')} (${result.defects.length}):\n`);
    ctx.stdout.write(
      `${formatTable(result.defects, [
        { header: 'ID', value: (row) => row.asset_id },
        { header: 'SEVERITY', value: (row) => row.severity ?? '-' },
        { header: 'COMPONENT', value: (row) => row.component ?? '-' },
        { header: 'EVIDENCE', value: (row) => row.evidenced_by.length },
        { header: 'SUMMARY', value: (row) => row.summary ?? row.title },
      ])}\n`,
    );
  }
  return 0;
}

export function runEvidence(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'list';
  if (sub !== 'list') throw new QaError('Usage: qa evidence list [--kind <k>] [--run <runId>] [--asset <assetId>] [--json]', { code: 'invalid-usage' });
  const { dataDir, store } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const kinds = flags.kind === undefined ? [] : Array.isArray(flags.kind) ? flags.kind : [flags.kind];
  const items = [...store.evidence]
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .filter((item) => {
      if (kinds.length && !kinds.includes(item.kind)) return false;
      if (typeof flags.run === 'string' && item.run_id !== flags.run) return false;
      if (typeof flags.asset === 'string' && item.asset_id !== flags.asset) return false;
      return true;
    });
  const assets = listDomainEvidenceAssets(domain, { tag: flags.tag }).items;
  if (flags.json) {
    writeJson(ctx, {
      data_dir: dataDir,
      count: items.length,
      total: store.evidence.length,
      items,
      evidence_assets: { count: assets.length, items: assets },
    });
    return 0;
  }
  if (items.length === 0 && assets.length === 0) {
    ctx.stdout.write('No evidence recorded yet.\n');
    return 0;
  }
  if (items.length) {
    ctx.stdout.write(
      `${formatTable(items, [
        { header: 'ID', value: (row) => row.id },
        { header: 'KIND', value: (row) => row.kind ?? '-' },
        { header: 'RUN', value: (row) => row.run_id ?? '-' },
        { header: 'ASSET', value: (row) => row.asset_id ?? '-' },
        { header: 'CAPTURED', value: (row) => row.captured_at ?? '-' },
        { header: 'URI', value: (row) => row.uri ?? '-' },
      ])}\n`,
    );
    ctx.stdout.write(`${style.dim(`${items.length} of ${store.evidence.length} evidence records`)}\n`);
  }
  if (assets.length) {
    ctx.stdout.write(`\n${style.bold('Evidence assets')} (${assets.length}):\n`);
    ctx.stdout.write(
      `${formatTable(assets, [
        { header: 'ID', value: (row) => row.asset_id },
        { header: 'KIND', value: (row) => row.evidence_kind ?? '-' },
        { header: 'RUN', value: (row) => row.run_id ?? '-' },
        { header: 'STATUS', value: (row) => row.status ?? '-' },
        { header: 'SUMMARY', value: (row) => row.summary ?? row.title },
      ])}\n`,
    );
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* qa risk report / qa gate check                                      */
/* ------------------------------------------------------------------ */

export function runRisk(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'report';
  if (sub !== 'report') throw new QaError('Usage: qa risk report [--json]', { code: 'invalid-usage' });
  const { dataDir, store } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const report = computeRiskReport(store, domain);

  if (flags.json) {
    writeJson(ctx, report);
    return 0;
  }

  const out = [];
  const write = (line = '') => out.push(line);
  write(`${style.bold('Risk & coverage report')} — ${report.project ?? '(unnamed project)'}`);
  write(`Data: ${dataDir}`);
  write(`Status: ${report.status === 'pass' ? style.green('OK') : style.red('ATTENTION')}`);
  for (const blocker of report.blockers) write(`  ${style.red('•')} ${blocker}`);
  write();

  write(`${style.bold('Risk distribution')}: ${Object.entries(report.risk.distribution ?? {}).map(([key, value]) => `${key} ${value}`).join(' · ')}`);
  write(
    `${style.bold('High-risk uncovered')}: ${report.risk.high_risk_uncovered} of ${report.risk.high_risk_total} critical/high test assets`,
  );
  for (const asset of report.risk.uncovered) {
    write(
      `  [${asset.risk_level}] ${asset.name} (${asset.id}) · ${asset.related_component} · latest=${asset.latest_status}${asset.latest_run_id ? ` · run=${asset.latest_run_id}` : ''}`,
    );
  }
  write();

  const coverage = report.coverage;
  write(
    `${style.bold('Coverage')}: ${coverage.overall_percent}% overall (${coverage.passing_assets}/${coverage.tracked_assets} passing latest result) · executed ${coverage.executed_percent}% · pass rate of executed ${coverage.pass_rate_percent}%`,
  );
  for (const component of coverage.by_component) {
    write(`  ${component.component.padEnd(22)} ${component.passing}/${component.total} passing (${component.percent}%)`);
  }
  write();

  const requirements = report.requirements;
  if (requirements.total === 0) {
    write(`${style.bold('Requirement coverage')}: no requirement assets yet`);
  } else {
    write(
      `${style.bold('Requirement coverage')}: ${requirements.covered}/${requirements.total} traced (${requirements.coverage_percent}%)`,
    );
    for (const gap of requirements.gaps) {
      write(`  [${gap.gap}] ${gap.requirement_id} — ${gap.title}`);
    }
  }
  write();

  write(
    `${style.bold('QA asset corpus')}: ${report.corpus.total} assets · ${Object.entries(report.corpus.by_lifecycle).map(([key, value]) => `${key} ${value}`).join(' · ')}`,
  );

  ctx.stdout.write(`${out.join('\n')}\n`);
  return 0;
}

export function runGate(positionals, flags, ctx) {
  const sub = positionals[0] ?? 'check';
  if (sub !== 'check') throw new QaError('Usage: qa gate check [--strict] [--json]', { code: 'invalid-usage' });
  const { dataDir, store } = requireStore(flags, ctx);
  const domain = loadDomainCorpus(dataDir);
  const report = computeGateReport(store, domain, { cwd: ctx.cwd });

  if (flags.json) {
    writeJson(ctx, report);
  } else {
    const out = [];
    out.push(`${style.bold('Release gate')} — ${report.project ?? '(unnamed project)'}`);
    out.push(`Data: ${dataDir}`);
    out.push(
      `Result: ${report.passed ? style.green('PASS') : style.red('BLOCKED')} (${report.summary.pass} pass · ${report.summary.fail} fail · ${report.summary.skipped} skipped)`,
    );
    out.push('');
    for (const item of report.checks) {
      const mark = item.status === 'pass' ? style.green('✔') : item.status === 'fail' ? style.red('✖') : style.yellow('–');
      out.push(`${mark} ${item.title} [${item.id}]: ${item.detail}`);
    }
    if (!report.passed) {
      out.push('');
      out.push(`${style.bold('Blockers')} (${report.blockers.length}):`);
      for (const blocker of report.blockers) out.push(`  - ${blocker}`);
    }
    out.push('');
    out.push(style.dim(report.policy.scope));
    ctx.stdout.write(`${out.join('\n')}\n`);
  }
  return report.passed || !flags.strict ? 0 : 1;
}
