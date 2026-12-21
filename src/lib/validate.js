import { resolvePlan, resolveTestSet } from './resolve.js';
import {
  ASSET_FIELDS,
  ASSET_LINK_FIELDS,
  ASSET_TYPES,
  CONFIG_FIELDS,
  DASHBOARD_CONFIG_FIELDS,
  DIGEST_PATTERN,
  EVIDENCE_FIELDS,
  EVIDENCE_KINDS,
  GATE_FIELDS,
  GATE_TYPES,
  ID_PATTERN,
  LIFECYCLE_STATUSES,
  MATURITY_LEVELS,
  PROVENANCE_FIELDS,
  PROVENANCE_SOURCES,
  RESULT_FIELDS,
  RESULT_STATUSES,
  RISK_LEVELS,
  RUN_STATUSES,
  SCHEMA_VERSION,
  SNAPSHOT_FIELDS,
  TARGET_FIELDS,
  TEST_PLAN_FIELDS,
  TEST_RUN_FIELDS,
  TEST_SET_FIELDS,
} from './schema.js';
import { collectPlaceholderNames, normalizeSelector } from './selector.js';
import { validateSkillsDirectory } from './skills.js';
import { computeDataDigest, latestSnapshot, verifySnapshot } from './snapshot.js';
import { isIsoDateTime, isPlainObject, duplicates } from './util.js';

function joinPath(base, field) {
  if (!field) return base;
  return base ? `${base}.${field}` : field;
}

function makeReporter(errors, warnings, basePath = '') {
  return {
    basePath,
    error(code, field, message) {
      errors.push({ code, path: joinPath(basePath, field), message });
    },
    warning(code, field, message) {
      warnings.push({ code, path: joinPath(basePath, field), message });
    },
    child(field) {
      return makeReporter(errors, warnings, joinPath(basePath, field));
    },
  };
}

function checkString(rep, record, field, options = {}) {
  const { required = false, enumValues = null, pattern = null } = options;
  const value = record[field];
  if (value === undefined || value === null) {
    if (required) rep.error('schema-required', field, `Missing required field "${field}"`);
    return undefined;
  }
  if (typeof value !== 'string') {
    rep.error('schema-type', field, `Field "${field}" must be a string`);
    return undefined;
  }
  if (value.trim() === '') {
    rep.error('schema-format', field, `Field "${field}" must not be empty`);
    return value;
  }
  if (enumValues && !enumValues.includes(value)) {
    rep.error(
      'schema-enum',
      field,
      `Field "${field}" must be one of: ${enumValues.join(', ')} (got "${value}")`,
    );
  }
  if (pattern && !pattern.test(value)) {
    rep.error('schema-pattern', field, `Field "${field}" must match ${pattern} (got "${value}")`);
  }
  return value;
}

function checkDateTime(rep, record, field, { required = false } = {}) {
  const value = record[field];
  if (value === undefined) {
    if (required) rep.error('schema-required', field, `Missing required field "${field}"`);
    return;
  }
  if (!isIsoDateTime(value)) {
    rep.error(
      'schema-format',
      field,
      `Field "${field}" must be an ISO-8601 date-time with timezone (got ${JSON.stringify(value)})`,
    );
  }
}

function checkStringArray(rep, record, field, options = {}) {
  const { required = false, minItems = 0, unique = true } = options;
  const value = record[field];
  if (value === undefined) {
    if (required) rep.error('schema-required', field, `Missing required field "${field}"`);
    return [];
  }
  if (!Array.isArray(value)) {
    rep.error('schema-type', field, `Field "${field}" must be an array of strings`);
    return [];
  }
  if (value.length < minItems) {
    rep.error('schema-min-items', field, `Field "${field}" must contain at least ${minItems} item(s)`);
  }
  value.forEach((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      rep.error('schema-type', `${field}[${index}]`, `Field "${field}[${index}]" must be a non-empty string`);
    }
  });
  if (unique) {
    const dupes = duplicates(value.filter((item) => typeof item === 'string'));
    if (dupes.length) {
      rep.warning('schema-duplicate', field, `Field "${field}" contains duplicate values: ${dupes.join(', ')}`);
    }
  }
  return value;
}

function checkUnknownFields(rep, record, allowed, entityName) {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      rep.warning('schema-unknown-field', key, `Unknown field "${key}" on ${entityName}`);
    }
  }
}

