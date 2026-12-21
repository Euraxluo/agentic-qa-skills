#!/usr/bin/env node
// Deterministic validator for qa-requirement-intelligence/requirement-ambiguity-analysis.
// Every sub-skill delegates to the shared harness so the contract is enforced
// the same way everywhere. No network, no model, no dependencies.
import { runSubskillChecks } from "../../../../../harness/index.mjs";

const result = runSubskillChecks("qa-requirement-intelligence/requirement-ambiguity-analysis");
for (const finding of result.findings) {
  console.error(`${finding.level.toUpperCase()} [${finding.code}] ${finding.path ?? ''} ${finding.message}`);
}
if (result.findings.some((finding) => finding.level === 'error')) {
  console.error(`✖ ${result.skill_id}: ${result.findings.length} finding(s)`);
  process.exit(1);
}
console.log(`✔ ${result.skill_id}: ${result.checks} static checks passed`);
