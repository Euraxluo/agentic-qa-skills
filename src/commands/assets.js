import { criteriaFromFlags, filterAssets } from '../lib/assets-query.js';
import { QaError } from '../lib/errors.js';
import { style } from '../lib/format.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { formatTable } from '../lib/util.js';
import { resolveEcosystemRoot } from '../lib/ecosystem.js';
import { buildEcosystemReport } from '../lib/ecosystem-report.js';

const USAGE =
  'Usage: qa assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]\n' +
  '       qa assets validate-contracts [--json]';

function runValidateContracts(positionals, flags, ctx) {
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const root = resolveEcosystemRoot({ cwd: ctx.cwd, dataDir });
  const report = buildEcosystemReport({ root, dataDir });
  const contracts = report.contracts;
  const envelopes = report.envelopes;
  const ok = contracts.ok && envelopes.ok;

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          root,
          ok,
          contract_version: contracts.contract_version,
          contract_errors: contracts.errors,
          contract_errors_count: contracts.errors.length,
          payload_schemas: contracts.payload_schemas,
          payload_versions: contracts.payload_versions,
          envelope_dir: envelopes.dir ?? report.paths?.envelopeDir ?? null,
          envelope_dir_exists: envelopes.exists,
          counts: envelopes.counts,
          traceability: envelopes.traceability,
          errors: envelopes.errors,
          warnings: envelopes.warnings,
          runtime_evidence: report.sections.runtime_evidence,
        },
        null,
        2,
      )}\n`,
    );
    return ok ? 0 : 1;
  }

  ctx.stdout.write(`${style.bold('QA asset contract validation')} — ${root}\n`);
  ctx.stdout.write(
    `Contracts: asset contract v${contracts.contract_version ?? 'unknown'} · ${contracts.payload_schemas.length} payload schema(s)\n`,
  );
  ctx.stdout.write(
    `Envelopes: ${envelopes.counts.total} record(s) · ${Object.entries(envelopes.counts.by_type)
      .map(([type, count]) => `${type}=${count}`)
      .join(' ')}\n`,
  );
  ctx.stdout.write(
    `Lifecycles: ${Object.entries(envelopes.counts.by_lifecycle)
      .map(([level, count]) => `${level}=${count}`)
      .join(' ')}\n`,
  );
  ctx.stdout.write(
    `Validation records: ${Object.entries(envelopes.counts.validation_results)
      .map(([result, count]) => `${result}=${count}`)
      .join(' ')}\n`,
  );
  const traceability = envelopes.traceability.totals;
  ctx.stdout.write(
    `Traceability: ${traceability.covered}/${traceability.requirements} requirements covered (${traceability.coverage_percent ?? 0}%) · ${traceability.scenarios} scenarios · ${traceability.test_cases} test cases · ${traceability.test_scripts} scripts · ${traceability.evidence} evidence\n`,
  );
  for (const error of [...contracts.errors, ...envelopes.errors]) {
    ctx.stdout.write(`${style.red('ERROR')} [${error.code}] ${error.path || '(root)'}: ${error.message}\n`);
  }
  for (const warning of envelopes.warnings) {
    ctx.stdout.write(`${style.yellow('WARN ')} [${warning.code}] ${warning.path || '(root)'}: ${warning.message}\n`);
  }
  ctx.stdout.write(
    `Runtime evidence: ${report.sections.runtime_evidence.status} — ${report.sections.runtime_evidence.reason}\n`,
  );
  if (ok) ctx.stdout.write(`${style.green('✔')} Asset contracts valid\n`);
  else ctx.stdout.write(`${style.red('✖')} Asset contract validation failed\n`);
  return ok ? 0 : 1;
}

export function runAssets(positionals, flags, ctx) {
  const subcommand = positionals[0];
  if (subcommand === 'validate-contracts') {
    return runValidateContracts(positionals.slice(1), flags, ctx);
  }
  if (subcommand !== 'list') {
    throw new QaError(USAGE, { code: 'invalid-usage' });
  }
  const dataDir = resolveDataDir(flags, ctx.cwd);
  const store = loadStore(dataDir);
  if (!store.exists) {
    throw new QaError(`QA data directory not found: ${dataDir}. Run "qa init" or pass --data-dir.`, {
      code: 'data-dir-missing',
    });
  }
  const criteria = criteriaFromFlags(flags);
  const items = filterAssets(store, criteria).sort((a, b) =>
    String(a.id).localeCompare(String(b.id)),
  );

  if (flags.json) {
    ctx.stdout.write(
      `${JSON.stringify(
        {
          count: items.length,
          total: store.assets.length,
          data_dir: dataDir,
          filters: criteria,
          items,
        },
        null,
        2,
      )}\n`,
    );
    return 0;
  }

  if (items.length === 0) {
    ctx.stdout.write(`No assets matched (of ${store.assets.length} total).\n`);
    return 0;
  }

  const table = formatTable(items, [
    { header: 'ID', value: (row) => row.id },
    { header: 'TYPE', value: (row) => row.asset_type },
    { header: 'LIFECYCLE', value: (row) => row.lifecycle_status },
    { header: 'MATURITY', value: (row) => row.maturity_level },
    { header: 'RISK', value: (row) => row.risk_level },
    { header: 'COMPONENT', value: (row) => row.related_component },
    { header: 'TAGS', value: (row) => (Array.isArray(row.tags) ? row.tags.join(',') : '') },
  ]);
  ctx.stdout.write(`${table}\n`);
  ctx.stdout.write(`${style.dim(`${items.length} of ${store.assets.length} assets`)}\n`);
  return 0;
}