function checkParams(rep, record, field = 'params') {
  const value = record[field];
  if (value === undefined) return;
  if (!isPlainObject(value)) {
    rep.error('schema-type', field, `Field "${field}" must be an object`);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    const scalar = (candidate) =>
      typeof candidate === 'string' || typeof candidate === 'number' || typeof candidate === 'boolean';
    const ok = scalar(item) || (Array.isArray(item) && item.every(scalar));
    if (!ok) {
      rep.error(
        'schema-type',
        `${field}.${key}`,
        `Parameter "${key}" must be a string, number, boolean, or an array of those`,
      );
    }
  }
}

function checkProvenance(rep, value, { required = false } = {}) {
  if (value === undefined) {
    if (required) rep.error('schema-required', null, 'Missing required field "provenance"');
    return;
  }
  if (!isPlainObject(value)) {
    rep.error('schema-type', null, 'Field "provenance" must be an object');
    return;
  }
  for (const key of Object.keys(value)) {
    if (!PROVENANCE_FIELDS.includes(key)) {
      rep.warning('schema-unknown-field', key, `Unknown provenance field "${key}"`);
    }
  }
  checkString(rep, value, 'source', { required: true, enumValues: PROVENANCE_SOURCES });
  checkString(rep, value, 'reference');
  checkString(rep, value, 'created_by');
  checkDateTime(rep, value, 'created_at');
}

function validateConfig(store, errors, warnings) {
  if (!store.config) {
    if (!store.configError) {
      warnings.push({
        code: 'config-missing',
        path: 'config.json',
        message: 'config.json not found; defaults will be used',
      });
    }
    return;
  }
  const rep = makeReporter(errors, warnings, 'config.json');
  const config = store.config;
  checkUnknownFields(rep, config, CONFIG_FIELDS, 'config');
  if (config.schema_version !== SCHEMA_VERSION) {
    rep.error(
      'schema-version',
      'schema_version',
      `Unsupported schema_version ${JSON.stringify(config.schema_version)}; expected ${SCHEMA_VERSION}`,
    );
  }
  checkString(rep, config, 'project', { required: true });
  checkString(rep, config, 'description');
  if (config.dashboard !== undefined) {
    if (!isPlainObject(config.dashboard)) {
      rep.error('schema-type', 'dashboard', 'Field "dashboard" must be an object');
    } else {
      const drep = rep.child('dashboard');
      checkUnknownFields(drep, config.dashboard, DASHBOARD_CONFIG_FIELDS, 'dashboard config');
      checkString(drep, config.dashboard, 'title');
      checkString(drep, config.dashboard, 'subtitle');
    }
  }
}

function validateAssets(store, errors, warnings) {
  const seen = new Map();
  for (const { file, record } of store.files.assets) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, ASSET_FIELDS, 'asset');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    checkString(rep, record, 'name', { required: true });
    checkString(rep, record, 'description');
    checkString(rep, record, 'asset_type', { required: true, enumValues: ASSET_TYPES });
    checkString(rep, record, 'lifecycle_status', { required: true, enumValues: LIFECYCLE_STATUSES });
    checkString(rep, record, 'maturity_level', { required: true, enumValues: MATURITY_LEVELS });
    checkString(rep, record, 'related_component', { required: true });
    checkString(rep, record, 'risk_level', { required: true, enumValues: RISK_LEVELS });
    checkString(rep, record, 'owner');
    checkString(rep, record, 'notes');
    checkStringArray(rep, record, 'tags', { required: true, minItems: 1 });
    checkStringArray(rep, record, 'requirements');
    checkDateTime(rep, record, 'created_at');
    checkDateTime(rep, record, 'updated_at');
    checkDateTime(rep, record, 'last_reviewed_at');
    checkProvenance(rep.child('provenance'), record.provenance, { required: true });

    if (record.links !== undefined) {
      if (!isPlainObject(record.links)) {
        rep.error('schema-type', 'links', 'Field "links" must be an object');
      } else {
        for (const [key, value] of Object.entries(record.links)) {
          if (!ASSET_LINK_FIELDS.includes(key)) {
            rep.warning(
              'schema-unknown-field',
              `links.${key}`,
              `Unknown asset link field "links.${key}" (allowed: ${ASSET_LINK_FIELDS.join(', ')})`,
            );
          } else if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
            rep.error('schema-type', `links.${key}`, `Field "links.${key}" must be an array of strings`);
          }
        }
      }
    }

    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate asset id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `assets/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Asset id "${id}" does not match file path ${file}`);
      }
    }
  }
}

