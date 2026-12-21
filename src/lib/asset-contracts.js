import fs from 'node:fs';
import path from 'node:path';
import { readJson, isPlainObject } from './util.js';
import { listFiles, checkAssetContract } from './ecosystem.js';

export const LIFECYCLE_ORDER = ['draft', 'validated', 'reviewed', 'proven', 'trusted'];

/** Non-pass outcomes. None of them may promote an asset or count as a pass. */
export const NON_PASS_RESULTS = ['fail', 'not_run', 'blocked', 'insufficient_evidence'];

/**
 * Which relationships each asset type must carry so the requirement ->
 * scenario -> test_case -> test_script -> evidence chain stays closed.
 */
export const TRACEABILITY_POLICY = {
  scenario: [{ type: 'derived_from', targets: ['requirement', 'business_rule'] }],
  test_case: [{ type: 'covers', targets: ['scenario'] }],
  test_script: [{ type: 'verifies', targets: ['test_case'] }],
  evidence: [{ type: 'derived_from', targets: ['test_script', 'test_case', 'defect', 'scenario'] }],
  defect: [{ type: 'evidenced_by', targets: ['evidence'] }],
};

export function loadEnvelopeCorpus(envelopeDir) {
  const errors = [];
  const assets = [];
  const resolved = envelopeDir ? path.resolve(envelopeDir) : null;
  if (!resolved || !fs.existsSync(resolved)) {
    return { exists: false, dir: resolved, assets, errors };
  }
  for (const fileName of listFiles(resolved)) {
    if (!fileName.endsWith('.json')) continue;
    const relative = path.posix.join('qa-data', 'envelope', fileName);
    let record;
    try {
      record = readJson(path.join(resolved, fileName));
    } catch (error) {
      errors.push({
        code: 'envelope-parse-error',
        path: relative,
        message: `Could not parse ${relative}: ${error.message}`,
      });
      continue;
    }
    if (!isPlainObject(record)) {
      errors.push({
        code: 'envelope-not-object',
        path: relative,
        message: `${relative} must contain a JSON object`,
      });
      continue;
    }
    assets.push({ file: fileName, path: relative, asset: record });
  }
  assets.sort((a, b) => String(a.asset.asset_id ?? a.file).localeCompare(String(b.asset.asset_id ?? b.file)));
  return { exists: true, dir: resolved, assets, errors };
}

const sourceSystems = (asset) => new Set((asset.provenance ?? []).map((entry) => entry.source));

function latestRecord(records) {
  if (records.length === 0) return null;
  return [...records].sort((a, b) => String(a.validated_at).localeCompare(String(b.validated_at))).at(-1);
}

/* ------------------------------------------------------------------ */
/* Promotion / evidence rules                                          */
/* ------------------------------------------------------------------ */

/**
 * Evaluate the lifecycle chain of a single asset. Returns structured evidence
 * about which levels are supported so callers can explain *why* a promotion is
 * refused instead of just failing.
 */
export function evaluateLifecycle(asset, evidenceById = new Map()) {
  const records = Array.isArray(asset.validation_records) ? asset.validation_records : [];
  const passed = (record) => record.result === 'pass';
  const staticPass = records.some((record) => record.kind === 'static' && passed(record));
  const reviewPass = records.some(
    (record) =>
      record.kind === 'review' && passed(record) && record.review?.decision === 'approved',
  );
  const runtimeRecords = records.filter((record) => record.kind === 'runtime');
  const runtimePass = runtimeRecords.some((record) => passed(record) && isBound(record.runtime));
  const evidenceRefs = new Set(asset.evidence_refs ?? []);
  for (const record of records) for (const ref of record.evidence_refs ?? []) evidenceRefs.add(ref);
  const resolvedEvidence = [...evidenceRefs].filter((ref) => evidenceById.has(ref));
  const provenanceSources = sourceSystems(asset);
  const supported = {
    draft: true,
    validated: staticPass,
    reviewed: staticPass && reviewPass,
    proven: staticPass && reviewPass && runtimePass && evidenceRefs.size > 0 && resolvedEvidence.length === evidenceRefs.size,
    trusted: false,
  };
  supported.trusted =
    supported.proven && provenanceSources.size >= 2 && asset.revalidation_required !== true;
  return {
    supported,
    records,
    evidenceRefs: [...evidenceRefs],
    resolvedEvidence,
    unresolvedEvidence: [...evidenceRefs].filter((ref) => !evidenceById.has(ref)),
    provenanceSources: [...provenanceSources],
    runtimePass,
    staticPass,
    reviewPass,
  };
}

