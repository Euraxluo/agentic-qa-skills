#!/usr/bin/env node
// Asset version, schema version and skill version independence.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('check-versions', parseHarnessArgs()));
