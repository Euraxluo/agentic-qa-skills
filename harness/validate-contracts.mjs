#!/usr/bin/env node
// Contract schema + asset contract (envelope and payload) validation.
import { runHarnessCli, parseHarnessArgs } from './index.mjs';

process.exit(runHarnessCli('validate-contracts', parseHarnessArgs()));
