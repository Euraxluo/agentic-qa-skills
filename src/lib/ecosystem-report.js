import path from 'node:path';
import { loadSkillTree, validateSkillTree, loadRegistry, compareRegistry, buildRegistry } from './skill-bundles.js';
import { loadContracts, ecosystemPaths, resolveEcosystemRoot } from './ecosystem.js';
import { loadWorkflows } from './workflows.js';
import { loadEnvelopeCorpus, validateEnvelopeCorpus } from './asset-contracts.js';
import { runEvals } from './evals.js';
import { runHarnessChecks, evalFindings } from './harness-checks.js';

const RUNTIME_EVIDENCE_REASON =
  'No runtime execution happens during static validation. Runtime evidence stays NOT_RUN until a real run binds evidence to run_id, build_id, commit and target.';

function sectionSummary(errors, warnings) {
  return {
    status: errors.length === 0 ? 'pass' : 'fail',
    errors: errors.length,
    warnings: warnings.length,
  };
}

/** Compact, dashboard-friendly projection of the skill tree. */
export function summariseSkillTree(tree) {
  return {
    bundles: tree.bundles.map((bundle) => ({
      bundle_id: bundle.id,
      name: bundle.contract?.identity?.name ?? bundle.id,
      category: bundle.contract?.identity?.category ?? null,
      version: bundle.contract?.identity?.version ?? null,
      status: bundle.contract?.identity?.status ?? null,
      license: bundle.contract?.identity?.license ?? null,
      source: bundle.contract?.identity?.source ?? null,
      owner: bundle.contract?.identity?.owner ?? null,
      path: bundle.path,
      objective: bundle.contract?.objective ?? null,
      permissions: bundle.contract?.permissions ?? null,
      dependencies: bundle.contract?.dependencies ?? null,
      adapters: (bundle.contract?.adapters ?? []).map((adapter) => ({
        id: adapter.id,
        kind: adapter.kind,
        description: adapter.description,
        entry: adapter.entry ?? null,
        metadata_only: adapter.metadata_only === true,
      })),
      inputs: bundle.contract?.inputs?.asset_types ?? [],
      outputs: bundle.contract?.outputs?.asset_types ?? [],
      oracle_policy: bundle.contract?.evaluation?.oracle_policy ?? null,
      subskills: bundle.subskills.map((sub) => ({
        skill_id: sub.skillId,
        id: sub.id,
        name: sub.contract?.identity?.name ?? sub.id,
        version: sub.contract?.identity?.version ?? null,
        status: sub.contract?.identity?.status ?? null,
        category: sub.contract?.identity?.category ?? null,
        objective: sub.contract?.objective ?? null,
        path: sub.path,
        permissions: sub.contract?.permissions ?? null,
        dependencies: sub.contract?.dependencies ?? null,
        adapters: (sub.contract?.adapters ?? []).map((adapter) => adapter.id),
        outputs: sub.contract?.outputs?.asset_types ?? [],
        inputs: sub.contract?.inputs?.asset_types ?? [],
        oracle_policy: sub.contract?.evaluation?.oracle_policy ?? null,
        eval_cases: sub.evalCases.map((evalCase) => evalCase.data?.id).filter(Boolean),
        references: sub.references,
        examples: sub.examples,
        scripts: sub.scripts,
        has_skill_yaml: Boolean(sub.contract),
      })),
    })),
  };
}

/**
 * Load and validate the whole QA skill ecosystem: contracts, skill bundles,
 * registry, workflows, asset corpus and eval cases. Nothing here touches the
 * network and nothing claims results it did not compute.
 */
