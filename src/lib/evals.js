import fs from 'node:fs';
import path from 'node:path';
import { readJson, isPlainObject } from './util.js';
import { parseYaml } from './yaml.js';
import { checkSchema, ASSET_ID_PREFIXES } from './ecosystem.js';
import { checkAssetContract } from './ecosystem.js';
import { listEvalCases } from './skill-bundles.js';
import { TRACEABILITY_POLICY } from './asset-contracts.js';
import { CHECK_STATUS, SUPPORTED_CHECKS } from './eval-check-types.js';

/**
 * Static eval runner.
 *
 * Every check in this module is deterministic: it reads files, validates them
 * against JSON Schema and compares fields. No model, no network, no LLM judge.
 * A check that cannot run reports NOT_RUN, and a case only reports PASS when
 * every one of its checks passed — never when a check was skipped, blocked or
 * left without evidence.
 */

export { CHECK_STATUS, SUPPORTED_CHECKS };

const pass = (detail) => ({ status: CHECK_STATUS.PASS, detail: detail ?? 'ok' });
const fail = (detail) => ({ status: CHECK_STATUS.FAIL, detail });
const notRun = (detail) => ({ status: CHECK_STATUS.NOT_RUN, detail });
const blocked = (detail) => ({ status: CHECK_STATUS.BLOCKED, detail });

function readJsonMaybe(filePath) {
  try {
    return { value: readJson(filePath) };
  } catch (error) {
    return { error: error.message };
  }
}

/** Examples hold a skill output envelope; the asset checks look at its first asset. */
function firstAsset(value) {
  if (isPlainObject(value) && Array.isArray(value.assets)) return value.assets[0] ?? {};
  return isPlainObject(value) ? value : {};
}

function checkContract(owner, contracts) {
  if (!owner.contract) return fail('skill.yaml / bundle.yaml is missing or could not be parsed');
  const messages = checkSchema(contracts.schemas.skillContract, owner.contract);
  if (messages.length) return fail(messages.join('; '));
  return pass('contract validates against contracts/skill-contract.schema.json');
}

function checkFrontmatter(owner) {
  if (!owner.frontmatter) return fail('SKILL.md is missing or has invalid frontmatter');
  const missing = ['name', 'version', 'triggers', 'inputs', 'outputs'].filter(
    (field) => !(field in owner.frontmatter),
  );
  if (missing.length) return fail(`frontmatter missing: ${missing.join(', ')}`);
  return pass('frontmatter declares name, version, triggers, inputs and outputs');
}

function checkJsonSchemaDocument(owner, check) {
  const filePath = path.join(owner.dir, check.target);
  if (!fs.existsSync(filePath)) return fail(`${check.target} does not exist`);
  const parsed = readJsonMaybe(filePath);
  if (parsed.error) return fail(`${check.target} is not valid JSON: ${parsed.error}`);
  if (typeof parsed.value.$schema !== 'string' || !parsed.value.type) {
    return fail(`${check.target} must be a JSON Schema document with $schema and type`);
  }
  return pass(`${check.target} is a JSON Schema document`);
}

