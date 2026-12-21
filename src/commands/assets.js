import { criteriaFromFlags, filterAssets } from '../lib/assets-query.js';
import { QaError } from '../lib/errors.js';
import { style } from '../lib/format.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { formatTable } from '../lib/util.js';

export function runAssets(positionals, flags, ctx) {
  const subcommand = positionals[0];
  if (subcommand !== 'list') {
    throw new QaError(
      'Usage: qa assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]',
      { code: 'invalid-usage' },
    );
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
