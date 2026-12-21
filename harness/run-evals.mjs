#!/usr/bin/env node
// Eval static checks. Reports pass / fail / not_run / blocked separately.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('run-evals', parseHarnessArgs()));
