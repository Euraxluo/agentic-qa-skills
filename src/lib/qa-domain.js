import path from 'node:path';
import { loadEnvelopeCorpus, validateEnvelopeCorpus } from './asset-contracts.js';
import { ecosystemPaths, loadContracts, resolveEcosystemRoot } from './ecosystem.js';
import { collectFailures, computeLatestResults, computeSummary } from './summary.js';
import { validateStore } from './validate.js';
import { toArray } from './util.js';

/**
 * The QA domain layer.
 *
 * Everything user-facing (CLI, dashboard, JSON API) talks about QA objects:
 * requirements, rules, scenarios, test cases, test sets, plans, runs, failures,
 * defects, evidence, risk and the release gate. The skill ecosystem is an
 * implementation detail and is never required to answer a domain question.
 */

/** Which envelope `asset_type`s belong to which user-facing QA object group. */
const DOMAIN_GROUPS = {
  requirements: ['requirement', 'business_rule'],
  scenarios: ['scenario'],
  cases: ['test_case', 'test_script'],
  defects: ['defect'],
  evidence: ['evidence'],
  data: ['test_data'],
};

function unique(values) {
  return [...new Set(values)];
}

function sortedUniqueStrings(values) {
  return unique(values.filter((value) => typeof value === 'string' && value.length > 0)).sort();
}

/**
 * Load the QA asset corpus (requirements, rules, scenarios, cases, defects,
 * evidence, test data) that lives in `qa-data/envelope/`.
 */
export function loadDomainCorpus(dataDir) {
  const resolved = path.resolve(dataDir);
  const corpus = loadEnvelopeCorpus(path.join(resolved, 'envelope'));
  const assets = corpus.assets.map((entry) => entry.asset);
  const byId = new Map();
  for (const asset of assets) {
    if (typeof asset.asset_id === 'string') byId.set(asset.asset_id, asset);
  }
  return {
    exists: corpus.exists,
    dir: corpus.dir,
    errors: corpus.errors,
    assets,
    byId,
    edges: buildEdgeIndex(assets),
  };
}

/**
 * Directed relationship index over the corpus. Both the edges an asset owns and
 * the edges it only references (`relationship_refs`) resolve to the same index,
 * so traceability never depends on which side declared the link.
 */
