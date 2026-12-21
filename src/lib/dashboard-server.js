import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criteriaFromSearchParams, filterAssets } from './assets-query.js';
import { QaError } from './errors.js';
import { parseQueryParams } from './params.js';
import {
  computeGateReport,
  computeRiskReport,
  countDomainObjects,
  domainFiltersFromSearchParams,
  listDomainCases,
  listDomainDefects,
  listDomainEvidenceAssets,
  listDomainRequirements,
  listDomainScenarios,
  listFailures,
  loadDomainCorpus,
  requirementCoverage,
} from './qa-domain.js';
import { resolvePlan, resolveTestSet } from './resolve.js';
import { findById, loadStore } from './store.js';
import { computeLatestResults, computeSummary } from './summary.js';
import { verifySnapshot } from './snapshot.js';
import { describeSelector } from './selector.js';
import { validateStore } from './validate.js';
import { buildEcosystemReport } from './ecosystem-report.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function sendBody(res, status, body, headers, isHead) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers, 'Content-Length': payload.length });
  if (isHead) res.end();
  else res.end(payload);
}

function sendJson(res, status, data, isHead = false) {
  sendBody(
    res,
    status,
    JSON.stringify(data, null, 2),
    {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    isHead,
  );
}

function sendText(res, status, text, isHead = false) {
  sendBody(
    res,
    status,
    text,
    { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    isHead,
  );
}

function compactAsset(asset) {
  return {
    id: asset.id,
    name: asset.name,
    asset_type: asset.asset_type,
    lifecycle_status: asset.lifecycle_status,
    maturity_level: asset.maturity_level,
    risk_level: asset.risk_level,
    related_component: asset.related_component,
    tags: Array.isArray(asset.tags) ? asset.tags : [],
  };
}

function resolveTestSetPayload(testSet, assets, params) {
  try {
    const resolved = resolveTestSet(testSet, assets, params);
    return {
      ok: true,
      test_set_id: resolved.testSetId,
      params: resolved.params,
      selector_description: resolved.description,
      selector_digest: resolved.selectorDigest,
      count: resolved.count,
      ids: resolved.ids,
      assets: resolved.assets.map(compactAsset),
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      test_set_id: testSet.id,
      params: params ?? {},
      selector_description: null,
      selector_digest: null,
      count: 0,
      ids: [],
      assets: [],
      error: error.message,
    };
  }
}

function resolvePlanPayload(plan, store, params) {
  try {
    const resolved = resolvePlan(plan, store, { params });
    return {
      ok: resolved.ok,
      plan_id: resolved.planId,
      name: resolved.name,
      params: resolved.params,
      count: resolved.count,
      ids: resolved.ids,
      gates: resolved.gates,
      errors: resolved.errors,
      targets: resolved.targets.map((target) => ({
        index: target.index,
        kind: target.kind,
        ref: target.ref,
        count: target.count,
        ids: target.ids,
        description: target.description ?? null,
        error: target.error ?? null,
      })),
      assets: resolved.assets.map(compactAsset),
    };
  } catch (error) {
    return {
      ok: false,
      plan_id: plan.id,
      name: plan.name,
      params: params ?? {},
      count: 0,
      ids: [],
      gates: [],
      errors: [{ message: error.message, code: error.code ?? 'plan-error' }],
      targets: [],
      assets: [],
    };
  }
}

function payloadAsset(asset, latestMap) {
  const latest = latestMap.get(asset.id) ?? null;
  return {
    ...asset,
    latest_result: latest
      ? {
          status: latest.status,
          run_id: latest.run_id,
          run_status: latest.run_status,
          run_started_at: latest.run_started_at,
        }
      : null,
  };
}

/**
 * Projection of the skill ecosystem for the dashboard: registry, contract
 * health, eval distribution, workflow gates, traceability and the license
 * boundary. Static results and missing runtime evidence stay separate fields so
 * the UI can never paint a NOT_RUN state green.
 */
function ecosystemProjection(options) {
  const report = buildEcosystemReport({ cwd: options.projectRoot, dataDir: options.dataDir });
  return {
    root: report.root,
    ok: report.ok,
    status: report.status,
    errors: report.errors,
    warnings: report.warnings,
    generated_at: new Date().toISOString(),
    counts: {
      ...report.skills.counts,
      asset_envelopes: report.envelopes.counts.total,
      workflows: report.workflows.items.length,
    },
    skills: {
      counts: report.skills.counts,
      bundles: report.skills.summary.bundles,
    },
    registry: report.registry.data
      ? {
          registry_version: report.registry.data.registry_version,
          counts: report.registry.data.counts,
          license_boundary: report.registry.data.license_boundary,
          in_sync: report.registry.ok,
        }
      : { in_sync: false, license_boundary: null, counts: null, errors: report.registry.errors },
    contracts: {
      ok: report.contracts.ok,
      contract_version: report.contracts.contract_version,
      envelope_schema_versions: report.contracts.envelope_schema_versions,
      payload_schemas: report.contracts.payload_schemas,
      payload_versions: report.contracts.payload_versions,
      errors: [...report.contracts.errors, ...report.envelopes.errors],
      asset_counts: report.envelopes.counts,
      assets: report.envelopes.assets,
    },
    evals: {
      ok: report.evals.ok,
      summary: report.evals.summary,
      checks: report.evals.checks,
      unsupported_check_types: report.evals.unsupported_check_types,
      cases: report.evals.cases.map((item) => ({
        id: item.id,
        skill_id: item.skill_id,
        title: item.title,
        verdict: item.verdict,
        oracle: item.oracle,
        status: item.status,
        checks: item.checks,
      })),
    },
    workflows: {
      ok: report.workflows.ok,
      errors: report.workflows.errors,
      items: report.workflows.items,
    },
    traceability: {
      requirements: report.envelopes.traceability.requirements,
      totals: report.envelopes.traceability.totals,
      orphans: report.envelopes.traceability.orphans,
    },
    health: {
      static_validation: report.sections.static_validation,
      eval_static_checks: report.sections.eval_static_checks,
      runtime_evidence: report.sections.runtime_evidence,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Internal (developer) projections: skills, contracts, evals …        */
/* ------------------------------------------------------------------ */

function skillsPayload(projection) {
  return {
    root: projection.root,
    counts: projection.skills.counts,
    license_boundary: projection.registry.license_boundary,
    registry: projection.registry,
    bundles: projection.skills.bundles,
  };
}

function contractsPayload(projection) {
  return {
    root: projection.root,
    ...projection.contracts,
    traceability: projection.traceability,
  };
}

function evalsPayload(projection) {
  return {
    root: projection.root,
    ok: projection.evals.ok,
    summary: projection.evals.summary,
    checks: projection.evals.checks,
    unsupported_check_types: projection.evals.unsupported_check_types,
    runtime_evidence: projection.health.runtime_evidence,
    cases: projection.evals.cases,
  };
}

function workflowsPayload(projection) {
  return {
    root: projection.root,
    ok: projection.workflows.ok,
    errors: projection.workflows.errors,
    items: projection.workflows.items,
  };
}

function traceabilityPayload(projection) {
  return { root: projection.root, ...projection.traceability };
}

/**
 * `/api/internal/*` — the developer namespace. Same payloads as the top-level
 * internal endpoints, kept for the dashboard's collapsed "system" area. Nothing
 * here is needed to answer a QA question.
 */
function handleInternalApi(res, target, options, dataDir, isHead) {
  const projection = ecosystemProjection({ ...options, dataDir });
  switch (target) {
    case 'skills':
      return sendJson(res, 200, skillsPayload(projection), isHead);
    case 'ecosystem':
      return sendJson(res, 200, projection, isHead);
    case 'contracts':
      return sendJson(res, 200, contractsPayload(projection), isHead);
    case 'evals':
      return sendJson(res, 200, evalsPayload(projection), isHead);
    case 'workflows':
      return sendJson(res, 200, workflowsPayload(projection), isHead);
    case 'traceability':
      return sendJson(res, 200, traceabilityPayload(projection), isHead);
    default:
      return sendJson(
        res,
        404,
        {
          error: 'not_found',
          message: `No internal API route for "${target ?? ''}". Available: skills, ecosystem, contracts, evals, workflows, traceability`,
        },
        isHead,
      );
  }
}

function handleApi(res, url, options, isHead) {
  const { dataDir, projectRoot, version } = options;
  const segments = url.pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
  const resource = segments[1] ?? '';
  const id = segments[2] ?? null;
  const action = segments[3] ?? null;

  if (segments.length > 4) {
    return sendJson(
      res,
      404,
      { error: 'not_found', message: `No API route for ${url.pathname}` },
      isHead,
    );
  }

  const store = loadStore(dataDir);

  // The QA asset corpus is loaded at most once per request, and only by the
  // routes that need it.
  let domainCache = null;
  const domain = () => {
    if (!domainCache) domainCache = loadDomainCorpus(dataDir);
    return domainCache;
  };
  const sendDomainList = (listFn, label) => {
    const filters = domainFiltersFromSearchParams(url.searchParams);
    if (id) {
      const item = listFn(domain(), {}).items.find((entry) => entry.asset_id === id);
      if (!item) {
        return sendJson(
          res,
          404,
          { error: 'asset_not_found', message: `Unknown ${label} "${id}"` },
          isHead,
        );
      }
      return sendJson(res, 200, item, isHead);
    }
    const result = listFn(domain(), filters);
    return sendJson(
      res,
      200,
      {
        kind: label,
        corpus_exists: domain().exists,
        count: result.count,
        total: result.total,
        filters: result.filters,
        items: result.items,
      },
      isHead,
    );
  };
  const validationReport = () => {
    const skillsDir = path.join(projectRoot, 'skills');
    return validateStore(store, { includeSkills: fs.existsSync(skillsDir), skillsDir });
  };

  if (resource === 'health') {
    return sendJson(
      res,
      200,
      {
        ok: true,
        service: 'agentic-qa-skills',
        version,
        data_dir: store.dataDir,
        data_dir_exists: store.exists,
        now: new Date().toISOString(),
      },
      isHead,
    );
  }

  if (!store.exists) {
    return sendJson(
      res,
      503,
      {
        error: 'data_dir_missing',
        message: `QA data directory not found: ${store.dataDir}. Run "qa init" first.`,
      },
      isHead,
    );
  }

  if (resource === 'internal') {
    return handleInternalApi(res, id, options, dataDir, isHead);
  }

  switch (resource) {
    case 'summary': {
      return sendJson(
        res,
        200,
        { ...computeSummary(store), generated_at: new Date().toISOString() },
        isHead,
      );
    }

    case 'overview': {
      const summary = computeSummary(store);
      const corpus = domain();
      const gate = computeGateReport(store, corpus, {
        summary,
        validation: validationReport(),
        cwd: projectRoot,
      });
      return sendJson(
        res,
        200,
        {
          ...summary,
          generated_at: new Date().toISOString(),
          objects: countDomainObjects(corpus),
          requirement_coverage: requirementCoverage(corpus),
          gate: {
            status: gate.status,
            passed: gate.passed,
            blockers: gate.blockers,
            summary: gate.summary,
          },
        },
        isHead,
      );
    }

    case 'risk': {
      return sendJson(res, 200, computeRiskReport(store, domain()), isHead);
    }

    case 'gate': {
      return sendJson(
        res,
        200,
        computeGateReport(store, domain(), { validation: validationReport(), cwd: projectRoot }),
        isHead,
      );
    }

    case 'requirements':
      return sendDomainList(listDomainRequirements, 'requirements');

    case 'scenarios':
      return sendDomainList(listDomainScenarios, 'scenarios');

    case 'cases':
      return sendDomainList(listDomainCases, 'cases');

    case 'defects':
      return sendDomainList(listDomainDefects, 'defects');

    case 'evidence-assets':
      return sendDomainList(listDomainEvidenceAssets, 'evidence-assets');

    case 'failures': {
      const filters = domainFiltersFromSearchParams(url.searchParams);
      return sendJson(
        res,
        200,
        listFailures(store, domain(), {
          open: filters.open === true || url.searchParams.get('open') === 'true',
          asset: url.searchParams.getAll('asset'),
          component: filters.component,
          tag: filters.tag,
        }),
        isHead,
      );
    }


    case 'assets': {
      const latestMap = computeLatestResults(store);
      if (id) {
        const asset = findById(store.assets, id);
        if (!asset) {
          return sendJson(res, 404, { error: 'asset_not_found', message: `Unknown asset "${id}"` }, isHead);
        }
        return sendJson(res, 200, payloadAsset(asset, latestMap), isHead);
      }
      const criteria = criteriaFromSearchParams(url.searchParams);
      const filtered = filterAssets(store, criteria);
      const items = filtered.map((asset) => payloadAsset(asset, latestMap));
      return sendJson(
        res,
        200,
        {
          count: items.length,
          total: store.assets.length,
          filters: criteria,
          items,
        },
        isHead,
      );
    }

    case 'test-sets':
    case 'sets': {
      if (!id) {
        const items = [...store.testSets]
          .sort((a, b) => String(a.id).localeCompare(String(b.id)))
          .map((testSet) => {
            const resolution = resolveTestSetPayload(testSet, store.assets, {});
            return {
              ...testSet,
              selector_description:
                resolution.selector_description ?? describeSelector(testSet.selector),
              resolution,
            };
          });
        return sendJson(res, 200, { count: items.length, items }, isHead);
      }
      const testSet = findById(store.testSets, id);
      if (!testSet) {
        return sendJson(
          res,
          404,
          { error: 'test_set_not_found', message: `Unknown test set "${id}"` },
          isHead,
        );
      }
      if (action === 'resolve') {
        const params = parseQueryParams(url.searchParams);
        const payload = resolveTestSetPayload(testSet, store.assets, params);
        return sendJson(res, 200, { ...payload, test_set: testSet }, isHead);
      }
      if (action) {
        return sendJson(
          res,
          404,
          { error: 'not_found', message: `Unknown action "${action}" on test set` },
          isHead,
        );
      }
      const resolution = resolveTestSetPayload(testSet, store.assets, {});
      return sendJson(
        res,
        200,
        {
          ...testSet,
          selector_description:
            resolution.selector_description ?? describeSelector(testSet.selector),
          resolution,
        },
        isHead,
      );
    }

    case 'plans': {
      if (!id) {
        const items = [...store.testPlans]
          .sort((a, b) => String(a.id).localeCompare(String(b.id)))
          .map((plan) => ({
            ...plan,
            resolution: resolvePlanPayload(plan, store, {}),
          }));
        return sendJson(res, 200, { count: items.length, items }, isHead);
      }
      const plan = findById(store.testPlans, id);
      if (!plan) {
        return sendJson(res, 404, { error: 'plan_not_found', message: `Unknown plan "${id}"` }, isHead);
      }
      if (action === 'resolve') {
        const params = parseQueryParams(url.searchParams);
        return sendJson(res, 200, { ...resolvePlanPayload(plan, store, params), plan }, isHead);
      }
      if (action) {
        return sendJson(
          res,
          404,
          { error: 'not_found', message: `Unknown action "${action}" on plan` },
          isHead,
        );
      }
      return sendJson(res, 200, { ...plan, resolution: resolvePlanPayload(plan, store, {}) }, isHead);
    }

    case 'runs': {
      if (id) {
        const run = findById(store.testRuns, id);
        if (!run) return sendJson(res, 404, { error: 'run_not_found', message: `Unknown run "${id}"` }, isHead);
        return sendJson(res, 200, run, isHead);
      }
      const items = [...store.testRuns].sort((a, b) => {
        const diff = (Date.parse(a.started_at ?? '') || 0) - (Date.parse(b.started_at ?? '') || 0);
        return diff || String(a.id).localeCompare(String(b.id));
      });
      return sendJson(res, 200, { count: items.length, items }, isHead);
    }

    case 'evidence': {
      if (id) {
        const item = findById(store.evidence, id);
        if (!item) {
          return sendJson(res, 404, { error: 'evidence_not_found', message: `Unknown evidence "${id}"` }, isHead);
        }
        return sendJson(res, 200, item, isHead);
      }
      const items = [...store.evidence].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      return sendJson(res, 200, { count: items.length, items }, isHead);
    }

    case 'snapshots': {
      const items = [...store.snapshots]
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
        .map((snapshot) => {
          const verification = verifySnapshot(snapshot, store);
          return {
            id: snapshot.id,
            created_at: snapshot.created_at ?? null,
            data_digest: snapshot.data_digest ?? null,
            counts: snapshot.counts ?? null,
            reproducible: verification.ok,
            issues: verification.issues.map((issue) => issue.code),
          };
        });
      return sendJson(res, 200, { count: items.length, items }, isHead);
    }

    case 'validate': {
      const skillsDir = path.join(projectRoot, 'skills');
      const report = validateStore(store, {
        includeSkills: fs.existsSync(skillsDir),
        skillsDir,
      });
      const ecosystem = buildEcosystemReport({ cwd: projectRoot, dataDir });
      const includesEcosystem = ecosystem.skills.exists;
      const findings = [...report.errors, ...(includesEcosystem ? ecosystem.errors : [])];
      const warnings = [...report.warnings, ...(includesEcosystem ? ecosystem.warnings : [])];
      const strictEcosystemOk =
        !includesEcosystem ||
        (ecosystem.ok &&
          ecosystem.evals.ok &&
          ecosystem.harness.ok &&
          ecosystem.sections.eval_static_checks.status === 'pass');
      const ok = findings.length === 0 && strictEcosystemOk;
      const status = ok ? 'pass' : includesEcosystem ? ecosystem.status : 'fail';
      return sendJson(
        res,
        200,
        {
          ...report,
          ok,
          status,
          errors: findings,
          warnings,
          sections: {
            qa_data: {
              status: report.errors.length === 0 ? 'pass' : 'fail',
              errors: report.errors.length,
              warnings: report.warnings.length,
            },
            ...(includesEcosystem
              ? {
                  static_validation: ecosystem.sections.static_validation,
                  eval_static_checks: ecosystem.sections.eval_static_checks,
                  runtime_evidence: ecosystem.sections.runtime_evidence,
                }
              : {}),
          },
        },
        isHead,
      );
    }

    case 'ecosystem': {
      return sendJson(res, 200, ecosystemProjection({ ...options, dataDir }), isHead);
    }

    case 'skills': {
      const projection = ecosystemProjection({ ...options, dataDir });
      return sendJson(res, 200, skillsPayload(projection), isHead);
    }

    case 'contracts': {
      const projection = ecosystemProjection({ ...options, dataDir });
      return sendJson(res, 200, contractsPayload(projection), isHead);
    }

    case 'evals': {
      const projection = ecosystemProjection({ ...options, dataDir });
      return sendJson(res, 200, evalsPayload(projection), isHead);
    }

    case 'workflows': {
      const projection = ecosystemProjection({ ...options, dataDir });
      return sendJson(res, 200, workflowsPayload(projection), isHead);
    }

    case 'traceability': {
      const projection = ecosystemProjection({ ...options, dataDir });
      return sendJson(res, 200, traceabilityPayload(projection), isHead);
    }

    default:
      return sendJson(
        res,
        404,
        { error: 'not_found', message: `No API route for ${url.pathname}` },
        isHead,
      );
  }
}

function serveStatic(res, pathname, dashboardDir, isHead) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  } catch {
    return sendText(res, 400, 'Bad request', isHead);
  }
  if (decoded.includes('\0')) return sendText(res, 400, 'Bad request', isHead);
  const normalized = path.posix.normalize(decoded).replace(/^\/+/, '');
  if (normalized.startsWith('..')) return sendText(res, 403, 'Forbidden', isHead);
  const rootResolved = path.resolve(dashboardDir);
  const filePath = path.resolve(rootResolved, normalized);
  if (filePath !== rootResolved && !filePath.startsWith(rootResolved + path.sep)) {
    return sendText(res, 403, 'Forbidden', isHead);
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return sendText(res, 404, 'Not found', isHead);
  }
  if (!stat.isFile()) return sendText(res, 404, 'Not found', isHead);
  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] ?? 'application/octet-stream';
  const isHtml = extension === '.html';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': 'no-cache',
    ...(isHtml ? { 'Content-Security-Policy': CONTENT_SECURITY_POLICY } : {}),
  });
  if (isHead) res.end();
  else res.end(data);
  return undefined;
}

