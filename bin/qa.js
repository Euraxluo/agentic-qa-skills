#!/usr/bin/env node
import { main } from '../src/cli.js';
import { QaError } from '../src/lib/errors.js';

try {
  const code = await main(process.argv.slice(2));
  process.exitCode = typeof code === 'number' ? code : 0;
} catch (error) {
  if (error instanceof QaError) {
    process.stderr.write(`Error: ${error.message}\n`);
    if (error.details?.hint) process.stderr.write(`Hint: ${error.details.hint}\n`);
  } else {
    process.stderr.write(`Unexpected error: ${error?.stack ?? error}\n`);
  }
  if (process.env.QA_DEBUG && error?.stack) process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
}
