#!/usr/bin/env node
// Run every deterministic harness check in one pass.
import { runHarnessCli, parseHarnessArgs, REPO_ROOT } from './index.mjs';

process.exit(runHarnessCli('all', { root: REPO_ROOT, ...parseHarnessArgs() }));
