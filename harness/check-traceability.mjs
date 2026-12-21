#!/usr/bin/env node
// Requirement -> scenario -> test_case coverage and relationship integrity.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('check-traceability', parseHarnessArgs()));
