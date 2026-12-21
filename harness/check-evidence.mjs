#!/usr/bin/env node
// Evidence binding, promotion evidence and non-pass semantics.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('check-evidence', parseHarnessArgs()));
