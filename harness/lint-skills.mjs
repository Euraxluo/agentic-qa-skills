#!/usr/bin/env node
// Bundle and sub-skill contract lint. See harness/index.mjs for the check contract.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('lint-skills', parseHarnessArgs()));
