import fs from 'node:fs';
import path from 'node:path';
import { QaError } from '../lib/errors.js';
import { style } from '../lib/format.js';
import { createSnapshot } from '../lib/snapshot.js';
import { buildStarterData } from '../lib/starter-data.js';
import { COLLECTION_DIRS, loadStore } from '../lib/store.js';
import { ensureDir, writeJson } from '../lib/util.js';

export function runInit(positionals, flags, ctx) {
  const root = path.resolve(ctx.cwd, typeof flags.dir === 'string' ? flags.dir : '.');
  const dataDir = path.join(root, 'qa-data');
  const existingEntries = fs.existsSync(dataDir) ? fs.readdirSync(dataDir) : [];
  if (existingEntries.length > 0 && !flags.force) {
    throw new QaError(
      `Refusing to scaffold into non-empty "${path.relative(ctx.cwd, dataDir) || 'qa-data'}" (use --force to overwrite starter files)`,
      {
        code: 'init-non-empty',
        hint: 'Use --force to overwrite starter files, or --dir to target another project folder.',
      },
    );
  }

  const project =
    typeof flags.project === 'string' && flags.project.trim()
      ? flags.project.trim()
      : path.basename(root) || 'qa-project';
  const starter = buildStarterData({ project });
  const files = [];
  const write = (relative, value) => {
    writeJson(path.join(dataDir, relative), value);
    files.push(relative);
  };

  write('config.json', starter.config);
  for (const key of ['assets', 'testSets', 'testPlans', 'testRuns', 'evidence']) {
    const dirName = COLLECTION_DIRS[key];
    ensureDir(path.join(dataDir, dirName));
    for (const record of starter[key]) {
      write(path.posix.join(dirName, `${record.id}.json`), record);
    }
  }
  const snapshotsDir = COLLECTION_DIRS.snapshots;
  ensureDir(path.join(dataDir, snapshotsDir));
  const store = loadStore(dataDir);
  const created = createSnapshot(store, dataDir, { createdAt: starter.snapshotCreatedAt });
  files.push(path.posix.join(snapshotsDir, `${created.snapshot.id}.json`));

  const payload = {
    ok: true,
    root,
    data_dir: dataDir,
    project,
    files_written: files,
    counts: {
      assets: starter.assets.length,
      test_sets: starter.testSets.length,
      test_plans: starter.testPlans.length,
      test_runs: starter.testRuns.length,
      evidence: starter.evidence.length,
      snapshots: 1,
    },
    snapshot: {
      id: created.snapshot.id,
      data_digest: created.snapshot.data_digest,
    },
  };

  if (flags.json) {
    ctx.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 0;
  }

  const relativeDataDir = path.relative(ctx.cwd, dataDir) || 'qa-data';
  ctx.stdout.write(`${style.green('✔')} Scaffolded QA data in ${style.bold(relativeDataDir)}\n`);
  ctx.stdout.write(`  project: ${project}\n`);
  ctx.stdout.write(`  wrote ${files.length} files\n`);
  ctx.stdout.write(
    `  ${payload.counts.assets} assets, ${payload.counts.test_sets} test sets, ${payload.counts.test_plans} plans, ${payload.counts.test_runs} runs, ${payload.counts.evidence} evidence records\n`,
  );
  ctx.stdout.write(
    `  snapshot ${created.snapshot.id} (${created.snapshot.data_digest.slice(0, 19)}…)\n`,
  );
  ctx.stdout.write(
    `Next: ${style.cyan('node bin/qa.js validate')} and ${style.cyan('node bin/qa.js serve')}\n`,
  );
  return 0;
}
