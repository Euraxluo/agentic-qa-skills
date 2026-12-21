#!/usr/bin/env node
// Registry / disk consistency: registry/skills.json must mirror the skill tree.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('check-registry', parseHarnessArgs()));
