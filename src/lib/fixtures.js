import path from 'node:path';
import { createSnapshot } from './snapshot.js';
import { buildStarterData } from './starter-data.js';
import { COLLECTION_DIRS, loadStore } from './store.js';
import { ensureDir, writeJson } from './util.js';

/**
 * Write the deterministic starter dataset into a qa-data directory.
 * Useful for tests, demos, and bootstrapping examples.
 */
export function materializeStarterData(dataDir, options = {}) {
  const project = options.project ?? 'agentic-qa-skills';
  const starter = buildStarterData({ project });
  ensureDir(dataDir);
  writeJson(path.join(dataDir, 'config.json'), starter.config);
  for (const key of ['assets', 'testSets', 'testPlans', 'testRuns', 'evidence']) {
    const dirName = COLLECTION_DIRS[key];
    ensureDir(path.join(dataDir, dirName));
    for (const record of starter[key]) {
      writeJson(path.join(dataDir, dirName, `${record.id}.json`), record);
    }
  }
  ensureDir(path.join(dataDir, COLLECTION_DIRS.snapshots));
  let snapshot = null;
  if (options.snapshot !== false) {
    const store = loadStore(dataDir);
    snapshot = createSnapshot(store, dataDir, {
      createdAt: options.snapshotCreatedAt ?? starter.snapshotCreatedAt,
    }).snapshot;
  }
  return { starter, snapshot };
}