function collectPlanProvidedParams(store) {
  const map = new Map();
  for (const { record: plan } of store.files.testPlans) {
    if (!isPlainObject(plan)) continue;
    const planParamNames = isPlainObject(plan.params) ? Object.keys(plan.params) : [];
    const targets = Array.isArray(plan.targets) ? plan.targets : [];
    for (const target of targets) {
      let testSetId = null;
      let targetParamNames = [];
      if (typeof target === 'string' && !target.includes('{{')) {
        testSetId = target;
      } else if (isPlainObject(target) && typeof target.test_set === 'string' && !target.test_set.includes('{{')) {
        testSetId = target.test_set;
        targetParamNames = isPlainObject(target.params) ? Object.keys(target.params) : [];
      }
      if (!testSetId) continue;
      if (!map.has(testSetId)) map.set(testSetId, new Set());
      for (const name of [...planParamNames, ...targetParamNames]) map.get(testSetId).add(name);
    }
  }
  return map;
}

function validateTestSets(store, errors, warnings, context) {
  const seen = new Map();
  for (const { file, record } of store.files.testSets) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, TEST_SET_FIELDS, 'test set');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    checkString(rep, record, 'name', { required: true });
    checkString(rep, record, 'description');
    checkString(rep, record, 'owner');
    checkStringArray(rep, record, 'tags');
    checkDateTime(rep, record, 'created_at');
    checkDateTime(rep, record, 'updated_at');
    checkParams(rep, record);

    let selectorValid = false;
    if (record.selector === undefined) {
      rep.error('schema-required', 'selector', 'Missing required field "selector"');
    } else if (!isPlainObject(record.selector) || Object.keys(record.selector).length === 0) {
      rep.error('selector-invalid', 'selector', 'Selector must be a non-empty object');
    } else {
      try {
        normalizeSelector(record.selector);
        selectorValid = true;
      } catch (error) {
        rep.error('selector-invalid', 'selector', error.message);
      }
    }

    const declaredParams = new Set(isPlainObject(record.params) ? Object.keys(record.params) : []);
    const providedByPlans = (typeof id === 'string' && context.planParams.get(id)) || new Set();
    for (const name of collectPlaceholderNames(record.selector)) {
      if (!declaredParams.has(name) && !providedByPlans.has(name)) {
        rep.error(
          'unresolved-param',
          'selector',
          `Selector parameter "{{${name}}}" is not declared in params and no plan supplies it`,
        );
        selectorValid = false;
      }
    }

    if (selectorValid && typeof id === 'string') {
      try {
        resolveTestSet(record, store.assets, {});
      } catch (error) {
        const missingParam = error.details?.param;
        if (missingParam && providedByPlans.has(missingParam)) {
          rep.warning(
            'test-set-deferred-param',
            'selector',
            `Parameter "{{${missingParam}}}" has no default; the test set resolves only when a plan supplies it`,
          );
        } else {
          rep.error('selector-resolve', 'selector', error.message);
        }
      }
    }

    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate test set id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `test-sets/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Test set id "${id}" does not match file path ${file}`);
      }
    }
  }
}

function validateGate(rep, gate, index) {
  const pathLabel = `gates[${index}]`;
  if (!isPlainObject(gate)) {
    rep.error('schema-type', pathLabel, 'Gate must be an object');
    return;
  }
  const grep = rep.child(pathLabel);
  checkUnknownFields(grep, gate, GATE_FIELDS, 'gate');
  const type = checkString(grep, gate, 'type', { required: true, enumValues: GATE_TYPES });
  checkString(grep, gate, 'description');
  if (!type) return;
  if (type === 'min_asset_count' || type === 'max_asset_count') {
    if (typeof gate.value !== 'number' || !Number.isFinite(gate.value) || gate.value < 0) {
      grep.error('schema-type', 'value', `Gate "${type}" needs a non-negative numeric value`);
    }
  } else if (type === 'require_asset') {
    checkString(grep, gate, 'value', { required: true });
  } else if (type === 'require_risk_coverage') {
    if (!Array.isArray(gate.value) || gate.value.length === 0) {
      grep.error('schema-type', 'value', 'Gate "require_risk_coverage" needs a non-empty array of risk levels');
    } else {
      gate.value.forEach((level, levelIndex) => {
        if (!RISK_LEVELS.includes(level)) {
          grep.error('schema-enum', `value[${levelIndex}]`, `Unknown risk level "${level}"`);
        }
      });
    }
  } else if (type === 'require_evidence') {
    if (typeof gate.value !== 'boolean') {
      grep.error('schema-type', 'value', 'Gate "require_evidence" needs a boolean value');
    }
  }
}