export function createDashboardServer(options = {}) {
  const dataDir = path.resolve(options.dataDir ?? path.join(process.cwd(), 'qa-data'));
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const dashboardDir = path.resolve(
    options.dashboardDir ?? path.join(moduleDir, '..', '..', 'dashboard'),
  );
  const projectRoot = path.resolve(options.projectRoot ?? path.dirname(dataDir));
  const version = options.version ?? '0.0.0';
  const serverOptions = { dataDir, dashboardDir, projectRoot, version };

  return http.createServer((req, res) => {
    try {
      const method = req.method ?? 'GET';
      if (method !== 'GET' && method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        return sendJson(res, 405, { error: 'method_not_allowed', message: 'Only GET and HEAD are supported' });
      }
      const isHead = method === 'HEAD';
      let url;
      try {
        url = new URL(req.url ?? '/', 'http://localhost');
      } catch {
        return sendText(res, 400, 'Bad request', isHead);
      }
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        return handleApi(res, url, serverOptions, isHead);
      }
      return serveStatic(res, url.pathname, dashboardDir, isHead);
    } catch (error) {
      return sendJson(res, 500, { error: 'internal_error', message: error?.message ?? 'Internal error' });
    }
  });
}

export async function startServer(options = {}) {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4317;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new QaError(`Invalid port "${options.port}"; expected an integer between 0 and 65535`, {
      code: 'invalid-port',
    });
  }
  const server = createDashboardServer(options);
  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(
        new QaError(
          `Could not start dashboard on ${host}:${port}: ${error.message}`,
          { code: 'server-listen-failed' },
        ),
      );
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
  const address = server.address();
  const actualPort = address && typeof address === 'object' ? address.port : port;
  const displayHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  return {
    server,
    host,
    port: actualPort,
    url: `http://${displayHost}:${actualPort}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      }),
  };
}