export function buildEcosystemReport(options = {}) {
  const root = options.root ? path.resolve(options.root) : resolveEcosystemRoot(options);
  const paths = ecosystemPaths(root, options.dataDir);
  const contracts = loadContracts(paths);
  const tree = loadSkillTree(paths);
  const skillReport = validateSkillTree(tree, contracts);
  const registry = loadRegistry(paths);
  const registryComparison = registry.data
    ? compareRegistry(registry.data, tree)
    : { errors: [], drift: [] };
  const workflows = loadWorkflows(paths, { tree });
  const corpus = loadEnvelopeCorpus(paths.envelopeDir);

  const skillVersions = new Map();
  const registrySkillIds = new Set();
  for (const bundle of tree.bundles) {
    if (bundle.contract?.identity?.skill_id) {
      skillVersions.set(bundle.contract.identity.skill_id, bundle.contract.identity.version);
      registrySkillIds.add(bundle.contract.identity.skill_id);
    }
    for (const sub of bundle.subskills) {
      if (sub.contract?.identity?.skill_id) {
        skillVersions.set(sub.contract.identity.skill_id, sub.contract.identity.version);
        registrySkillIds.add(sub.contract.identity.skill_id);
      }
    }
  }

  const envelopeReport = validateEnvelopeCorpus(contracts, corpus, {
    registrySkillIds: registrySkillIds.size > 0 ? registrySkillIds : null,
    skillVersions: skillVersions.size > 0 ? skillVersions : null,
  });
  const evals = runEvals(tree, contracts, { skillId: options.skillId });
  const evalErrors = evalFindings(evals);

  const staticErrors = [
    ...contracts.errors,
    ...skillReport.errors,
    ...registry.errors,
    ...registryComparison.errors,
    ...workflows.errors,
    ...envelopeReport.errors,
  ];
  // Eval failures are real validation errors, but they stay in their own layer
  // (`eval_static_checks`) so static validation and eval checks are never
  // conflated.
  const errors = [...staticErrors, ...evalErrors];
  const warnings = [...skillReport.warnings, ...workflows.warnings, ...envelopeReport.warnings];

  const pendingRuntime = envelopeReport.assets
    .filter((asset) => ['reviewed', 'validated', 'draft'].includes(asset.lifecycle))
    .map((asset) => asset.asset_id)
    .sort();

  const evalStatus = evals.summary.status;
  const sections = {
    static_validation: {
      ...sectionSummary(staticErrors, warnings),
      detail: {
        contracts: sectionSummary(contracts.errors, []),
        skills: sectionSummary(skillReport.errors, skillReport.warnings),
        registry: sectionSummary([...registry.errors, ...registryComparison.errors], []),
        workflows: sectionSummary(workflows.errors, workflows.warnings),
        asset_contracts: sectionSummary(envelopeReport.errors, envelopeReport.warnings),
      },
    },
    eval_static_checks: {
      status: evalStatus,
      ok: evals.ok,
      cases: evals.summary.total,
      pass: evals.summary.pass,
      fail: evals.summary.fail,
      not_run: evals.summary.not_run,
      blocked: evals.summary.blocked,
      insufficient_evidence: evals.summary.insufficient_evidence,
      detail: evals.checks,
    },
    runtime_evidence: {
      status: 'NOT_RUN',
      reason: RUNTIME_EVIDENCE_REASON,
      assets_without_runtime_evidence: pendingRuntime,
    },
  };

  const subskillCount = tree.bundles.reduce((total, bundle) => total + bundle.subskills.length, 0);

  // The harness is a view over the same findings, grouped by concern, so
  // `qa validate` can report it without running a second validation pass.
  const harness = runHarnessChecks({
    skills: { counts: { bundles: tree.bundles.length, subskills: subskillCount, eval_cases: evals.summary.total }, errors: skillReport.errors, warnings: skillReport.warnings },
    registry: { errors: [...registry.errors, ...registryComparison.errors], data: registry.data },
    envelopes: { errors: envelopeReport.errors, warnings: envelopeReport.warnings, counts: envelopeReport.counts, traceability: envelopeReport.traceability },
    contracts: { errors: contracts.errors, contract_version: contracts.contractVersion, payload_schemas: Object.keys(contracts.schemas.payloads).sort() },
    evals,
    errors,
    sections,
  });
  sections.static_validation.detail.harness = {
    status: harness.ok ? 'pass' : 'fail',
    ok: harness.ok,
    errors: harness.checks.filter((check) => check.status !== 'pass').length,
    warnings: 0,
    checks: harness.checks.map((check) => ({ id: check.id, status: check.status })),
  };

  const staticHarnessFailed = harness.checks.some(
    (check) => check.id !== 'run-evals' && check.status !== 'pass',
  );
  const status =
    staticErrors.length > 0 || staticHarnessFailed || evals.summary.fail > 0
      ? 'fail'
      : evals.summary.blocked > 0
        ? 'blocked'
        : evals.summary.not_run > 0
          ? 'not_run'
          : evals.summary.insufficient_evidence > 0
            ? 'insufficient_evidence'
            : 'pass';
  const ok = status === 'pass';

  return {
    root,
    paths,
    ok,
    status,
    errors,
    warnings,
    contracts: {
      ok: contracts.errors.length === 0,
      errors: contracts.errors,
      contract_version: contracts.contractVersion,
      envelope_schema_versions: contracts.envelopeSchemaVersions,
      payload_schemas: Object.keys(contracts.schemas.payloads).sort(),
      payload_versions: contracts.payloadVersions,
    },
    skills: {
      ok: skillReport.errors.length === 0,
      errors: skillReport.errors,
      warnings: skillReport.warnings,
      exists: tree.exists,
      counts: {
        bundles: tree.bundles.length,
        subskills: subskillCount,
        eval_cases: evals.summary.total,
      },
      summary: summariseSkillTree(tree),
    },
    registry: {
      ok: registry.errors.length === 0 && registryComparison.errors.length === 0,
      exists: registry.exists,
      errors: [...registry.errors, ...registryComparison.errors],
      data: registry.data,
      expected_counts: buildRegistry(tree).counts,
      drift: registryComparison.drift,
    },
    workflows: {
      ok: workflows.errors.length === 0,
      exists: workflows.exists,
      errors: workflows.errors,
      warnings: workflows.warnings,
      items: workflows.workflows.map((workflow) => ({
        id: workflow.id,
        name: workflow.data.name,
        version: workflow.data.version,
        description: workflow.data.description,
        file: workflow.file,
        entry_criteria: workflow.data.entry_criteria ?? [],
        exit_criteria: workflow.data.exit_criteria ?? [],
        artifact_contracts: workflow.data.artifact_contracts ?? [],
        stages: (workflow.data.stages ?? []).map((stage) => ({
          id: stage.id,
          name: stage.name,
          actor: stage.actor,
          skills: stage.skills ?? [],
          inputs: stage.inputs ?? {},
          outputs: stage.outputs ?? {},
          gate: stage.gate ?? null,
          on_fail: stage.on_fail ?? null,
        })),
      })),
    },
    envelopes: {
      ok: envelopeReport.errors.length === 0,
      exists: envelopeReport.exists,
      dir: envelopeReport.dir,
      errors: envelopeReport.errors,
      warnings: envelopeReport.warnings,
      counts: envelopeReport.counts,
      traceability: {
        requirements: envelopeReport.traceability.requirements,
        totals: envelopeReport.traceability.totals,
        orphans: envelopeReport.traceability.orphans,
      },
      assets: envelopeReport.assets.map((asset) => ({
        asset_id: asset.asset_id,
        asset_type: asset.asset_type,
        version: asset.version,
        schema_version: asset.schema_version,
        lifecycle: asset.lifecycle,
        maturity: asset.maturity,
        title: asset.title,
        tags: asset.tags,
        scope: asset.scope,
        provenance: asset.provenance,
        generation: asset.generation,
        validation_records: asset.validation_records,
        relationships: asset.relationships,
        evidence_refs: asset.evidence_refs,
        revalidation_required: asset.revalidation_required,
      })),
    },
    evals: { ok: evals.ok, ...evals },
    harness: { ok: harness.ok, checks: harness.checks },
    sections,
    // Internal structures reused by the harness scripts.
    _tree: tree,
    _contracts: contracts,
    _skillReport: skillReport,
    _workflows: workflows,
    _envelopeReport: envelopeReport,
  };
}

export function stripInternals(report) {
  const { _tree, _contracts, _skillReport, _workflows, _envelopeReport, ...rest } = report;
  void _tree;
  void _contracts;
  void _skillReport;
  void _workflows;
  void _envelopeReport;
  return rest;
}