function validatePlanTarget(rep, target, index) {
  const pathLabel = `targets[${index}]`;
  if (typeof target === 'string') {
    if (target.trim() === '') rep.error('schema-format', pathLabel, 'Target test set id must not be empty');
    return;
  }
  if (!isPlainObject(target)) {
    rep.error('schema-type', pathLabel, 'Target must be a test set id string or an object');
    return;
  }
  const trep = rep.child(pathLabel);
  checkUnknownFields(trep, target, TARGET_FIELDS, 'plan target');
  const hasTestSet = typeof target.test_set === 'string';
  const hasSelector = isPlainObject(target.selector);
  if (hasTestSet && hasSelector) {
    trep.error('schema-conflict', null, 'Target must use either "test_set" or "selector", not both');
  } else if (!hasTestSet && !hasSelector) {
    trep.error('schema-required', null, 'Target needs "test_set" or "selector"');
  }
  if (target.test_set !== undefined && typeof target.test_set !== 'string') {
    trep.error('schema-type', 'test_set', 'Field "test_set" must be a string');
  }
  if (target.selector !== undefined) {
    if (!isPlainObject(target.selector) || Object.keys(target.selector).length === 0) {
      trep.error('selector-invalid', 'selector', 'Selector must be a non-empty object');
    } else {
      try {
        normalizeSelector(target.selector);
      } catch (error) {
        trep.error('selector-invalid', 'selector', error.message);
      }
    }
  }
  checkParams(trep, target);
}

function validateTestPlans(store, errors, warnings) {
  const seen = new Map();
  for (const { file, record } of store.files.testPlans) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, TEST_PLAN_FIELDS, 'test plan');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    checkString(rep, record, 'name', { required: true });
    checkString(rep, record, 'objective');
    checkString(rep, record, 'owner');
    checkString(rep, record, 'risk_level', { enumValues: RISK_LEVELS });
    checkDateTime(rep, record, 'created_at');
    checkDateTime(rep, record, 'updated_at');
    checkParams(rep, record);

    if (record.gates !== undefined) {
      if (!Array.isArray(record.gates)) {
        rep.error('schema-type', 'gates', 'Field "gates" must be an array');
      } else {
        record.gates.forEach((gate, index) => validateGate(rep, gate, index));
      }
    }

    let targetsValid = false;
    if (record.targets === undefined) {
      rep.error('schema-required', 'targets', 'Missing required field "targets"');
    } else if (!Array.isArray(record.targets) || record.targets.length === 0) {
      rep.error('schema-min-items', 'targets', 'Field "targets" must be a non-empty array');
    } else {
      record.targets.forEach((target, index) => validatePlanTarget(rep, target, index));
      targetsValid = true;
    }

    if (targetsValid && typeof id === 'string') {
      try {
        const resolved = resolvePlan(record, store, {});
        for (const error of resolved.errors) {
          rep.error('plan-target-invalid', `targets[${error.index}]`, error.message);
        }
        resolved.gates.forEach((gate, index) => {
          if (!gate.passed) {
            rep.warning(
              'plan-gate-unsatisfied',
              `gates[${index}]`,
              `Gate "${gate.type}" is not satisfied by the current dataset: ${gate.detail}`,
            );
          }
        });
      } catch (error) {
        rep.error('plan-resolve', null, error.message);
      }
    }

    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate test plan id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `test-plans/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Test plan id "${id}" does not match file path ${file}`);
      }
    }
  }
}

