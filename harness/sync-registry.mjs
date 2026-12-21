#!/usr/bin/env node
/**
 * Regenerate (or verify) registry/skills.json from the skill tree on disk.
 *
 *   node harness/sync-registry.mjs --write   # rewrite the registry
 *   node harness/sync-registry.mjs           # verify only, exit 1 on drift
 *
 * The registry is the committed index of bundles, sub-skills, versions,
 * categories, permissions, dependencies, adapters and eval cases. Generating it
 * from disk keeps it honest: drift is impossible to fake because
 * `check-registry` recomputes exactly the same projection.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSkillTree, buildRegistry, compareRegistry } from '../src/lib/skill-bundles.js';
import { loadContracts, ecosystemPaths, resolveEcosystemRoot } from '../src/lib/ecosystem.js';
import { REPO_ROOT, parseHarnessArgs } from './index.mjs';

const options = parseHarnessArgs();
const root = options.root ?? REPO_ROOT;
const paths = ecosystemPaths(root, options.dataDir);
const contracts = loadContracts(paths);
const tree = loadSkillTree(paths);
const registry = buildRegistry(tree, { generatedAt: '2026-01-01T00:00:00.000Z' });

// Keep the previously committed timestamp so a no-op sync is a no-op diff.
if (fs.existsSync(paths.registryFile)) {
  try {
    const existing = JSON.parse(fs.readFileSync(paths.registryFile, 'utf8'));
    if (existing.generated_at) registry.generated_at = existing.generated_at;
  } catch {
    // A broken registry is replaced by the freshly generated one.
  }
}

const write = process.argv.includes('--write');
if (write) {
  fs.mkdirSync(path.dirname(paths.registryFile), { recursive: true });
  fs.writeFileSync(paths.registryFile, `${JSON.stringify(registry, null, 2)}\n`);
  process.stdout.write(
    `Wrote registry/skills.json: ${registry.counts.bundles} bundles, ${registry.counts.subskills} sub-skills, ${registry.counts.eval_cases} eval cases\n`,
  );
} else {
  let existing = null;
  if (fs.existsSync(paths.registryFile)) {
    try {
      existing = JSON.parse(fs.readFileSync(paths.registryFile, 'utf8'));
    } catch (error) {
      process.stdout.write(`registry/skills.json is not valid JSON: ${error.message}\n`);
      process.exit(1);
    }
  }
  const comparison = existing
    ? compareRegistry(existing, tree)
    : { errors: [{ code: 'registry-missing', path: 'registry/skills.json', message: 'registry/skills.json is missing' }] };
  const contractErrors = contracts.errors;
  if (comparison.errors.length || contractErrors.length) {
    for (const error of [...contractErrors, ...comparison.errors]) {
      process.stdout.write(`ERROR [${error.code}] ${error.path ?? ''}: ${error.message}\n`);
    }
    process.stdout.write('Registry is out of sync. Run: node harness/sync-registry.mjs --write\n');
    process.exit(1);
  }
  process.stdout.write(
    `Registry is in sync: ${registry.counts.bundles} bundles, ${registry.counts.subskills} sub-skills, ${registry.counts.eval_cases} eval cases\n`,
  );
}
