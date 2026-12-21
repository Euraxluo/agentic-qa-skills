#!/usr/bin/env node
// Skill reference and dependency resolution across contracts and workflow stages.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('check-dependencies', parseHarnessArgs()));