function validateResults(rep, run, record, context) {
  if (record.results === undefined) {
    rep.error('schema-required', 'results', 'Missing required field "results"');
    return [];
  }
  if (!Array.isArray(record.results)) {
    rep.error('schema-type', 'results', 'Field "results" must be an array');
    return [];
  }
  const seenAssets = new Set();
  record.results.forEach((result, index) => {
    const pathLabel = `results[${index}]`;
    if (!isPlainObject(result)) {
      rep.error('schema-type', pathLabel, 'Result must be an object');
      return;
    }
    const rrep = rep.child(pathLabel);
    checkUnknownFields(rrep, result, RESULT_FIELDS, 'result');
    const assetId = checkString(rrep, result, 'asset_id', { required: true });
    if (typeof assetId === 'string' && !context.assetIds.has(assetId)) {
      rrep.error('missing-reference', 'asset_id', `Result references unknown asset "${assetId}"`);
    }
    if (typeof assetId === 'string') {
      if (seenAssets.has(assetId)) {
        rrep.warning('duplicate-result-asset', 'asset_id', `Asset "${assetId}" appears more than once in this run`);
      }
      seenAssets.add(assetId);
    }
    const status = checkString(rrep, result, 'status', { required: true, enumValues: RESULT_STATUSES });
    if (result.duration_ms !== undefined) {
      if (typeof result.duration_ms !== 'number' || !Number.isFinite(result.duration_ms) || result.duration_ms < 0) {
        rrep.error('schema-type', 'duration_ms', 'Field "duration_ms" must be a non-negative number');
      }
    }
    checkString(rrep, result, 'notes');
    checkDateTime(rrep, result, 'started_at');
    checkDateTime(rrep, result, 'finished_at');
    const evidenceIds = checkStringArray(rrep, result, 'evidence');
    for (const [evidenceIndex, evidenceId] of evidenceIds.entries()) {
      if (typeof evidenceId !== 'string') continue;
      const evidence = context.evidenceById.get(evidenceId);
      if (!evidence) {
        rrep.error(
          'missing-reference',
          `evidence[${evidenceIndex}]`,
          `Result references unknown evidence "${evidenceId}"`,
        );
        continue;
      }
      if (evidence.run_id !== record.id || evidence.asset_id !== result.asset_id) {
        rrep.error(
          'evidence-mismatch',
          `evidence[${evidenceIndex}]`,
          `Evidence "${evidenceId}" belongs to run "${evidence.run_id}" / asset "${evidence.asset_id}", not this result`,
        );
      }
    }
    if (
      ['passed', 'failed', 'flaky'].includes(status) &&
      (!Array.isArray(result.evidence) || result.evidence.length === 0)
    ) {
      rrep.warning(
        'result-missing-evidence',
        'evidence',
        'Result has no evidence; add at least one evidence record for traceability',
      );
    }
  });
  return record.results;
}

function validateTestRuns(store, errors, warnings, context) {
  const seen = new Map();
  const planIds = new Set(store.testPlans.map((plan) => plan.id));
  const testSetIds = new Set(store.testSets.map((testSet) => testSet.id));
  for (const { file, record } of store.files.testRuns) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, TEST_RUN_FIELDS, 'test run');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    checkString(rep, record, 'name');
    checkString(rep, record, 'environment');
    checkString(rep, record, 'commit');
    checkString(rep, record, 'triggered_by');
    checkString(rep, record, 'notes');
    const planId = checkString(rep, record, 'plan_id');
    if (typeof planId === 'string' && !planIds.has(planId)) {
      rep.error('missing-reference', 'plan_id', `Run references unknown test plan "${planId}"`);
    }
    const testSetId = checkString(rep, record, 'test_set_id');
    if (typeof testSetId === 'string' && !testSetIds.has(testSetId)) {
      rep.error('missing-reference', 'test_set_id', `Run references unknown test set "${testSetId}"`);
    }
    const status = checkString(rep, record, 'status', { required: true, enumValues: RUN_STATUSES });
    checkDateTime(rep, record, 'started_at', { required: true });
    checkDateTime(rep, record, 'finished_at');
    if (
      typeof record.started_at === 'string' &&
      typeof record.finished_at === 'string' &&
      isIsoDateTime(record.started_at) &&
      isIsoDateTime(record.finished_at) &&
      Date.parse(record.finished_at) < Date.parse(record.started_at)
    ) {
      rep.error('run-time-order', 'finished_at', 'finished_at must not be earlier than started_at');
    }
    if (status === 'running' && record.finished_at !== undefined) {
      rep.warning('run-time-inconsistent', 'finished_at', 'A running run should not have finished_at');
    }
    if (['passed', 'failed', 'blocked', 'cancelled'].includes(status) && record.finished_at === undefined) {
      rep.warning('run-missing-finished-at', 'finished_at', `Run status is "${status}" but finished_at is missing`);
    }

    const results = validateResults(rep, record, record, context);
    const resultList = results.filter(isPlainObject);
    if (status === 'passed') {
      const bad = resultList.filter((result) => ['failed', 'flaky', 'blocked'].includes(result.status));
      if (bad.length) {
        rep.error(
          'run-status-mismatch',
          'status',
          `Run is marked "passed" but has non-passing results for: ${bad.map((result) => result.asset_id).join(', ')}`,
        );
      }
    }
    if (status === 'failed' && resultList.length > 0) {
      const hasFailure = resultList.some((result) => ['failed', 'flaky', 'blocked'].includes(result.status));
      if (!hasFailure) {
        rep.warning(
          'run-status-inconsistent',
          'status',
          'Run is marked "failed" but no result failed/was blocked (infrastructure failure?)',
        );
      }
    }

    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate test run id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `test-runs/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Test run id "${id}" does not match file path ${file}`);
      }
    }
  }
}

