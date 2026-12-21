import { QaError } from './lib/errors.js';
import { getVersion } from './lib/package-info.js';
import { runInit } from './commands/init.js';
import { runValidate } from './commands/validate.js';
import { runSummary } from './commands/summary.js';
import { runAssets } from './commands/assets.js';
import { runPlans } from './commands/plans.js';
import { runSnapshot } from './commands/snapshot.js';
import { runServe } from './commands/serve.js';
import { runSkills } from './commands/skills.js';
import { runWorkflow } from './commands/workflow.js';

export { getVersion };

const BOOLEAN_FLAGS = new Set([
  'json',
  'help',
  'version',
  'force',
  'all',
  'quiet',
  'strict',
  'no-color',
]);

export function parseArgv(argv = []) {
  const positionals = [];
  const flags = {};

  const setFlag = (key, value) => {
    if (key in flags) {
      flags[key] = Array.isArray(flags[key]) ? [...flags[key], value] : [flags[key], value];
    } else {
      flags[key] = value;
    }
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--') {
      positionals.push(...argv.slice(index + 1));
      break;
    }
    if (arg === '-h') {
      flags.help = true;
      continue;
    }
    if (arg === '-v') {
      flags.version = true;
      continue;
    }
    if (arg === '-p') {
      const next = argv[index + 1];
      if (next === undefined) throw new QaError('Option "-p" requires a port value', { code: 'missing-flag-value' });
      flags.port = next;
      index += 1;
      continue;
    }
    if (arg.startsWith('--')) {
      const equalIndex = arg.indexOf('=');
      if (equalIndex !== -1) {
        const key = arg.slice(2, equalIndex);
        const value = arg.slice(equalIndex + 1);
        if (key.startsWith('no-')) setFlag(key.slice(3), false);
        else setFlag(key, BOOLEAN_FLAGS.has(key) ? value !== 'false' : value);
        continue;
      }
      const key = arg.slice(2);
      if (key.startsWith('no-')) {
        setFlag(key.slice(3), false);
        continue;
      }
      if (BOOLEAN_FLAGS.has(key)) {
        setFlag(key, true);
        continue;
      }
      const next = argv[index + 1];
      if (next === undefined) {
        throw new QaError(`Option "--${key}" requires a value`, { code: 'missing-flag-value' });
      }
      setFlag(key, next);
      index += 1;
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      throw new QaError(`Unknown option "${arg}"`, { code: 'unknown-option' });
    }
    positionals.push(arg);
  }

  return { positionals, flags };
}

export const HELP_TEXT = `Agentic QA Skills Suite — qa CLI

Usage:
  qa <command> [options]

Commands:
  init [--dir <path>] [--project <name>] [--force]
      Scaffold qa-data/ with deterministic starter assets, test sets, plans, runs, evidence and a snapshot.

  validate [--data-dir <path>] [--skills-dir <path>] [--json]
      Validate schema, relationships, selector resolvability, snapshot reproducibility and skills. Exits 1 on errors.

  summary [--data-dir <path>] [--json]
      Print QA health: asset counts, risk, coverage, run status, recent failures, dynamic test sets and plans.

  assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]
      List QA assets. Repeat flags or use comma-separated values; multiple tags must all match.

  assets validate-contracts [--json]
      Validate asset envelopes and payloads against contracts/asset-envelope.schema.json and contracts/payloads/.

  skills list [--bundle <id>] [--status <status>] [--json]
      List registered sub-skills with version, category, outputs and eval counts.

  skills show <skill-id> [--json]
      Show one bundle or sub-skill: contract summary, permissions, dependencies and eval verdicts.

  skills validate [--json]
      Validate contracts, bundles, sub-skills, registry, workflows, asset contracts and eval cases. Exits 1 on errors.

  skills eval --skill <skill-id> | --all [--json]
      Run the deterministic static checks of every eval case. Reports pass, fail, not_run and blocked separately.

  workflow show <workflow-id> [--json]
      Print a workflow: stages, inputs/outputs, gates and failure return paths.

  workflow validate [--json]
      Validate workflow structure, skill references, gates and return paths. Exits 1 on errors.

  plans list [--json]
      List test plans with their targets and gates.

  plans resolve <planId> [--param key=value]... [--strict] [--json]
  plans resolve --all [--param key=value]... [--strict] [--json]
      Resolve a test plan (or all plans) into a deterministic asset set and evaluate gates.

  snapshot [create] [--id <id>] [--json]
  snapshot verify [--all | --id <id>] [--json]
  snapshot list [--json]
  snapshot show [--id <id>]
      Create snapshots, verify reproducibility of existing snapshots, list or inspect them.

  serve [--port <port>] [--host <host>] [--data-dir <path>]
      Start the local dashboard and JSON API (default http://127.0.0.1:4317).

Global options:
  --data-dir <path>   QA data directory (default: ./qa-data)
  --json              Machine-readable JSON output
  --help, -h          Show help
  --version, -v       Show version

Examples:
  qa init --dir my-project
  qa validate
  qa summary
  qa assets list --tag smoke --risk critical
  qa plans resolve plan-auth-release --json
  qa plans resolve plan-checkout-hotfix --param component=checkout-web
  qa snapshot create
  qa serve --port 4317
  qa skills list --bundle qa-requirement-intelligence
  qa skills eval --all
  qa workflow show requirement-to-qa-assets
`;

export function printHelp(command, stdout = process.stdout) {
  if (command) {
    stdout.write(`Showing general help (requested for "${command}").\n\n`);
  }
  stdout.write(HELP_TEXT);
}

export async function main(argv = process.argv.slice(2), options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const { positionals, flags } = parseArgv(argv);
  const version = getVersion();

  if (flags.version && positionals.length === 0) {
    stdout.write(`${version}\n`);
    return 0;
  }
  const command = positionals[0];
  if (!command || command === 'help' || (flags.help && !command)) {
    if (flags.version) {
      stdout.write(`${version}\n`);
      return 0;
    }
    printHelp(null, stdout);
    return 0;
  }
  if (flags.help) {
    printHelp(command, stdout);
    return 0;
  }

  const ctx = { cwd, version, stdout, stderr };
  const rest = positionals.slice(1);

  switch (command) {
    case 'init':
      return runInit(rest, flags, ctx);
    case 'validate':
      return runValidate(rest, flags, ctx);
    case 'summary':
      return runSummary(rest, flags, ctx);
    case 'assets':
      return runAssets(rest, flags, ctx);
    case 'plans':
      return runPlans(rest, flags, ctx);
    case 'snapshot':
      return runSnapshot(rest, flags, ctx);
    case 'serve':
      return runServe(rest, flags, ctx);
    case 'skills':
      return runSkills(rest, flags, ctx);
    case 'workflow':
      return runWorkflow(rest, flags, ctx);
    default:
      throw new QaError(`Unknown command "${command}". Run "qa --help" for usage.`, {
        code: 'unknown-command',
      });
  }
}
