import path from 'node:path';
import { QaError } from '../lib/errors.js';
import { shortDigest, style } from '../lib/format.js';
import {
  createSnapshot,
  latestSnapshot,
  verifySnapshot,
} from '../lib/snapshot.js';
import { loadStore, resolveDataDir } from '../lib/store.js';
import { compareIsoDate, formatTable } from '../lib/util.js';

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

function sortedSnapshots(store) {
  return [...store.snapshots].sort(
    (a, b) =>
      compareIsoDate(a.created_at, b.created_at) || String(a.id).localeCompare(String(b.id)),
  );
}

function selectSnapshots(store, flags) {
  const snapshots = sortedSnapshots(store);
  if (typeof flags.id === 'string') {
    const found = snapshots.find((snapshot) => snapshot.id === flags.id);
    if (!found) {
      throw new QaError(`Unknown snapshot "${flags.id}"`, { code: 'unknown-snapshot' });
    }
    return [found];
  }
  if (flags.all) return snapshots;
  const latest = latestSnapshot(snapshots);
  return latest ? [latest] : [];
}

function runCreate(flags, ctx) {
  const { dataDir, store } = requireStore(flags, ctx);
  const created = createSnapshot(store, dataDir, typeof flags.id === 'string' ? { id: flags.id } : {});
  const payload = {
    action: 'create',
    written: created.written,
    file: path.relative(ctx.cwd, created.file),
    snapshot: created.snapshot,
  };
  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 0;
  }
  if (created.written) {
    ctx.stdout.write(
      `${style.green('✔')} Wrote snapshot ${style.bold(created.snapshot.id)} to ${payload.file}\n`,
    );
  } else {
    ctx.stdout.write(
      `${style.green('✔')} Snapshot ${style.bold(created.snapshot.id)} already matches current data (no file written)\n`,
    );
  }
  ctx.stdout.write(`  data_digest: ${created.snapshot.data_digest}\n`);
  ctx.stdout.write(
    `  counts: ${created.snapshot.counts.assets} assets, ${created.snapshot.counts.test_sets} test sets, ${created.snapshot.counts.test_plans} plans, ${created.snapshot.counts.test_runs} runs, ${created.snapshot.counts.evidence} evidence\n`,
  );
  return 0;
}

function runVerify(flags, ctx) {
  const { dataDir, store } = requireStore(flags, ctx);
  const snapshots = selectSnapshots(store, flags);
  if (snapshots.length === 0) {
    throw new QaError('No snapshots found; run "qa snapshot create" first.', {
      code: 'snapshot-missing',
    });
  }
  const results = snapshots.map((snapshot) => {
    const verification = verifySnapshot(snapshot, store);
    return {
      id: snapshot.id,
      ok: verification.ok,
      data_digest: snapshot.data_digest ?? null,
      expected_digest: verification.expectedDigest,
      issues: verification.issues,
    };
  });
  const ok = results.every((result) => result.ok);
  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify({ data_dir: dataDir, ok, results }, null, 2)}\n`);
    return ok ? 0 : 1;
  }
  for (const result of results) {
    if (result.ok) {
      ctx.stdout.write(
        `${style.green('✔')} Snapshot ${result.id} is reproducible (${shortDigest(result.data_digest)})\n`,
      );
    } else {
      ctx.stdout.write(`${style.red('✖')} Snapshot ${result.id} does NOT match current data\n`);
      for (const issue of result.issues) {
        ctx.stdout.write(`    [${issue.code}] ${issue.message}\n`);
      }
      ctx.stdout.write(`    expected digest: ${result.expected_digest}\n`);
    }
  }
  ctx.stdout.write(
    `${ok ? style.green('OK') : style.red('FAILED')}: ${results.filter((r) => r.ok).length}/${results.length} snapshot(s) reproducible\n`,
  );
  return ok ? 0 : 1;
}

function runList(flags, ctx) {
  const { dataDir, store } = requireStore(flags, ctx);
  const snapshots = sortedSnapshots(store);
  const items = snapshots.map((snapshot) => {
    const verification = verifySnapshot(snapshot, store);
    return {
      id: snapshot.id,
      created_at: snapshot.created_at ?? null,
      data_digest: snapshot.data_digest ?? null,
      counts: snapshot.counts ?? null,
      reproducible: verification.ok,
      issues: verification.issues.map((issue) => issue.code),
    };
  });
  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify({ count: items.length, data_dir: dataDir, items }, null, 2)}\n`);
    return 0;
  }
  if (items.length === 0) {
    ctx.stdout.write('No snapshots found; run "qa snapshot create".\n');
    return 0;
  }
  const table = formatTable(items, [
    { header: 'ID', value: (row) => row.id },
    { header: 'CREATED', value: (row) => row.created_at ?? '-' },
    { header: 'DIGEST', value: (row) => shortDigest(row.data_digest) },
    {
      header: 'COUNTS',
      value: (row) =>
        row.counts
          ? `assets ${row.counts.assets}, sets ${row.counts.test_sets}, plans ${row.counts.test_plans}, runs ${row.counts.test_runs}`
          : '-',
    },
    { header: 'REPRODUCIBLE', value: (row) => (row.reproducible ? 'yes' : `no (${row.issues.join(', ')})`) },
  ]);
  ctx.stdout.write(`${table}\n`);
  return 0;
}

function runShow(flags, ctx) {
  const { store } = requireStore(flags, ctx);
  const snapshots = selectSnapshots(store, flags);
  if (snapshots.length === 0) {
    throw new QaError('No snapshots found; run "qa snapshot create" first.', {
      code: 'snapshot-missing',
    });
  }
  if (snapshots.length > 1) {
    throw new QaError('snapshot show expects a single snapshot; pass --id <id>', {
      code: 'invalid-usage',
    });
  }
  ctx.stdout.write(`${JSON.stringify(snapshots[0], null, 2)}\n`);
  return 0;
}

export function runSnapshot(positionals, flags, ctx) {
  const subcommand = positionals[0] ?? 'create';
  switch (subcommand) {
    case 'create':
      return runCreate(flags, ctx);
    case 'verify':
      return runVerify(flags, ctx);
    case 'list':
      return runList(flags, ctx);
    case 'show':
      return runShow(flags, ctx);
    default:
      throw new QaError(
        `Unknown snapshot subcommand "${subcommand}". Use create, verify, list or show.`,
        { code: 'invalid-usage' },
      );
  }
}