function validateEvidence(store, errors, warnings, context) {
  const seen = new Map();
  const runById = new Map(store.testRuns.map((run) => [run.id, run]));
  for (const { file, record } of store.files.evidence) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, EVIDENCE_FIELDS, 'evidence');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    const runId = checkString(rep, record, 'run_id', { required: true });
    const assetId = checkString(rep, record, 'asset_id', { required: true });
    checkString(rep, record, 'kind', { required: true, enumValues: EVIDENCE_KINDS });
    checkString(rep, record, 'uri', { required: true });
    checkString(rep, record, 'summary');
    checkDateTime(rep, record, 'captured_at', { required: true });
    if (record.digest !== undefined) {
      if (typeof record.digest !== 'string' || !DIGEST_PATTERN.test(record.digest)) {
        rep.error('schema-pattern', 'digest', 'Field "digest" must look like sha256:<64 hex chars>');
      }
    }
    if (record.size_bytes !== undefined) {
      if (typeof record.size_bytes !== 'number' || record.size_bytes < 0 || !Number.isFinite(record.size_bytes)) {
        rep.error('schema-type', 'size_bytes', 'Field "size_bytes" must be a non-negative number');
      }
    }
    if (typeof runId === 'string') {
      const run = runById.get(runId);
      if (!run) {
        rep.error('missing-reference', 'run_id', `Evidence references unknown run "${runId}"`);
      }
    }
    if (typeof assetId === 'string' && !context.assetIds.has(assetId)) {
      rep.error('missing-reference', 'asset_id', `Evidence references unknown asset "${assetId}"`);
    }
    if (typeof runId === 'string' && typeof assetId === 'string') {
      const run = runById.get(runId);
      if (run) {
        const results = Array.isArray(run.results) ? run.results : [];
        if (!results.some((result) => isPlainObject(result) && result.asset_id === assetId)) {
          rep.warning(
            'evidence-without-result',
            null,
            `Evidence is attached to asset "${assetId}" which is not part of run "${runId}"`,
          );
        }
      }
    }
    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate evidence id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `evidence/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Evidence id "${id}" does not match file path ${file}`);
      }
    }
  }
}