function checkYamlFieldNonEmpty(owner, check) {
  const filePath = path.join(owner.dir, check.target);
  if (!fs.existsSync(filePath)) return fail(`${check.target} does not exist`);
  let data;
  try {
    data = parseYaml(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    return fail(`${check.target} could not be parsed: ${error.message}`);
  }
  const value = Array.isArray(data?.[check.field]) ? data[check.field] : null;
  if (!value || value.length === 0) {
    return fail(`${check.target}#${check.field} must be a non-empty list`);
  }
  return pass(`${check.target}#${check.field} declares ${value.length} item(s)`);
}

function checkResourceLinks(owner) {
  if (!owner.markdown) return fail('SKILL.md is missing');
  const unlinked = [];
  for (const [dirName, files] of [
    ['references', owner.references ?? []],
    ['examples', owner.examples ?? []],
  ]) {
    for (const fileName of files) {
      if (!owner.markdown.includes(`${dirName}/${fileName}`)) unlinked.push(`${dirName}/${fileName}`);
    }
  }
  if (unlinked.length) return fail(`SKILL.md does not link: ${unlinked.join(', ')}`);
  return pass('every reference and example is linked from SKILL.md');
}

function checkJsonSchemaTarget(owner, check, contracts) {
  const targetPath = path.join(owner.dir, check.target);
  const schemaPath = path.join(owner.dir, check.schema);
  if (!fs.existsSync(targetPath)) return fail(`${check.target} does not exist`);
  if (!fs.existsSync(schemaPath)) return fail(`${check.schema} does not exist`);
  const target = readJsonMaybe(targetPath);
  if (target.error) return fail(`${check.target} is not valid JSON: ${target.error}`);
  const schema = readJsonMaybe(schemaPath);
  if (schema.error) return fail(`${check.schema} is not valid JSON: ${schema.error}`);
  const messages = checkSchema(schema.value, target.value);
  if (messages.length) return fail(messages.join('; '));
  return pass(`${check.target} validates against ${check.schema}`);
}

function checkAssetEnvelopeTarget(owner, check, contracts) {
  const targetPath = path.join(owner.dir, check.target);
  if (!fs.existsSync(targetPath)) return fail(`${check.target} does not exist`);
  const target = readJsonMaybe(targetPath);
  if (target.error) return fail(`${check.target} is not valid JSON: ${target.error}`);
  const problems = checkAssetContract(contracts, firstAsset(target.value));
  if (problems.length) return fail(problems.map((item) => item.message).join('; '));
  return pass('sample asset validates against the envelope and payload contracts');
}

function checkAssetIdPrefix(owner, check) {
  const targetPath = path.join(owner.dir, check.target);
  if (!fs.existsSync(targetPath)) return fail(`${check.target} does not exist`);
  const target = readJsonMaybe(targetPath);
  if (target.error) return fail(`${check.target} is not valid JSON: ${target.error}`);
  const { asset_id: assetId, asset_type: assetType } = firstAsset(target.value);
  const prefix = ASSET_ID_PREFIXES[assetType];
  if (!prefix) return fail(`unknown asset_type "${assetType}"`);
  if (typeof assetId !== 'string' || !assetId.startsWith(`${prefix}-`)) {
    return fail(`asset_id "${assetId}" must start with "${prefix}-"`);
  }
  return pass(`asset_id "${assetId}" uses the "${prefix}-" prefix for ${assetType}`);
}

function checkProvenanceBinding(owner, check) {
  const targetPath = path.join(owner.dir, check.target);
  if (!fs.existsSync(targetPath)) return fail(`${check.target} does not exist`);
  const target = readJsonMaybe(targetPath);
  if (target.error) return fail(`${check.target} is not valid JSON: ${target.error}`);
  const asset = firstAsset(target.value);
  const generation = asset.generation ?? {};
  if (!generation.skill_id || !generation.skill_version) {
    return fail('generation must record skill_id and skill_version');
  }
  const bound = (asset.provenance ?? []).some(
    (item) => item.skill_id === generation.skill_id && item.skill_version === generation.skill_version,
  );
  if (!bound) return fail('provenance must carry the generating skill_id and skill_version');
  const ownerSkillId = owner.contract?.identity?.skill_id;
  if (ownerSkillId && generation.skill_id !== ownerSkillId) {
    return fail(
      `generation.skill_id "${generation.skill_id}" does not match this skill "${ownerSkillId}"`,
    );
  }
  return pass('provenance and generation bind the producing skill and version');
}

function checkVersionIndependence(owner, check) {
  const targetPath = path.join(owner.dir, check.target);
  if (!fs.existsSync(targetPath)) return fail(`${check.target} does not exist`);
  const target = readJsonMaybe(targetPath);
  if (target.error) return fail(`${check.target} is not valid JSON: ${target.error}`);
  const asset = firstAsset(target.value);
  const history = Array.isArray(asset.version_history) ? asset.version_history : [];
  if (history.length === 0) return fail('version_history must not be empty');
  const newest = history.at(-1);
  if (newest.version !== asset.version) {
    return fail(`newest history entry v${newest.version} does not match version ${asset.version}`);
  }
  if (!newest.schema_version || !newest.skill_version) {
    return fail('version_history entries must record schema_version and skill_version separately');
  }
  if (typeof asset.version !== 'number' || typeof asset.schema_version !== 'string') {
    return fail('asset version and schema_version must be distinct typed fields');
  }
  return pass(
    `asset v${asset.version}, schema ${asset.schema_version}, skill ${newest.skill_version} are recorded independently`,
  );
}

function checkForbiddenRegex(owner, check) {
  const filePath = path.join(owner.dir, check.target);
  if (!fs.existsSync(filePath)) return notRun(`${check.target} is not present`);
  const text = fs.readFileSync(filePath, 'utf8');
  let pattern;
  try {
    pattern = new RegExp(check.pattern, check.flags ?? 'u');
  } catch (error) {
    return blocked(`${check.target} check has an invalid pattern: ${error.message}`);
  }
  const match = text.match(pattern);
  if (match) {
    return fail(`${check.target} contains a forbidden claim: "${match[0].slice(0, 120)}"`);
  }
  return pass(`${check.target} makes no unverified live-evaluation claim`);
}

function checkBundleSubskills(owner) {
  const subskills = owner.subskills ?? [];
  if (subskills.length === 0) return fail('bundle has no sub-skills');
  const missing = subskills.filter((sub) => !sub.contract).map((sub) => sub.id);
  if (missing.length) return fail(`sub-skills without a contract: ${missing.join(', ')}`);
  const withEvals = subskills.filter((sub) => (sub.evalCases ?? []).length > 0).length;
  if (withEvals !== subskills.length) {
    return fail(`${subskills.length - withEvals} sub-skill(s) ship no eval case`);
  }
  return pass(`${subskills.length} sub-skills with contracts and eval cases`);
}

function checkDependencies(owner, tree) {
  const known = new Set(tree.skills.map((skill) => skill.skillId));
  const dependencies = owner.contract?.dependencies?.skills ?? [];
  const unresolved = dependencies.filter((id) => !known.has(id));
  if (unresolved.length) return fail(`unresolved dependencies: ${unresolved.join(', ')}`);
  return pass(`${dependencies.length} dependency reference(s) resolve`);
}

function readExampleAssets(owner, check) {
  const targetPath = path.join(owner.dir, check.target);
  if (!fs.existsSync(targetPath)) return { error: `${check.target} does not exist` };
  const target = readJsonMaybe(targetPath);
  if (target.error) return { error: `${check.target} is not valid JSON: ${target.error}` };
  const assets = Array.isArray(target.value?.assets) ? target.value.assets : [];
  if (assets.length === 0) return { error: `${check.target} declares no assets` };
  return { assets, value: target.value };
}

const nonEmptyStrings = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => typeof item === 'string' && item.trim() !== '');