function buildEdgeIndex(assets) {
  const declared = new Map();
  for (const asset of assets) {
    for (const relationship of asset.relationships ?? []) {
      if (typeof relationship?.relationship_id === 'string') {
        declared.set(relationship.relationship_id, relationship);
      }
    }
  }
  const edges = [];
  const seen = new Set();
  const add = (edge) => {
    const key = `${edge.from}|${edge.type}|${edge.to}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push(edge);
  };
  for (const asset of assets) {
    for (const relationship of asset.relationships ?? []) {
      add({
        from: relationship.from ?? asset.asset_id,
        to: relationship.to,
        type: relationship.type,
        target_type: relationship.target_type ?? null,
      });
    }
    for (const ref of asset.relationship_refs ?? []) {
      const relationship = declared.get(ref);
      if (!relationship) continue;
      add({
        from: relationship.from,
        to: relationship.to,
        type: relationship.type,
        target_type: relationship.target_type ?? null,
      });
    }
  }
  const typeOf = (id) => assets.find((asset) => asset.asset_id === id)?.asset_type ?? null;
  return {
    count: edges.length,
    edges,
    outbound: (id, types) =>
      sortedUniqueStrings(
        edges
          .filter((edge) => edge.from === id && (!types || types.includes(edge.type)))
          .map((edge) => edge.to),
      ),
    inbound: (id, types) =>
      sortedUniqueStrings(
        edges
          .filter((edge) => edge.to === id && (!types || types.includes(edge.type)))
          .map((edge) => edge.from),
      ),
    inboundOfTypes: (id, types, wantedAssetTypes) =>
      sortedUniqueStrings(
        edges
          .filter((edge) => edge.to === id && (!types || types.includes(edge.type)))
          .map((edge) => edge.from),
      ).filter((from) => wantedAssetTypes.includes(typeOf(from))),
  };
}

function provenanceSources(asset) {
  return sortedUniqueStrings((asset.provenance ?? []).map((entry) => entry?.source));
}

function scopeComponents(asset) {
  const components = asset.scope?.components;
  return Array.isArray(components) ? sortedUniqueStrings(components) : [];
}

/** The common, user-facing projection of one QA asset. */
function projectAsset(asset) {
  return {
    asset_id: asset.asset_id,
    title: asset.title ?? asset.payload?.title ?? asset.asset_id,
    kind: asset.asset_type,
    version: asset.version ?? null,
    schema_version: asset.schema_version ?? null,
    lifecycle: asset.lifecycle ?? null,
    maturity: asset.maturity ?? null,
    tags: Array.isArray(asset.tags) ? asset.tags : [],
    components: scopeComponents(asset),
    sources: provenanceSources(asset),
    revalidation_required: asset.revalidation_required === true,
    produced_by: asset.generation?.skill_id ?? null,
  };
}

function byAssetId(a, b) {
  return String(a.asset_id).localeCompare(String(b.asset_id));
}

/**
 * Shared filter for every domain list. Multiple values are OR-ed, multiple tags
 * must all match (same semantics as `qa assets list`).
 */
function filterDomainItems(items, filters = {}) {
  const kinds = toArray(filters.kind);
  const lifecycles = toArray(filters.lifecycle);
  const tags = toArray(filters.tag ?? filters.tags);
  const components = toArray(filters.component);
  const query = typeof filters.q === 'string' ? filters.q.trim().toLowerCase() : '';
  return items.filter((item) => {
    if (kinds.length && !kinds.includes(item.kind)) return false;
    if (lifecycles.length && !lifecycles.includes(item.lifecycle)) return false;
    if (tags.length && !tags.every((tag) => item.tags.includes(tag))) return false;
    if (components.length && !components.some((c) => item.components.includes(c))) return false;
    if (filters.gap === true && !item.gap) return false;
    if (filters.covered === true && item.covered === false) return false;
    if (filters.covered === false && item.covered === true) return false;
    if (query) {
      const haystack = [item.asset_id, item.title, item.kind, ...(item.tags ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function listResult(items, filters, total) {
  return { count: items.length, total: total ?? items.length, filters: filters ?? {}, items };
}

/** Translate HTTP query parameters into the shared domain filter shape. */
export function domainFiltersFromSearchParams(searchParams) {
  const list = (keys) =>
    keys
      .flatMap((key) => searchParams.getAll(key))
      .flatMap((value) => String(value).split(','))
      .map((value) => value.trim())
      .filter(Boolean);
  const coveredRaw = searchParams.get('covered');
  return {
    kind: list(['kind', 'asset_type', 'type']),
    lifecycle: list(['lifecycle', 'status']),
    tag: list(['tag', 'tags']),
    component: list(['component']),
    q: searchParams.get('q') ?? undefined,
    gap: searchParams.get('gap') === 'true',
    covered: coveredRaw === null ? undefined : coveredRaw !== 'false',
  };
}

/** Requirements and the business rules extracted from them, with coverage. */
export function listDomainRequirements(domain, filters = {}) {
  const all = domain.assets
    .filter((asset) => DOMAIN_GROUPS.requirements.includes(asset.asset_type))
    .map((asset) => {
      const rules = domain.edges.inboundOfTypes(asset.asset_id, ['derived_from'], ['business_rule']);
      const scenarios = unique([
        ...domain.edges.inboundOfTypes(asset.asset_id, ['derived_from'], ['scenario']),
        ...rules.flatMap((rule) =>
          domain.edges.inboundOfTypes(rule, ['derived_from'], ['scenario']),
        ),
      ]).sort();
      const testCases = unique(
        scenarios.flatMap((scenario) =>
          domain.edges.inboundOfTypes(scenario, ['covers', 'verifies'], ['test_case']),
        ),
      ).sort();
      return {
        ...projectAsset(asset),
        statement: asset.payload?.statement ?? asset.payload?.rule_statement ?? null,
        priority: asset.payload?.priority ?? null,
        rules,
        scenarios,
        test_cases: testCases,
        covered: testCases.length > 0,
        gap: scenarios.length === 0 ? 'no-scenario' : testCases.length === 0 ? 'no-case' : null,
      };
    })
    .sort(byAssetId);
  const items = filterDomainItems(all, filters);
  return listResult(items, filters, all.length);
}

/** Scenarios with the upstream requirement/rule and the downstream test cases. */
export function listDomainScenarios(domain, filters = {}) {
  const all = domain.assets
    .filter((asset) => DOMAIN_GROUPS.scenarios.includes(asset.asset_type))
    .map((asset) => {
      const testCases = domain.edges
        .inboundOfTypes(asset.asset_id, ['covers', 'verifies'], ['test_case'])
        .sort();
      return {
        ...projectAsset(asset),
        scenario_type: asset.payload?.type ?? null,
        risk_level: asset.payload?.risk_level ?? null,
        derived_from: domain.edges.outbound(asset.asset_id, ['derived_from']),
        test_cases: testCases,
        covered: testCases.length > 0,
      };
    })
    .sort(byAssetId);
  const items = filterDomainItems(all, filters);
  return listResult(items, filters, all.length);
}

/** Test cases (and the automation scripts that verify them). */
export function listDomainCases(domain, filters = {}) {
  const all = domain.assets
    .filter((asset) => DOMAIN_GROUPS.cases.includes(asset.asset_type))
    .map((asset) => ({
      ...projectAsset(asset),
      layer: asset.payload?.layer ?? asset.payload?.adapter ?? null,
      priority: asset.payload?.priority ?? null,
      automatable: asset.payload?.automatable ?? null,
      covers: domain.edges.outbound(asset.asset_id, ['covers', 'verifies']),
      verified_by: domain.edges.inboundOfTypes(asset.asset_id, ['verifies'], ['test_script']),
    }))
    .sort(byAssetId);
  const items = filterDomainItems(all, filters);
  return listResult(items, filters, all.length);
}

/** Defects found during execution, with the evidence that backs them. */
export function listDomainDefects(domain, filters = {}) {
  const all = domain.assets
    .filter((asset) => DOMAIN_GROUPS.defects.includes(asset.asset_type))
    .map((asset) => ({
      ...projectAsset(asset),
      severity: asset.payload?.severity ?? null,
      component: asset.payload?.component ?? asset.components[0] ?? null,
      environment: asset.payload?.environment ?? null,
      summary: asset.payload?.summary ?? null,
      evidenced_by: unique([
        ...domain.edges.outbound(asset.asset_id, ['evidenced_by']),
        ...(Array.isArray(asset.evidence_refs) ? asset.evidence_refs : []),
      ]).sort(),
      reproduces: domain.edges.inbound(asset.asset_id, ['reproduces']),
    }))
    .sort(byAssetId);
  const items = filterDomainItems(all, filters);
  return listResult(items, filters, all.length);
}

/** Evidence assets from the QA asset corpus (separate from run evidence records). */
export function listDomainEvidenceAssets(domain, filters = {}) {
  const all = domain.assets
    .filter((asset) => DOMAIN_GROUPS.evidence.includes(asset.asset_type))
    .map((asset) => ({
      ...projectAsset(asset),
      evidence_kind: asset.payload?.kind ?? null,
      run_id: asset.payload?.run_id ?? null,
      uri: asset.payload?.uri ?? null,
      summary: asset.payload?.summary ?? null,
      status: asset.payload?.status ?? null,
      derived_from: domain.edges.outbound(asset.asset_id, ['derived_from']),
    }))
    .sort(byAssetId);
  const items = filterDomainItems(all, filters);
  return listResult(items, filters, all.length);
}

/** Counts per QA object group — the numbers the overview and dashboard show. */
export function countDomainObjects(domain) {
  const byType = {};
  const byLifecycle = {};
  for (const asset of domain.assets) {
    byType[asset.asset_type] = (byType[asset.asset_type] ?? 0) + 1;
    byLifecycle[asset.lifecycle ?? 'unknown'] = (byLifecycle[asset.lifecycle ?? 'unknown'] ?? 0) + 1;
  }
  const countOf = (types) =>
    domain.assets.filter((asset) => types.includes(asset.asset_type)).length;
  return {
    total: domain.assets.length,
    by_type: byType,
    by_lifecycle: byLifecycle,
    requirements: countOf(DOMAIN_GROUPS.requirements),
    scenarios: countOf(DOMAIN_GROUPS.scenarios),
    cases: countOf(DOMAIN_GROUPS.cases),
    defects: countOf(DOMAIN_GROUPS.defects),
    evidence_assets: countOf(DOMAIN_GROUPS.evidence),
    test_data: countOf(DOMAIN_GROUPS.data),
  };
}

/**
 * Requirement → scenario → test case coverage, expressed as QA numbers.
 * Returns null when there are no requirement assets to cover.
 */
export function requirementCoverage(domain) {
  const requirements = listDomainRequirements(domain).items;
  if (requirements.length === 0) return null;
  const covered = requirements.filter((item) => item.covered).length;
  return {
    total: requirements.length,
    covered,
    uncovered: requirements.length - covered,
    coverage_percent: Math.round((covered / requirements.length) * 1000) / 10,
    gaps: requirements
      .filter((item) => item.gap)
      .map((item) => ({
        requirement_id: item.asset_id,
        title: item.title,
        gap: item.gap,
        scenarios: item.scenarios.length,
        test_cases: item.test_cases.length,
      })),
  };
}

/** Validate the envelope corpus against the shipped QA asset contracts. */
function validateDomainCorpus(domain, options = {}) {
  if (!domain.exists) {
    return { available: false, ok: true, errors: [], counts: countDomainObjects(domain) };
  }
  const root = resolveEcosystemRoot({ cwd: options.cwd ?? process.cwd(), dataDir: options.dataDir });
  const paths = ecosystemPaths(root, options.dataDir);
  const contracts = loadContracts(paths);
  if ((contracts.errors ?? []).length > 0 && contracts.contractVersion === null) {
    return {
      available: false,
      ok: true,
      errors: [],
      contract_errors: contracts.errors,
      counts: countDomainObjects(domain),
    };
  }
  const corpus = {
    exists: domain.exists,
    dir: domain.dir,
    errors: domain.errors,
    assets: domain.assets.map((asset) => ({
      file: `${asset.asset_id}.json`,
      path: path.posix.join('qa-data', 'envelope', `${asset.asset_id}.json`),
      asset,
    })),
  };
  const report = validateEnvelopeCorpus(contracts, corpus, {});
  return {
    available: true,
    ok: report.ok,
    errors: report.errors,
    warnings: report.warnings,
    counts: report.counts,
    traceability: report.traceability,
  };
}

/**
 * Risk and coverage report: what is high risk, what has no passing latest
 * result, how coverage splits per component and which requirements are untraced.
 */
export function computeRiskReport(store, domain, options = {}) {
  const summary = options.summary ?? computeSummary(store);
  const coverage = requirementCoverage(domain);
  const blockers = [];
  if (summary.risk.high_risk_uncovered > 0) {
    blockers.push(
      `${summary.risk.high_risk_uncovered} critical/high test assets have no passing latest result`,
    );
  }
  if (summary.failures.open > 0) blockers.push(`${summary.failures.open} open failure record(s)`);
  if (coverage && coverage.uncovered > 0) {
    blockers.push(`${coverage.uncovered} requirement(s) have no traced test case`);
  }
  return {
    data_dir: store.dataDir,
    project: store.config?.project ?? null,
    status: blockers.length === 0 ? 'pass' : 'fail',
    blockers,
    risk: summary.risk,
    coverage: summary.coverage,
    failures: { total: summary.failures.total, open: summary.failures.open },
    requirements: coverage ?? {
      total: 0,
      covered: 0,
      uncovered: 0,
      coverage_percent: null,
      gaps: [],
    },
    assets: {
      total: store.assets.length,
      by_type: summary.assets.byType,
      by_lifecycle: summary.assets.byLifecycle,
    },
    corpus: countDomainObjects(domain),
  };
}

function check(id, title, status, detail, extra = {}) {
  return { id, title, status, detail, ...extra };
}

/**
 * Release gate: one verdict over the QA domain only. Internal skill health is
 * deliberately not part of it — a green release gate must mean "the QA assets,
 * runs and evidence support a release", not "the developer tooling lints".
 */
export function computeGateReport(store, domain, options = {}) {
  const summary = options.summary ?? computeSummary(store);
  const validation = options.validation ?? validateStore(store, {});
  const checks = [];

  checks.push(
    check(
      'qa-data-valid',
      'QA data validates',
      validation.errors.length === 0 ? 'pass' : 'fail',
      validation.errors.length === 0
        ? `${validation.checked.assets} assets, ${validation.checked.test_runs} runs, ${validation.checked.evidence} evidence records validated`
        : `${validation.errors.length} validation error(s): ${validation.errors
            .slice(0, 3)
            .map((error) => error.code)
            .join(', ')}`,
      { observed: validation.errors.length, expected: 0 },
    ),
  );

  if (!domain.exists || domain.assets.length === 0) {
    checks.push(
      check(
        'qa-asset-contracts',
        'QA asset contracts hold',
        'skipped',
        'No QA asset corpus in qa-data/envelope yet',
      ),
    );
  } else {
    const corpusReport = validateDomainCorpus(domain, {
      cwd: options.cwd,
      dataDir: store.dataDir,
    });
    if (!corpusReport.available) {
      checks.push(
        check(
          'qa-asset-contracts',
          'QA asset contracts hold',
          'skipped',
          'No QA asset contracts directory available to validate against',
        ),
      );
    } else {
      checks.push(
        check(
          'qa-asset-contracts',
          'QA asset contracts hold',
          corpusReport.ok ? 'pass' : 'fail',
          corpusReport.ok
            ? `${corpusReport.counts.total} QA assets validate against the asset envelope and payload contracts`
            : `${corpusReport.errors.length} contract error(s): ${corpusReport.errors
                .slice(0, 3)
                .map((error) => error.code)
                .join(', ')}`,
          { observed: corpusReport.errors.length, expected: 0 },
        ),
      );
    }
  }

  const latestSnapshot = summary.snapshots.latest;
  if (!latestSnapshot) {
    checks.push(
      check(
        'snapshot-reproducible',
        'Latest snapshot is reproducible',
        'skipped',
        'No snapshot yet — run "qa snapshot create"',
      ),
    );
  } else {
    checks.push(
      check(
        'snapshot-reproducible',
        'Latest snapshot is reproducible',
        latestSnapshot.reproducible ? 'pass' : 'fail',
        latestSnapshot.reproducible
          ? `Latest snapshot ${latestSnapshot.id} matches the current data digest`
          : `Latest snapshot ${latestSnapshot.id} drifted from the current data digest`,
      ),
    );
  }

  checks.push(
    check(
      'no-open-failures',
      'No open failures',
      summary.failures.open === 0 ? 'pass' : 'fail',
      `${summary.failures.open} open of ${summary.failures.total} failure record(s)`,
      { observed: summary.failures.open, expected: 0 },
    ),
  );

  checks.push(
    check(
      'high-risk-covered',
      'Critical/high test assets have a passing latest result',
      summary.risk.high_risk_uncovered === 0 ? 'pass' : 'fail',
      `${summary.risk.high_risk_uncovered} of ${summary.risk.high_risk_total} critical/high assets uncovered`,
      { observed: summary.risk.high_risk_uncovered, expected: 0 },
    ),
  );

  const failingPlans = summary.plans.items.filter((plan) => !plan.ok);
  checks.push(
    check(
      'plan-gates-satisfied',
      'Every test plan resolves and passes its gates',
      failingPlans.length === 0 ? 'pass' : 'fail',
      failingPlans.length === 0
        ? `${summary.plans.total} plan(s) resolved with all gates satisfied`
        : failingPlans.map((plan) => plan.id).join(', '),
      { observed: failingPlans.length, expected: 0 },
    ),
  );

  const coverage = requirementCoverage(domain);
  if (!coverage) {
    checks.push(
      check(
        'requirement-traceability',
        'Every requirement is traced to a test case',
        'skipped',
        'No requirement assets in qa-data/envelope yet',
      ),
    );
  } else {
    checks.push(
      check(
        'requirement-traceability',
        'Every requirement is traced to a test case',
        coverage.uncovered === 0 ? 'pass' : 'fail',
        `${coverage.covered}/${coverage.total} requirement(s) traced (${coverage.coverage_percent}%)`,
        { observed: coverage.covered, expected: coverage.total },
      ),
    );
  }

  const failing = checks.filter((item) => item.status === 'fail');
  const passed = failing.length === 0;
  return {
    data_dir: store.dataDir,
    project: store.config?.project ?? null,
    status: passed ? 'pass' : 'fail',
    passed,
    policy: {
      fail_on: 'any check with status "fail"; "skipped" checks never block a release',
      scope: 'QA assets, runs, evidence, risk and plan gates only — internal skill linting is not part of the release gate',
    },
    summary: {
      total: checks.length,
      pass: checks.filter((item) => item.status === 'pass').length,
      fail: failing.length,
      skipped: checks.filter((item) => item.status === 'skipped').length,
    },
    checks,
    blockers: failing.map((item) => `${item.title}: ${item.detail}`),
  };
}

/** Failures (from runs) plus defects (from the QA asset corpus). */
export function listFailures(store, domain, filters = {}) {
  const latestByAsset = computeLatestResults(store);
  const failures = collectFailures(store, latestByAsset);
  const openOnly = filters.open === true;
  const assetFilter = toArray(filters.asset);
  const componentFilter = toArray(filters.component);
  const filtered = failures.filter((item) => {
    if (openOnly && !item.is_latest) return false;
    if (assetFilter.length && !assetFilter.includes(item.asset_id)) return false;
    if (componentFilter.length && !componentFilter.includes(item.related_component)) return false;
    return true;
  });
  return {
    count: filtered.length,
    total: failures.length,
    open: failures.filter((item) => item.is_latest).length,
    items: filtered,
    defects: listDomainDefects(domain, { component: filters.component, tag: filters.tag }).items,
  };
}
