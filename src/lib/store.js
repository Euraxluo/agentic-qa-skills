import fs from 'node:fs';
import path from 'node:path';
import { listJsonFiles, readJson, isPlainObject } from './util.js';

export const COLLECTION_DIRS = {
  assets: 'assets',
  testSets: 'test-sets',
  testPlans: 'test-plans',
  testRuns: 'test-runs',
  evidence: 'evidence',
  snapshots: 'snapshots',
};

export function resolveDataDir(flags = {}, cwd = process.cwd()) {
  const value = typeof flags['data-dir'] === 'string' ? flags['data-dir'] : 'qa-data';
  return path.resolve(cwd, value);
}

export function resolveSkillsDir(flags = {}, dataDir, cwd = process.cwd()) {
  if (typeof flags['skills-dir'] === 'string') return path.resolve(cwd, flags['skills-dir']);
  const fromProject = path.join(path.dirname(dataDir), 'skills');
  if (fs.existsSync(fromProject)) return fromProject;
  return path.join(cwd, 'skills');
}

export function emptyStore(dataDir) {
  return {
    dataDir,
    exists: false,
    config: null,
    configError: null,
    files: Object.fromEntries(Object.keys(COLLECTION_DIRS).map((key) => [key, []])),
    assets: [],
    testSets: [],
    testPlans: [],
    testRuns: [],
    evidence: [],
    snapshots: [],
    loadErrors: [],
  };
}

/**
 * Load the whole qa-data directory. Never throws on malformed JSON: parse
 * problems are collected in `loadErrors` so `validate` can report all of them.
 */
export function loadStore(dataDir) {
  const resolved = path.resolve(dataDir);
  const store = emptyStore(resolved);
  if (!fs.existsSync(resolved)) {
    store.loadErrors.push({
      code: 'data-dir-missing',
      path: resolved,
      message: `QA data directory not found: ${resolved}`,
    });
    return store;
  }
  store.exists = true;
  const configPath = path.join(resolved, 'config.json');
  if (fs.existsSync(configPath)) {
    try {
      const config = readJson(configPath);
      if (!isPlainObject(config)) throw new Error('config.json must contain a JSON object');
      store.config = config;
    } catch (error) {
      store.configError = error.message;
      store.loadErrors.push({
        code: 'json-parse',
        path: 'config.json',
        message: `Could not parse config.json: ${error.message}`,
      });
    }
  }
  for (const [key, dirName] of Object.entries(COLLECTION_DIRS)) {
    const dir = path.join(resolved, dirName);
    for (const fileName of listJsonFiles(dir)) {
      const relative = path.posix.join(dirName, fileName);
      try {
        const record = readJson(path.join(dir, fileName));
        if (!isPlainObject(record)) throw new Error('record must be a JSON object');
        store.files[key].push({ file: relative, record });
        store[key].push(record);
      } catch (error) {
        store.loadErrors.push({
          code: 'json-parse',
          path: relative,
          message: `Could not parse ${relative}: ${error.message}`,
        });
      }
    }
    store[key].sort((a, b) => String(a.id ?? '').localeCompare(String(b.id ?? '')));
  }
  return store;
}

export function findById(records, id) {
  if (typeof id !== 'string') return null;
  return records.find((record) => record.id === id) ?? null;
}
