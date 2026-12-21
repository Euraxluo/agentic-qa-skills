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
import {
  runCases,
  runEvidence,
  runFailures,
  runGate,
  runOverview,
  runRequirements,
  runRisk,
  runRuns,
  runScenarios,
  runSets,
} from './commands/domain.js';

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
  'gap',
  'open',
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

export const HELP_TEXT = `QA Suite — qa CLI

Usage:
  qa <command> [options]

Quality overview:
  overview [--json]                     (alias: dashboard)
      Quality overview: release gate verdict, QA objects, coverage, risk, runs, failures and evidence.
  risk report [--json]
      Risk & coverage report: risk distribution, uncovered critical/high assets, per-component coverage, requirement gaps.
  gate check [--strict] [--json]
      Release gate verdict with one result per check. --strict exits 1 when the gate is blocked.

Requirements & design:
  requirements list [--kind <requirement|business_rule>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--gap] [--q <text>] [--json]
      List requirements and business rules with the scenarios and test cases traced to them.
  scenarios list [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]
      List scenarios with their upstream requirement/rule and downstream test cases.
  cases list [--kind <test_case|test_script>] [--lifecycle <l>] [--tag <t>] [--component <c>] [--q <text>] [--json]
      List test cases and automation scripts with what they cover.

Test management:
  sets list [--tag <t>] [--json]
      List dynamic test sets with their resolved size and selector description.
  sets resolve <setId> [--param key=value]... [--strict] [--json]
  sets resolve --all [--param key=value]... [--strict] [--json]
      Resolve one or every test set into a deterministic asset set.
  plans list [--json]
      List test plans with their targets and gates.
  plans resolve <planId> [--param key=value]... [--strict] [--json]
  plans resolve --all [--param key=value]... [--strict] [--json]
      Resolve a test plan (or all plans) into a deterministic asset set and evaluate gates.

Execution & results:
  runs list [--status <s>] [--plan <planId>] [--json]
      List test runs with status, results and timestamps.
  failures list [--open] [--asset <id>] [--component <c>] [--json]
      List failing/flaky/blocked results and the defects recorded in the QA asset corpus.
  evidence list [--kind <k>] [--run <runId>] [--asset <assetId>] [--json]
      List run evidence records and QA evidence assets.

Project, verification & UI:
  init [--dir <path>] [--project <name>] [--force]
      Scaffold qa-data/ with deterministic starter assets, test sets, plans, runs, evidence and a snapshot.
  validate [--data-dir <path>] [--skills-dir <path>] [--json]
      Validate schema, relationships, selector resolvability, snapshot reproducibility and the asset corpus. Exits 1 on errors.
  assets list [--type <t>] [--tag <tag>] [--lifecycle <s>] [--risk <r>] [--maturity <m>] [--component <c>] [--q <text>] [--json]
      List test assets. Repeat flags or use comma-separated values; multiple tags must all match.
  assets validate-contracts [--json]
      Validate QA asset envelopes and payloads against contracts/asset-envelope.schema.json and contracts/payloads/.
  snapshot [create] [--id <id>] [--json]
  snapshot verify [--all | --id <id>] [--json]
  snapshot list [--json]
  snapshot show [--id <id>]
      Create snapshots, verify reproducibility of existing snapshots, list or inspect them.
  serve [--port <port>] [--host <host>] [--data-dir <path>]
      Start the local QA dashboard and JSON API (default http://127.0.0.1:4317).

Compatibility aliases:
  summary       same report as "overview"
  dashboard     same report as "overview"

Developer / internal (not required for QA work):
  skills list [--bundle <id>] [--status <status>] [--json]
  skills show <skill-id> [--json]
  skills validate [--json]
  skills eval --skill <skill-id> | --all [--json]
      The internal skill registry: bundles, sub-skills, contracts, registry sync and eval cases.
  workflow show <workflow-id> [--json]
  workflow validate [--json]
      The internal workflow definitions behind the QA roles.

Global options:
  --data-dir <path>   QA data directory (default: ./qa-data)
  --json              Machine-readable JSON output
  --help, -h          Show help
  --version, -v       Show version

Examples:
  qa overview
  qa risk report --json
  qa gate check
  qa requirements list --gap
  qa scenarios list --component auth-service
  qa cases list --kind test_case
  qa sets resolve ts-component-regression --param component=checkout-web --json
  qa plans resolve plan-auth-release --json
  qa runs list --status failed
  qa failures list --open
  qa evidence list --kind log
  qa validate
  qa serve --port 4317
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
    // QA overview / risk / release gate
    case 'overview':
    case 'dashboard':
      return runOverview(rest, flags, ctx);
    case 'risk':
      return runRisk(rest, flags, ctx);
    case 'gate':
      return runGate(rest, flags, ctx);

    // QA design objects
    case 'requirements':
      return runRequirements(rest, flags, ctx);
    case 'scenarios':
      return runScenarios(rest, flags, ctx);
    case 'cases':
      return runCases(rest, flags, ctx);

    // Test management
    case 'sets':
      return runSets(rest, flags, ctx);
    case 'plans':
      return runPlans(rest, flags, ctx);

    // Execution and results
    case 'runs':
      return runRuns(rest, flags, ctx);
    case 'failures':
      return runFailures(rest, flags, ctx);
    case 'evidence':
      return runEvidence(rest, flags, ctx);

    // Project, verification and UI
    case 'init':
      return runInit(rest, flags, ctx);
    case 'validate':
      return runValidate(rest, flags, ctx);
    case 'summary':
      return runSummary(rest, flags, ctx);
    case 'assets':
      return runAssets(rest, flags, ctx);
    case 'snapshot':
      return runSnapshot(rest, flags, ctx);
    case 'serve':
      return runServe(rest, flags, ctx);

    // Internal / developer commands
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