function isBound(runtime) {
  return (
    isPlainObject(runtime) &&
    ['run_id', 'build_id', 'commit', 'target'].every(
      (key) => typeof runtime[key] === 'string' && runtime[key].length > 0,
    )
  );
}

/* ------------------------------------------------------------------ */
/* Corpus validation                                                   */
/* ------------------------------------------------------------------ */

export function validateEnvelopeCorpus(contracts, corpus, options = {}) {
  const errors = [...corpus.errors];
  const warnings = [];
  const assets = corpus.assets.map((entry) => entry.asset);
  const byId = new Map();
  const evidenceById = new Map();

  for (const entry of corpus.assets) {
    const id = entry.asset.asset_id;
    if (typeof id === 'string') {
      if (byId.has(id)) {
        errors.push({
          code: 'envelope-duplicate-id',
          path: entry.path,
          message: `Duplicate asset_id "${id}"`,
        });
      }
      byId.set(id, entry.asset);
      if (entry.asset.asset_type === 'evidence') evidenceById.set(id, entry.asset);
    }
    if (typeof id === 'string' && entry.file !== `${id}.json`) {
      errors.push({
        code: 'envelope-file-name-mismatch',
        path: entry.path,
        message: `File "${entry.file}" must be named "${id}.json"`,
      });
    }
  }

  const relationshipIds = new Map();
  for (const asset of assets) {
    for (const relationship of asset.relationships ?? []) {
      const id = relationship?.relationship_id;
      if (typeof id !== 'string') continue;
      if (relationshipIds.has(id)) {
        errors.push({
          code: 'relationship-duplicate-id',
          path: `qa-data/envelope/${asset.asset_id}.json#relationships`,
          message: `Duplicate relationship_id "${id}"`,
        });
      }
      relationshipIds.set(id, asset.asset_id);
    }
  }

  const registrySkills = options.registrySkillIds ?? null;
  const skillVersions = options.skillVersions ?? null;
  const allowedSchemaVersions = contracts.envelopeSchemaVersions ?? [];

  for (const entry of corpus.assets) {
    const { asset, path: assetPath } = entry;
    for (const problem of checkAssetContract(contracts, asset)) {
      errors.push({
        code: problem.code,
        path: `${assetPath}${problem.path === '$' ? '' : `#${problem.path}`}`,
        message: problem.message,
      });
    }
    if (!isPlainObject(asset.payload)) {
      errors.push({
        code: 'asset-payload-missing',
        path: `${assetPath}#payload`,
        message: 'Asset payload must be a JSON object',
      });
    }

    // Provenance binding: skill produced assets must name the producing skill.
    const generation = asset.generation ?? {};
    if (generation.origin === 'skill') {
      const bound = (asset.provenance ?? []).some(
        (item) =>
          item.skill_id === generation.skill_id && item.skill_version === generation.skill_version,
      );
      if (!bound) {
        errors.push({
          code: 'provenance-skill-unbound',
          path: `${assetPath}#provenance`,
          message:
            'A skill-generated asset needs a provenance entry carrying generation.skill_id and generation.skill_version',
        });
      }
      if (registrySkills && !registrySkills.has(generation.skill_id)) {
        errors.push({
          code: 'generation-skill-unknown',
          path: `${assetPath}#generation.skill_id`,
          message: `generation.skill_id "${generation.skill_id}" is not registered in registry/skills.json`,
        });
      }
      if (skillVersions && skillVersions.has(generation.skill_id)) {
        const registered = skillVersions.get(generation.skill_id);
        if (registered !== generation.skill_version && asset.revalidation_required !== true) {
          errors.push({
            code: 'skill-version-drift',
            path: `${assetPath}#revalidation_required`,
            message: `Asset was generated by ${generation.skill_id}@${generation.skill_version} but the registry ships ${registered}; revalidation_required must be true`,
          });
        }
      }
    }

    // Version triplet independence.
    const history = Array.isArray(asset.version_history) ? asset.version_history : [];
    if (history.length !== asset.version) {
      errors.push({
        code: 'version-history-incomplete',
        path: `${assetPath}#version_history`,
        message: `version_history has ${history.length} entr${history.length === 1 ? 'y' : 'ies'} but version is ${asset.version}`,
      });
    }
    history.forEach((item, index) => {
      if (item.version !== index + 1) {
        errors.push({
          code: 'version-history-gap',
          path: `${assetPath}#version_history[${index}]`,
          message: `version_history must be dense from 1; entry ${index} claims version ${item.version}`,
        });
      }
      if (
        allowedSchemaVersions.length > 0 &&
        !allowedSchemaVersions.includes(item.schema_version)
      ) {
        errors.push({
          code: 'version-schema-unknown',
          path: `${assetPath}#version_history[${index}].schema_version`,
          message: `schema_version "${item.schema_version}" is not accepted by the asset envelope contract`,
        });
      }
    });
    const newest = history.at(-1);
    if (newest) {
      if (newest.version !== asset.version) {
        errors.push({
          code: 'version-history-mismatch',
          path: `${assetPath}#version_history`,
          message: `Newest version_history entry is v${newest.version} but the asset is v${asset.version}`,
        });
      }
      if (newest.schema_version !== asset.schema_version) {
        errors.push({
          code: 'version-schema-drift',
          path: `${assetPath}#schema_version`,
          message: `schema_version "${asset.schema_version}" differs from the newest history entry "${newest.schema_version}"`,
        });
      }
      if (newest.skill_version !== generation.skill_version) {
        errors.push({
          code: 'version-skill-drift',
          path: `${assetPath}#generation.skill_version`,
          message: `Newest history entry records skill_version "${newest.skill_version}" but generation records "${generation.skill_version}"`,
        });
      }
    }

    // Relationship integrity.
    for (const relationship of asset.relationships ?? []) {
      if (relationship.from !== asset.asset_id) {
        errors.push({
          code: 'relationship-owner-mismatch',
          path: `${assetPath}#relationships`,
          message: `Relationship "${relationship.relationship_id}" has from="${relationship.from}" but is declared on "${asset.asset_id}"`,
        });
      }
      const target = byId.get(relationship.to);
      if (!target) {
        errors.push({
          code: 'relationship-target-missing',
          path: `${assetPath}#relationships`,
          message: `Relationship "${relationship.relationship_id}" points at unknown asset "${relationship.to}"`,
        });
      } else if (relationship.target_type && relationship.target_type !== target.asset_type) {
        errors.push({
          code: 'relationship-target-type-mismatch',
          path: `${assetPath}#relationships`,
          message: `Relationship "${relationship.relationship_id}" declares target_type "${relationship.target_type}" but "${relationship.to}" is a ${target.asset_type}`,
        });
      }
    }
    for (const ref of asset.relationship_refs ?? []) {
      if (!relationshipIds.has(ref)) {
        errors.push({
          code: 'relationship-ref-missing',
          path: `${assetPath}#relationship_refs`,
          message: `relationship_ref "${ref}" is not declared by any asset`,
        });
      }
    }

    // Type specific traceability policy.
    for (const requirement of TRACEABILITY_POLICY[asset.asset_type] ?? []) {
      const satisfied = (asset.relationships ?? []).some((relationship) => {
        if (relationship.type !== requirement.type) return false;
        const target = byId.get(relationship.to);
        const targetType = target?.asset_type ?? relationship.target_type;
        return requirement.targets.includes(targetType);
      });
      if (!satisfied) {
        errors.push({
          code: 'traceability-relationship-missing',
          path: `${assetPath}#relationships`,
          message: `${asset.asset_type} "${asset.asset_id}" needs a "${requirement.type}" relationship to ${requirement.targets.join(' or ')}`,
        });
      }
    }

    // Lifecycle and evidence rules.
    const lifecycle = evaluateLifecycle(asset, evidenceById);
    for (const record of lifecycle.records) {
      if (record.kind === 'runtime' && !isBound(record.runtime)) {
        errors.push({
          code: 'runtime-record-unbound',
          path: `${assetPath}#validation_records`,
          message: `Runtime record "${record.record_id}" must bind run_id, build_id, commit and target`,
        });
      }
      for (const ref of record.evidence_refs ?? []) {
        const evidence = evidenceById.get(ref);
        if (!evidence) {
          errors.push({
            code: 'validation-evidence-missing',
            path: `${assetPath}#validation_records`,
            message: `Record "${record.record_id}" cites unknown evidence "${ref}"`,
          });
          continue;
        }
        if (record.runtime) {
          const payload = evidence.payload ?? {};
          for (const key of ['run_id', 'build_id', 'commit', 'target']) {
            if (payload[key] !== record.runtime[key]) {
              errors.push({
                code: 'evidence-binding-mismatch',
                path: `${assetPath}#validation_records`,
                message: `Evidence "${ref}" has ${key}="${payload[key]}" but record "${record.record_id}" claims "${record.runtime[key]}"`,
              });
            }
          }
        }
      }
    }
    const level = LIFECYCLE_ORDER.indexOf(asset.lifecycle);
    if (level > 0) {
      for (let index = 1; index <= level; index += 1) {
        const required = LIFECYCLE_ORDER[index];
        if (!lifecycle.supported[required]) {
          errors.push({
            code: 'lifecycle-unsupported',
            path: `${assetPath}#lifecycle`,
            message: `Asset claims lifecycle "${asset.lifecycle}" but the ${required} level is unsupported by its records`,
          });
          break;
        }
      }
    }
    if (asset.revalidation_required === true && ['proven', 'trusted'].includes(asset.lifecycle)) {
      errors.push({
        code: 'revalidation-required-promoted',
        path: `${assetPath}#revalidation_required`,
        message: `revalidation_required is true but the asset claims lifecycle "${asset.lifecycle}"`,
      });
    }
    const newestRecord = latestRecord(lifecycle.records);
    if (newestRecord && newestRecord.result !== 'pass' && level > 0) {
      errors.push({
        code: 'latest-validation-not-pass',
        path: `${assetPath}#validation_records`,
        message: `Newest validation record "${newestRecord.record_id}" reports "${newestRecord.result}", which cannot support lifecycle "${asset.lifecycle}"`,
      });
    }
  }

  const traceability = evaluateTraceability(assets);

  return {
    ok: errors.length === 0,
    exists: corpus.exists,
    dir: corpus.dir ?? null,
    errors,
    warnings,
    assets,
    byId,
    traceability,
    counts: countAssets(assets),
  };
}