function validateSnapshots(store, errors, warnings) {
  const files = store.files.snapshots ?? [];
  if (files.length === 0) {
    warnings.push({
      code: 'snapshot-missing',
      path: 'snapshots',
      message: 'No snapshots found; run "qa snapshot create" to enable reproducibility checks',
    });
    return;
  }
  const seen = new Map();
  const latest = latestSnapshot(store.snapshots);
  const latestId = latest?.id ?? null;
  for (const { file, record } of files) {
    const rep = makeReporter(errors, warnings, file);
    checkUnknownFields(rep, record, SNAPSHOT_FIELDS, 'snapshot');
    const id = checkString(rep, record, 'id', { required: true, pattern: ID_PATTERN });
    if (typeof record.schema_version !== 'number') {
      rep.error('schema-type', 'schema_version', 'Field "schema_version" must be a number');
    }
    checkDateTime(rep, record, 'created_at', { required: true });
    if (typeof record.data_digest !== 'string' || !DIGEST_PATTERN.test(record.data_digest)) {
      rep.error('schema-pattern', 'data_digest', 'Field "data_digest" must look like sha256:<64 hex chars>');
    }
    for (const key of ['counts', 'resolved_test_sets', 'resolved_plans']) {
      if (!isPlainObject(record[key])) {
        rep.error('schema-type', key, `Field "${key}" must be an object`);
      }
    }
    if (!Array.isArray(record.assets)) {
      rep.error('schema-type', 'assets', 'Field "assets" must be an array');
    }
    if (typeof record.schema_version === 'number' && record.schema_version !== SCHEMA_VERSION) {
      rep.warning(
        'snapshot-schema-version',
        'schema_version',
        `Snapshot schema_version ${record.schema_version} differs from current ${SCHEMA_VERSION}`,
      );
    }
    if (typeof id === 'string') {
      if (seen.has(id)) {
        rep.error('duplicate-id', 'id', `Duplicate snapshot id "${id}" (also declared in ${seen.get(id)})`);
      } else {
        seen.set(id, file);
      }
      if (file !== `snapshots/${id}.json`) {
        rep.warning('file-name-mismatch', null, `Snapshot id "${id}" does not match file path ${file}`);
      }
    }
    try {
      const verification = verifySnapshot(record, store);
      const isLatest = record.id === latestId;
      for (const issue of verification.issues) {
        if (isLatest) {
          rep.error(issue.code, null, issue.message);
        } else {
          rep.warning(
            'snapshot-historical-drift',
            null,
            `Historical snapshot no longer matches current data (${issue.code}); run "qa snapshot create" to record the current state`,
          );
        }
      }
    } catch (error) {
      rep.error('snapshot-verify-failed', null, error.message);
    }
  }
}

function validateSnapshotSummary(store) {
  const currentDigest = computeDataDigest(store);
  const stale = store.snapshots
    .filter((snapshot) => snapshot.data_digest !== currentDigest)
    .map((snapshot) => snapshot.id)
    .sort();
  return { total: store.snapshots.length, current_digest: currentDigest, stale };
}

/**
 * Validate QA data: schema, relationships, selector resolvability and snapshot
 * reproducibility. Optionally validates the skills directory as well.
 */
export function validateStore(store, options = {}) {
  const errors = [];
  const warnings = [];
  const checked = {
    assets: 0,
    test_sets: 0,
    test_plans: 0,
    test_runs: 0,
    evidence: 0,
    snapshots: 0,
    skills: 0,
  };

  if (!store.exists) {
    errors.push({
      code: 'data-dir-missing',
      path: store.dataDir,
      message: `QA data directory not found: ${store.dataDir}. Run "qa init" or pass --data-dir.`,
    });
    return {
      ok: false,
      errors,
      warnings,
      checked,
      snapshot: { total: 0, current_digest: null, stale: [] },
      skills: null,
    };
  }

  for (const loadError of store.loadErrors) {
    errors.push({ code: loadError.code, path: loadError.path, message: loadError.message });
  }
  validateConfig(store, errors, warnings);
  validateAssets(store, errors, warnings);
  validateTestSets(store, errors, warnings, { planParams: collectPlanProvidedParams(store) });
  validateTestPlans(store, errors, warnings);
  const context = {
    assetIds: new Set(store.assets.map((asset) => asset.id)),
    evidenceById: new Map(store.evidence.map((evidence) => [evidence.id, evidence])),
  };
  validateTestRuns(store, errors, warnings, context);
  validateEvidence(store, errors, warnings, context);
  validateSnapshots(store, errors, warnings);

  checked.assets = store.assets.length;
  checked.test_sets = store.testSets.length;
  checked.test_plans = store.testPlans.length;
  checked.test_runs = store.testRuns.length;
  checked.evidence = store.evidence.length;
  checked.snapshots = store.snapshots.length;

  let skillsReport = null;
  if (options.includeSkills) {
    skillsReport = validateSkillsDirectory(options.skillsDir);
    errors.push(...skillsReport.errors);
    warnings.push(...skillsReport.warnings);
    checked.skills = skillsReport.skills.length;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    checked,
    snapshot: validateSnapshotSummary(store),
    skills: skillsReport,
  };
}