function checkEvalInputSchema(owner, check, caseData) {
  const schemaPath = path.join(owner.dir, check.schema ?? 'input.schema.json');
  if (!fs.existsSync(schemaPath)) return fail(`${check.schema ?? 'input.schema.json'} does not exist`);
  const schema = readJsonMaybe(schemaPath);
  if (schema.error) return fail(`input schema is not valid JSON: ${schema.error}`);
  const sample = caseData?.input?.sample;
  if (sample === undefined) {
    return fail('eval input.sample is missing; validate a real invocation envelope against input.schema.json');
  }
  const messages = checkSchema(schema.value, sample);
  if (messages.length) return fail(messages.join('; '));
  return pass('eval input.sample validates against input.schema.json');
}

function checkAssetTraceability(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const byId = new Map(loaded.assets.map((asset) => [asset.asset_id, asset]));
  const problems = [];
  for (const asset of loaded.assets) {
    for (const relationship of asset.relationships ?? []) {
      if (relationship.from !== asset.asset_id) {
        problems.push(
          `${asset.asset_id}: relationship "${relationship.relationship_id}" has from="${relationship.from}"`,
        );
      }
    }
    for (const requirement of TRACEABILITY_POLICY[asset.asset_type] ?? []) {
      const satisfied = (asset.relationships ?? []).some((relationship) => {
        if (relationship.type !== requirement.type) return false;
        const target = byId.get(relationship.to);
        const targetType = target?.asset_type ?? relationship.target_type;
        return requirement.targets.includes(targetType);
      });
      if (!satisfied) {
        problems.push(
          `${asset.asset_id}: needs a "${requirement.type}" relationship to ${requirement.targets.join(' or ')}`,
        );
      }
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass('example assets satisfy the declared traceability policy');
}

function checkAmbiguityProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const findings = loaded.assets.filter((asset) => asset.asset_type === 'requirement');
  if (findings.length === 0) return fail('expected at least one requirement ambiguity finding');
  const problems = [];
  for (const asset of findings) {
    const payload = asset.payload ?? {};
    if (typeof payload.statement !== 'string' || payload.statement.trim().length < 10) {
      problems.push(`${asset.asset_id}: payload.statement must carry the quoted source text`);
    }
    if (typeof payload.source_statement !== 'string' || payload.source_statement.trim() === '') {
      problems.push(`${asset.asset_id}: payload.source_statement quote is missing`);
    }
    if (!['low', 'medium', 'high'].includes(payload.priority)) {
      problems.push(
        `${asset.asset_id}: severity "${payload.priority}" must be one of low, medium, high`,
      );
    }
    const criteria = Array.isArray(payload.acceptance_criteria) ? payload.acceptance_criteria : [];
    if (criteria.length === 0) {
      problems.push(`${asset.asset_id}: needs a decision question in acceptance_criteria`);
    }
    for (const criterion of criteria) {
      if (typeof criterion?.text !== 'string' || !/[.?]$/.test(criterion.text.trim())) {
        problems.push(`${asset.asset_id}: decision text must be a single question or sentence`);
      }
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass(
    `${findings.length} ambiguity finding(s) quote the source, rank severity low/medium/high and ask one decision question`,
  );
}

function checkEdgeCaseProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const scenarios = loaded.assets.filter((asset) => asset.asset_type === 'scenario');
  if (scenarios.length === 0) return fail('expected at least one edge-case scenario');
  const problems = [];
  for (const asset of scenarios) {
    const payload = asset.payload ?? {};
    if (payload.type !== 'edge_case') {
      problems.push(`${asset.asset_id}: edge-case-discovery emits scenario type edge_case (got "${payload.type}")`);
    }
    for (const field of ['given', 'when', 'then']) {
      if (!nonEmptyStrings(payload[field])) {
        problems.push(`${asset.asset_id}: payload.${field} must be a non-empty string list`);
      }
    }
    const boundaryText = [...(payload.given ?? []), ...(payload.data_needs ?? [])].join(' ');
    if (!/\d+/.test(boundaryText)) {
      problems.push(`${asset.asset_id}: boundary scenario must name a concrete numeric value`);
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass(`${scenarios.length} edge-case scenario(s) name a derivation type and a concrete boundary`);
}

function checkStateTransitionProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const scenarios = loaded.assets.filter((asset) => asset.asset_type === 'scenario');
  if (scenarios.length === 0) return fail('expected at least one state transition scenario');
  const problems = [];
  for (const asset of scenarios) {
    const payload = asset.payload ?? {};
    if (payload.type !== 'state_transition') {
      problems.push(
        `${asset.asset_id}: state-transition-analysis emits scenario type state_transition (got "${payload.type}")`,
      );
    }
    for (const field of ['given', 'when', 'then']) {
      if (!nonEmptyStrings(payload[field])) {
        problems.push(`${asset.asset_id}: payload.${field} must be a non-empty string list`);
      }
    }
    const stateText = [
      ...(payload.given ?? []),
      ...(payload.when ?? []),
      ...(payload.then ?? []),
      ...(payload.data_needs ?? []),
    ].join(' ');
    if (!/\bstate\b/i.test(stateText)) {
      problems.push(`${asset.asset_id}: transition scenario must name the state it moves from or to`);
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass(`${scenarios.length} state-transition scenario(s) declare the transition and state`);
}

function checkDuplicateResolutionProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const problems = [];
  const merges = [];
  for (const asset of loaded.assets) {
    for (const relationship of asset.relationships ?? []) {
      if (relationship.type !== 'supersedes') continue;
      merges.push(relationship);
      if (relationship.from !== asset.asset_id) {
        problems.push(`${asset.asset_id}: supersedes edge must be declared by the surviving asset`);
      }
      if (!relationship.to || relationship.to === asset.asset_id) {
        problems.push(`${asset.asset_id}: supersedes edge must name the superseded asset id`);
      }
      if (relationship.target_type && relationship.target_type !== asset.asset_type) {
        problems.push(`${asset.asset_id}: supersedes target_type must match the asset type`);
      }
    }
    if ((asset.provenance ?? []).length < 2) {
      problems.push(`${asset.asset_id}: merged asset must keep both provenance entries`);
    }
  }
  if (merges.length === 0) problems.push('no supersedes relationship records the merge');
  if (problems.length) return fail(problems.join('; '));
  return pass(`${merges.length} merge(s) name surviving and superseded ids and keep both provenance entries`);
}

function checkHistoricalDefectProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const cases = loaded.assets.filter((asset) => asset.asset_type === 'test_case');
  if (cases.length === 0) return fail('expected at least one regression test case');
  const problems = [];
  for (const asset of cases) {
    const relationships = asset.relationships ?? [];
    const reproduces = relationships.some(
      (relationship) =>
        relationship.type === 'reproduces' &&
        (relationship.target_type === 'defect' || /^def-/.test(String(relationship.to))),
    );
    if (!reproduces) {
      problems.push(`${asset.asset_id}: regression case must link to the defect with reproduces`);
    }
    const covers = relationships.some(
      (relationship) =>
        ['covers', 'verifies'].includes(relationship.type) &&
        (relationship.target_type === 'scenario' || /^scn-/.test(String(relationship.to))),
    );
    if (!covers) {
      problems.push(`${asset.asset_id}: regression case must cover or verify a scenario`);
    }
    if (!nonEmptyStrings(asset.payload?.scenario_ids)) {
      problems.push(`${asset.asset_id}: payload.scenario_ids must name the scenario it covers`);
    }
    if (!nonEmptyStrings(asset.payload?.test_data_refs)) {
      problems.push(`${asset.asset_id}: payload.test_data_refs must name the data dependency`);
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass(`${cases.length} regression case(s) reproduce a defect and cover a scenario`);
}

function checkCoverageProfile(owner, check) {
  const loaded = readExampleAssets(owner, check);
  if (loaded.error) return fail(loaded.error);
  const reports = loaded.assets.filter((asset) => asset.asset_type === 'evidence');
  if (reports.length === 0) return fail('expected at least one coverage evidence report');
  const problems = [];
  for (const asset of reports) {
    const payload = asset.payload ?? {};
    if (payload.kind !== 'report') {
      problems.push(`${asset.asset_id}: coverage evidence kind must be report`);
    }
    const match = String(payload.summary ?? '').match(/(\d+)\s+of\s+(\d+)[^;]*covered/i);
    if (!match) {
      problems.push(`${asset.asset_id}: summary must state "<covered> of <in-scope> covered"`);
      continue;
    }
    const covered = Number(match[1]);
    const total = Number(match[2]);
    if (total <= 0 || covered > total) {
      problems.push(`${asset.asset_id}: coverage ratio ${covered}/${total} is impossible`);
    }
    if (payload.status === 'pass' && covered !== total) {
      problems.push(`${asset.asset_id}: status=pass while only ${covered} of ${total} requirements are covered`);
    }
  }
  if (problems.length) return fail(problems.join('; '));
  return pass(`${reports.length} coverage report(s) state a consistent covered/in-scope ratio`);
}

const CHECK_HANDLERS = {
  contract: ({ owner, contracts }) => checkContract(owner, contracts),
  bundle_contract: ({ owner, contracts }) => checkContract(owner, contracts),
  frontmatter: ({ owner }) => checkFrontmatter(owner),
  json_schema_document: ({ owner, check }) => checkJsonSchemaDocument(owner, check),
  yaml_field_non_empty: ({ owner, check }) => checkYamlFieldNonEmpty(owner, check),
  resource_links: ({ owner }) => checkResourceLinks(owner),
  json_schema: ({ owner, check, contracts }) => checkJsonSchemaTarget(owner, check, contracts),
  asset_envelope: ({ owner, check, contracts }) => checkAssetEnvelopeTarget(owner, check, contracts),
  asset_id_prefix: ({ owner, check }) => checkAssetIdPrefix(owner, check),
  provenance_binding: ({ owner, check }) => checkProvenanceBinding(owner, check),
  version_independence: ({ owner, check }) => checkVersionIndependence(owner, check),
  forbidden_regex: ({ owner, check }) => checkForbiddenRegex(owner, check),
  bundle_subskills: ({ owner }) => checkBundleSubskills(owner),
  dependencies: ({ owner, tree }) => checkDependencies(owner, tree),
  eval_input_schema: ({ owner, check, caseData }) => checkEvalInputSchema(owner, check, caseData),
  asset_traceability: ({ owner, check }) => checkAssetTraceability(owner, check),
  ambiguity_profile: ({ owner, check }) => checkAmbiguityProfile(owner, check),
  edge_case_profile: ({ owner, check }) => checkEdgeCaseProfile(owner, check),
  state_transition_profile: ({ owner, check }) => checkStateTransitionProfile(owner, check),
  duplicate_resolution_profile: ({ owner, check }) =>
    checkDuplicateResolutionProfile(owner, check),
  historical_defect_profile: ({ owner, check }) => checkHistoricalDefectProfile(owner, check),
  coverage_profile: ({ owner, check }) => checkCoverageProfile(owner, check),
};

/** Run one declared check. Unknown check types are BLOCKED, never PASS. */
export function runCheck(check, context) {
  const handler = CHECK_HANDLERS[check.type];
  if (!handler) {
    return {
      id: check.id,
      type: check.type,
      ...blocked(`check type "${check.type}" is not implemented by the static harness`),
    };
  }
  const outcome = handler({ ...context, check });
  return { id: check.id, type: check.type, ...outcome };
}

/** Aggregate check outcomes into a case verdict without ever rounding up. */
export function summariseCase(checks) {
  if (checks.length === 0) return CHECK_STATUS.BLOCKED;
  if (checks.some((item) => item.status === CHECK_STATUS.FAIL)) return CHECK_STATUS.FAIL;
  if (checks.some((item) => item.status === CHECK_STATUS.BLOCKED)) return CHECK_STATUS.BLOCKED;
  if (checks.some((item) => item.status === CHECK_STATUS.INSUFFICIENT_EVIDENCE)) {
    return CHECK_STATUS.INSUFFICIENT_EVIDENCE;
  }
  if (checks.some((item) => item.status === CHECK_STATUS.NOT_RUN)) return CHECK_STATUS.NOT_RUN;
  return CHECK_STATUS.PASS;
}

export function runEvalCase(entry, { tree, contracts }) {
  const data = entry.data ?? {};
  const checks = (Array.isArray(data.checks) ? data.checks : []).map((check) =>
    runCheck(check, { owner: entry.owner, tree, contracts, caseData: data, casePath: entry.path }),
  );
  return {
    id: data.id ?? `${entry.ownerId}:unnamed`,
    skill_id: data.skill_id ?? entry.ownerId,
    owner_kind: entry.ownerKind,
    title: data.title ?? '',
    oracle: data.oracle ?? 'unspecified',
    status: data.status ?? 'static',
    file: entry.path,
    verdict: summariseCase(checks),
    checks,
  };
}

/**
 * Run every eval case in the tree (or the ones matching `skillId`).
 * `blocked` and `not_run` are reported separately from `pass` and `fail`.
 */
export function runEvals(tree, contracts, { skillId } = {}) {
  const entries = listEvalCases(tree).filter((entry) => !skillId || entry.ownerId === skillId || entry.ownerId.startsWith(`${skillId}/`));
  const cases = entries.map((entry) => runEvalCase(entry, { tree, contracts }));
  const insufficientEvidence = cases.filter(
    (item) => item.verdict === CHECK_STATUS.INSUFFICIENT_EVIDENCE,
  ).length;
  const summary = {
    total: cases.length,
    pass: cases.filter((item) => item.verdict === CHECK_STATUS.PASS).length,
    fail: cases.filter((item) => item.verdict === CHECK_STATUS.FAIL).length,
    not_run: cases.filter((item) => item.verdict === CHECK_STATUS.NOT_RUN).length,
    blocked: cases.filter((item) => item.verdict === CHECK_STATUS.BLOCKED).length,
    insufficient_evidence: insufficientEvidence,
  };
  summary.status =
    summary.fail > 0
      ? 'fail'
      : summary.blocked > 0
        ? 'blocked'
        : summary.not_run > 0
          ? 'not_run'
          : summary.insufficient_evidence > 0
            ? 'insufficient_evidence'
            : 'pass';
  const checkCounts = { total: 0, pass: 0, fail: 0, not_run: 0, blocked: 0, insufficient_evidence: 0 };
  for (const item of cases) {
    for (const check of item.checks) {
      checkCounts.total += 1;
      const key = check.status.toLowerCase();
      checkCounts[key] = (checkCounts[key] ?? 0) + 1;
    }
  }
  return {
    // A NOT_RUN, BLOCKED or INSUFFICIENT_EVIDENCE case never counts as a pass.
    ok:
      summary.fail === 0 &&
      summary.not_run === 0 &&
      summary.blocked === 0 &&
      summary.insufficient_evidence === 0,
    summary,
    checks: checkCounts,
    cases,
    unsupported_check_types: [...new Set(cases.flatMap((item) => item.checks.filter((check) => check.status === CHECK_STATUS.BLOCKED).map((check) => check.type)))],
  };
}