function countAssets(assets) {
  const byType = {};
  const byLifecycle = {};
  const byResult = { pass: 0, fail: 0, not_run: 0, blocked: 0, insufficient_evidence: 0 };
  for (const asset of assets) {
    byType[asset.asset_type] = (byType[asset.asset_type] ?? 0) + 1;
    byLifecycle[asset.lifecycle] = (byLifecycle[asset.lifecycle] ?? 0) + 1;
    for (const record of asset.validation_records ?? []) {
      if (record.result in byResult) byResult[record.result] += 1;
    }
  }
  return { total: assets.length, by_type: byType, by_lifecycle: byLifecycle, validation_results: byResult };
}

/* ------------------------------------------------------------------ */
/* Coverage: requirement -> scenario -> test_case                       */
/* ------------------------------------------------------------------ */

export function evaluateTraceability(assets) {
  const byId = new Map(assets.map((asset) => [asset.asset_id, asset]));
  const edges = [];
  for (const asset of assets) {
    for (const relationship of asset.relationships ?? []) {
      edges.push({ ...relationship, owner: asset.asset_id });
    }
    for (const ref of asset.relationship_refs ?? []) {
      const declared = assets
        .flatMap((candidate) => candidate.relationships ?? [])
        .find((relationship) => relationship.relationship_id === ref);
      if (declared) edges.push({ ...declared, owner: asset.asset_id, referenced: true });
    }
  }
  const outbound = (id, type) =>
    edges.filter((edge) => edge.from === id && (!type || edge.type === type)).map((edge) => edge.to);
  const inbound = (id, type) =>
    edges.filter((edge) => edge.to === id && (!type || edge.type === type)).map((edge) => edge.from);

  const requirements = assets
    .filter((asset) => asset.asset_type === 'requirement')
    .map((requirement) => {
      const downstream = inbound(requirement.asset_id, 'derived_from');
      const scenarioIds = new Set(downstream);
      // A scenario can reach the requirement through the business rule that the
      // requirement produced, so walk one more hop from derived rules.
      for (const ruleId of downstream.filter(
        (id) => byId.get(id)?.asset_type === 'business_rule',
      )) {
        for (const scenario of inbound(ruleId, 'derived_from')) scenarioIds.add(scenario);
      }
      const scenarios = [...scenarioIds].filter((id) => byId.get(id)?.asset_type === 'scenario');
      const caseIds = new Set();
      for (const scenarioId of scenarios) {
        for (const caseId of inbound(scenarioId, 'covers')) caseIds.add(caseId);
        for (const caseId of inbound(scenarioId, 'verifies')) caseIds.add(caseId);
      }
      const testCases = [...caseIds].filter((id) => byId.get(id)?.asset_type === 'test_case');
      return {
        requirement_id: requirement.asset_id,
        title: requirement.title,
        lifecycle: requirement.lifecycle,
        scenarios,
        test_cases: testCases,
        covered: testCases.length > 0,
        gap: scenarios.length === 0 ? 'no-scenario' : testCases.length === 0 ? 'no-case' : null,
      };
    });

  const covered = requirements.filter((entry) => entry.covered).length;
  const scenarios = assets.filter((asset) => asset.asset_type === 'scenario');
  const testCases = assets.filter((asset) => asset.asset_type === 'test_case');
  const scripts = assets.filter((asset) => asset.asset_type === 'test_script');
  return {
    requirements,
    totals: {
      requirements: requirements.length,
      covered,
      uncovered: requirements.length - covered,
      scenarios: scenarios.length,
      test_cases: testCases.length,
      test_scripts: scripts.length,
      evidence: assets.filter((asset) => asset.asset_type === 'evidence').length,
      coverage_percent:
        requirements.length === 0
          ? null
          : Math.round((covered / requirements.length) * 1000) / 10,
    },
    orphans: {
      scenarios: scenarios
        .filter((asset) => (asset.relationships ?? []).length === 0 && (asset.relationship_refs ?? []).length === 0)
        .map((asset) => asset.asset_id),
      test_cases: testCases
        .filter((asset) => !(asset.relationships ?? []).some((relationship) => relationship.type === 'covers' || relationship.type === 'verifies'))
        .map((asset) => asset.asset_id),
      test_scripts: scripts
        .filter((asset) => !(asset.relationships ?? []).some((relationship) => relationship.type === 'verifies'))
        .map((asset) => asset.asset_id),
    },
    edges,
  };
}
