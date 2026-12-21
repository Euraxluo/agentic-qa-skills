import { CHECK_STATUS } from './evals.js';

/**
 * The named deterministic checks of the QA skill ecosystem harness.
 *
 * Each check owns a set of error codes, so `node harness/<name>.mjs`,
 * `qa validate` and the dashboard all report the same finding for the same
 * concern. Nothing here executes tests, calls a model or touches the network:
 * a state that was not computed is reported as NOT_RUN / BLOCKED.
 */
export const HARNESS_CHECKS = {
  'lint-skills': {
    title: 'Bundle and sub-skill contract lint',
    description:
      'SKILL.md frontmatter, skill.yaml/bundle.yaml contract, package layout, resource links and eval case fields.',
  },
  'validate-contracts': {
    title: 'Contract schema and asset contract validation',
    description: 'Contract schemas load and every asset envelope plus payload validates against them.',
  },
  'check-registry': {
    title: 'Registry / disk consistency',
    description:
      'registry/skills.json lists exactly the bundles and sub-skills on disk with matching version, category, permissions, dependencies, adapters and eval cases.',
  },
  'check-dependencies': {
    title: 'Skill reference and dependency resolution',
    description:
      'Every declared skill dependency and every workflow stage skill resolves to a skill in this repository.',
  },
  'check-traceability': {
    title: 'Requirement to scenario to test case coverage',
    description:
      'Traceability relationships resolve, asset ids use the declared prefix and coverage gaps are reported.',
  },
  'check-evidence': {
    title: 'Evidence binding and promotion evidence',
    description:
      'Evidence carries run/build/commit/target, promotion is supported by passing records and non-pass results never promote.',
  },
  'check-versions': {
    title: 'Version and provenance independence',
    description:
      'Asset version, schema version and skill version stay independent and every change is recorded.',
  },
  'run-evals': {
    title: 'Eval static checks',
    description:
      'Every eval case runs its deterministic checks; not_run and blocked are reported separately from pass.',
  },
};

const EVIDENCE_CODES = new Set([
  'runtime-record-unbound',
  'evidence-binding-mismatch',
  'validation-evidence-missing',
  'lifecycle-unsupported',
  'revalidation-required-promoted',
  'latest-validation-not-pass',
  'provenance-skill-unbound',
  'asset-payload-missing',
]);

const VERSION_CODES = new Set([
  'version-history-incomplete',
  'version-history-gap',
  'version-history-mismatch',
  'version-schema-drift',
  'version-skill-drift',
  'version-schema-unknown',
  'skill-version-drift',
  'generation-skill-unknown',
]);

const TRACEABILITY_CODES = new Set([
  'traceability-relationship-missing',
  'traceability-prefix-mismatch',
  'relationship-target-missing',
  'relationship-target-type-mismatch',
  'relationship-owner-mismatch',
  'relationship-duplicate-id',
  'relationship-ref-missing',
  'envelope-duplicate-id',
  'envelope-file-name-mismatch',
]);

export const evalFindings = (evals) =>
  evals.cases.flatMap((item) =>
    item.verdict === CHECK_STATUS.PASS
      ? []
      : item.checks
          .filter((check) => check.status !== CHECK_STATUS.PASS)
          .map((check) => ({
            code: `eval-${check.status.toLowerCase()}`,
            path: item.file,
            message: `${item.id} · ${check.id}: ${check.detail}`,
          })),
  );

function summarise(name, errors, warnings, extra = {}) {
  const meta = HARNESS_CHECKS[name];
  return {
    id: name,
    title: meta.title,
    description: meta.description,
    status: errors.length === 0 ? 'pass' : 'fail',
    errors,
    warnings,
    ...extra,
  };
}

/** Route a completed ecosystem report into the named harness checks. */
export function runHarnessChecks(report) {
  const skillErrors = report.skills.errors;
  const dependencyErrors = report.errors.filter(
    (item) => item.code === 'dependency-unresolved' || item.code === 'stage-skill-unresolved',
  );
  const traceabilityErrors = report.errors.filter((item) => TRACEABILITY_CODES.has(item.code));
  const evidenceErrors = report.errors.filter((item) => EVIDENCE_CODES.has(item.code));
  const versionErrors = report.errors.filter((item) => VERSION_CODES.has(item.code));
  const assigned = new Set([
    ...skillErrors,
    ...dependencyErrors,
    ...traceabilityErrors,
    ...evidenceErrors,
    ...versionErrors,
  ]);
  const contractErrors = [
    ...report.contracts.errors,
    ...report.envelopes.errors,
    ...report.errors.filter(
      (item) =>
        !assigned.has(item) &&
        (item.code.startsWith('asset-') ||
          item.code.startsWith('payload-') ||
          item.code.startsWith('contract-') ||
          item.code.startsWith('envelope-')),
    ),
  ];

  const checks = [
    summarise('lint-skills', skillErrors, report.skills.warnings, {
      counts: report.skills.counts,
    }),
    summarise('validate-contracts', contractErrors, report.envelopes.warnings, {
      contract_version: report.contracts.contract_version,
      payload_schemas: report.contracts.payload_schemas.length,
      assets_checked: report.envelopes.counts.total,
    }),
    summarise('check-registry', report.registry.errors, [], {
      bundles: report.registry.data?.counts?.bundles ?? 0,
      subskills: report.registry.data?.counts?.subskills ?? 0,
    }),
    summarise('check-dependencies', dependencyErrors, [], {}),
    summarise('check-traceability', traceabilityErrors, [], {
      coverage: report.envelopes.traceability.totals,
      orphans: report.envelopes.traceability.orphans,
    }),
    summarise('check-evidence', evidenceErrors, [], {
      runtime_evidence: report.sections.runtime_evidence,
    }),
    summarise('check-versions', versionErrors, [], {}),
    summarise('run-evals', evalFindings(report.evals), [], {
      summary: report.evals.summary,
    }),
  ];

  const errors = checks.flatMap((check) => check.errors);
  return { ok: errors.length === 0, checks, errors };
}
